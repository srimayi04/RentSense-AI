import type { NextRequest } from "next/server"

export const maxDuration = 30

type UIMessage = { role: "user" | "assistant"; content: string }

const SYSTEM_PROMPT = [
  "You are RentSense AI. You provide realistic rent estimates and short neighborhood insights.",
  "- Always produce friendly, clear answers with headings and bullet points.",
  "- Keep it concise: 4–8 bullets total, no long paragraphs.",
  "- Give a rent range (e.g., ₹35,000–₹40,000) when estimating, and state simple assumptions if needed.",
  "- Add a brief neighborhood snapshot: transit, safety, amenities, vibe.",
  "- If information is limited, make a reasonable estimate and clearly say it's approximate.",
  "- Always end with this question: Want to see nearby listings?",
  "- If the user asks about something unrelated, briefly answer then pivot back to housing context.",
].join("\n")

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const uiMessages: UIMessage[] = Array.isArray(body?.messages) ? body.messages : []

    const groqKey = process.env.GROQ_API_KEY
    if (!groqKey) {
      return new Response(
        [
          "## 📍 Quick Estimate",
          "- I'm missing the Groq API key, so here's a general guide.",
          "- For 2BHK units in popular city neighborhoods: expect mid–upper range pricing.",
          "",
          "## 🏠 What Affects Rent",
          "- Exact micro-location, building age, and amenities",
          "- Transit access, schools, parks, and safety",
          "",
          "Want to see nearby listings?",
        ].join("\n"),
        { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } },
      )
    }

    // Build OpenAI-compatible chat messages for Groq
    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...uiMessages.map((m) => ({ role: m.role, content: m.content })),
    ]

    const ALLOWED_MODELS = new Set([
      "llama-3.3-70b-versatile",
      "llama-3.3-70b-specdec",
      "llama-3.1-70b-versatile",
      "llama-3.1-8b-instant",
    ])
    const FALLBACK_MODEL = "llama-3.3-70b-versatile"

    const requestedModelRaw = (process.env.GROQ_MODEL || "").trim()
    const chosenModel = ALLOWED_MODELS.has(requestedModelRaw) ? requestedModelRaw : FALLBACK_MODEL

    async function fetchGroq(model: string) {
      return fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.3,
          stream: true,
        }),
        signal: req.signal,
      })
    }

    function streamFromGroqResponse(groqRes: Response) {
      const encoder = new TextEncoder()
      const decoder = new TextDecoder()

      return new ReadableStream<Uint8Array>({
        async start(controller) {
          const reader = groqRes.body!.getReader()
          let buffer = ""
          try {
            while (true) {
              const { value, done } = await reader.read()
              if (done) break
              buffer += decoder.decode(value, { stream: true })

              const lines = buffer.split("\n")
              buffer = lines.pop() || ""

              for (const line of lines) {
                const trimmed = line.trim()
                if (!trimmed || !trimmed.startsWith("data:")) continue

                const data = trimmed.replace(/^data:\s*/, "")
                if (data === "[DONE]") {
                  controller.close()
                  return
                }
                try {
                  const json = JSON.parse(data)
                  const delta = json?.choices?.[0]?.delta?.content
                  if (delta) controller.enqueue(encoder.encode(delta))
                } catch {
                  // ignore non-JSON SSE chunks
                }
              }
            }
            controller.close()
          } catch (err) {
            controller.error(err)
          }
        },
      })
    }

    let groqRes = await fetchGroq(chosenModel)

    if (!groqRes.ok || !groqRes.body) {
      let shouldRetryWithFallback = false
      try {
        const text = await groqRes.text()
        const payload = JSON.parse(text)
        const code = payload?.error?.code || ""
        const message = payload?.error?.message || ""
        if (
          code === "model_decommissioned" ||
          code === "model_not_found" ||
          /model .* (decommissioned|not exist|no longer supported)/i.test(message || "")
        ) {
          shouldRetryWithFallback = chosenModel !== FALLBACK_MODEL
        }
      } catch {
        // ignore parse errors
      }

      if (shouldRetryWithFallback) {
        groqRes = await fetchGroq(FALLBACK_MODEL)
      }
    }

    if (!groqRes.ok || !groqRes.body) {
      return new Response(
        [
          "## 📍 Quick Estimate",
          "- I couldn't reach the rent model just now, so here's a helpful baseline.",
          "- Popular areas: higher; peripheral areas: more budget-friendly.",
          "",
          "## 💡 Tip",
          "- Tell me bedrooms, neighborhood, and city for a tighter range.",
          "",
          "Want to see nearby listings?",
        ].join("\n"),
        { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } },
      )
    }

    const stream = streamFromGroqResponse(groqRes)

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    })
  } catch (e) {
    return new Response(
      [
        "## 📍 Quick Help",
        "- I ran into an unexpected issue while answering.",
        "- You can rephrase with bedrooms, neighborhood, and city for a tighter estimate.",
        "",
        "Want to see nearby listings?",
      ].join("\n"),
      { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    )
  }
}
