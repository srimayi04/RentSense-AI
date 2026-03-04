"use client"

import type React from "react"
import { useEffect, useRef, useState } from "react"

type ChatMessage = {
  role: "user" | "assistant"
  content: string
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean
  readonly length: number
  item(index: number): SpeechRecognitionAlternative
  [index: number]: SpeechRecognitionAlternative
}

interface SpeechRecognitionAlternative {
  readonly transcript: string
  readonly confidence: number
}

interface SpeechRecognitionResultList {
  readonly length: number
  item(index: number): SpeechRecognitionResult
  [index: number]: SpeechRecognitionResult
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number
  readonly results: SpeechRecognitionResultList
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string
  readonly message: string
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onend: ((event: Event) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance
}

export default function RentSenseChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        'Hi! I\'m RentSense AI. Ask me for rent estimates and quick neighborhood insights anywhere. For example: "Estimated rent for a 2BHK in Koramangala, Bangalore."',
    },
  ])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const synthRef = useRef<SpeechSynthesis | null>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  useEffect(() => {
    if (typeof window !== "undefined") {
      synthRef.current = window.speechSynthesis

      const SpeechRecognitionClass = (window.SpeechRecognition || window.webkitSpeechRecognition) as
        | SpeechRecognitionConstructor
        | undefined
      if (SpeechRecognitionClass) {
        const recognition = new SpeechRecognitionClass()
        recognition.continuous = false
        recognition.interimResults = true
        recognition.lang = "en-US"

        recognition.onresult = (event: SpeechRecognitionEvent) => {
          const transcript = Array.from(event.results)
            .map((result) => result[0].transcript)
            .join("")
          setInput(transcript)
        }

        recognition.onend = () => {
          setIsListening(false)
        }

        recognition.onerror = () => {
          setIsListening(false)
        }

        recognitionRef.current = recognition
      }
    }

    return () => {
      if (synthRef.current) {
        synthRef.current.cancel()
      }
    }
  }, [])

  const toggleListening = () => {
    if (!recognitionRef.current) return

    if (isListening) {
      recognitionRef.current.stop()
      setIsListening(false)
    } else {
      setInput("")
      recognitionRef.current.start()
      setIsListening(true)
    }
  }

  const speakText = (text: string) => {
    if (!synthRef.current || !voiceEnabled) return

    synthRef.current.cancel()

    const cleanText = text
      .replace(/##\s*/g, "")
      .replace(/\*\*/g, "")
      .replace(/\*/g, "")
      .replace(/-\s*/g, "")
      .replace(/[📍🏠✨💡👋]/gu, "")

    const utterance = new SpeechSynthesisUtterance(cleanText)
    utterance.rate = 1
    utterance.pitch = 1
    utterance.volume = 1

    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => setIsSpeaking(false)

    synthRef.current.speak(utterance)
  }

  const stopSpeaking = () => {
    if (synthRef.current) {
      synthRef.current.cancel()
      setIsSpeaking(false)
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault()
    if (!input.trim() || loading) return

    stopSpeaking()

    const userMessage: ChatMessage = { role: "user", content: input.trim() }
    setMessages((prev) => [...prev, userMessage, { role: "assistant", content: "" }])
    setInput("")
    setLoading(true)

    try {
      const res = await fetch("/api/rentsense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...messages, userMessage].map((m) => ({ role: m.role, content: m.content })),
        }),
      })

      if (!res.ok || !res.body) {
        const fallback = buildFallbackReply(userMessage.content)
        setMessages((prev) => {
          const copy = [...prev]
          copy[copy.length - 1] = { role: "assistant", content: fallback }
          return copy
        })
        speakText(fallback)
      } else {
        const reader = res.body.getReader()
        const decoder = new TextDecoder()

        let assistantText = ""
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          assistantText += decoder.decode(value, { stream: true })
          setMessages((prev) => {
            const copy = [...prev]
            copy[copy.length - 1] = { role: "assistant", content: assistantText }
            return copy
          })
        }
        if (assistantText) {
          speakText(assistantText)
        }
      }
    } catch {
      const fallback = buildFallbackReply(userMessage.content)
      setMessages((prev) => {
        const copy = [...prev]
        copy[copy.length - 1] = { role: "assistant", content: fallback }
        return copy
      })
      speakText(fallback)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section aria-label="Chat with RentSense AI" className="flex flex-col gap-4 flex-1">
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setVoiceEnabled(!voiceEnabled)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
              voiceEnabled
                ? "bg-blue-500/20 text-blue-300 border border-blue-400/30"
                : "bg-slate-800/60 text-slate-400 border border-slate-700/50"
            }`}
            aria-label={voiceEnabled ? "Disable voice" : "Enable voice"}
          >
            <SpeakerIcon className="w-3.5 h-3.5" />
            Voice {voiceEnabled ? "On" : "Off"}
          </button>
          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-400/30 transition-all hover:bg-red-500/30"
              aria-label="Stop speaking"
            >
              <StopIcon className="w-3.5 h-3.5" />
              Stop
            </button>
          )}
        </div>
        {isSpeaking && (
          <span className="flex items-center gap-1.5 text-xs text-blue-300">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
            </span>
            Speaking...
          </span>
        )}
      </div>

      <div className="rounded-2xl border border-slate-700/50 bg-slate-900/80 backdrop-blur-md text-slate-100 p-6 flex-1 flex flex-col overflow-hidden shadow-2xl">
        <ul className="space-y-4 flex-1 overflow-y-auto pr-2">
          {messages.map((m, i) => {
            const isUser = m.role === "user"
            return (
              <li key={i} className={isUser ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={[
                    "max-w-[85%] md:max-w-[75%] whitespace-pre-wrap rounded-xl px-5 py-3 text-sm leading-relaxed",
                    isUser
                      ? "bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-lg"
                      : "bg-slate-800/60 text-slate-100 border border-slate-700/50",
                  ].join(" ")}
                >
                  <span className="block text-[11px] font-semibold text-slate-300 mb-2 opacity-80">
                    {isUser ? "You" : "RentSense AI"}
                  </span>
                  <div className="text-sm">{m.content}</div>
                  {!isUser && m.content && (
                    <button
                      type="button"
                      onClick={() => speakText(m.content)}
                      className="mt-2 flex items-center gap-1 text-[10px] text-slate-400 hover:text-blue-300 transition-colors"
                      aria-label="Read aloud"
                    >
                      <SpeakerIcon className="w-3 h-3" />
                      Read aloud
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSend} className="flex items-center gap-2">
        <label htmlFor="message" className="sr-only">
          Message
        </label>
        <button
          type="button"
          onClick={toggleListening}
          className={`rounded-lg p-3 transition-all ${
            isListening
              ? "bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/30"
              : "bg-slate-800/60 text-slate-400 border border-slate-700/50 hover:bg-slate-700/60 hover:text-slate-200"
          }`}
          aria-label={isListening ? "Stop listening" : "Start voice input"}
          title={isListening ? "Stop listening" : "Click to speak"}
        >
          <MicIcon className="w-5 h-5" />
        </button>
        <input
          id="message"
          name="message"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isListening ? "Listening..." : "Ask about rent, neighborhoods..."}
          className="flex-1 rounded-lg border border-slate-700/50 bg-slate-800/60 backdrop-blur-sm px-4 py-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"
          disabled={loading || isListening}
          aria-disabled={loading || isListening}
        />
        <button
          type="submit"
          className="rounded-lg bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white px-5 py-3 text-sm font-semibold shadow-lg transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={loading || isListening}
          aria-busy={loading}
        >
          {loading ? "..." : "Send"}
        </button>
      </form>

      {isListening && (
        <div className="flex items-center justify-center gap-2 text-sm text-red-300">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
          </span>
          Listening... Speak now
        </div>
      )}
    </section>
  )
}

function buildFallbackReply(userText: string) {
  return [
    "## Quick Estimate (Approx.)",
    "- Rent ranges depend on exact location, size, and amenities.",
    "- Typical city centers: 30K-60K+; suburbs: 15K-35K.",
    "",
    "## What Affects Rent",
    "- Bedrooms, carpet area, building age & condition",
    "- Nearby transit, parks, schools, offices",
    "- Furnishing, parking, elevator, security",
    "",
    "## Next Step",
    "Want to see nearby listings?",
  ].join("\n")
}

function MicIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 19v4M8 23h8" />
    </svg>
  )
}

function SpeakerIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  )
}

function StopIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  )
}

declare global {
  interface Window {
    SpeechRecognition: unknown
    webkitSpeechRecognition: unknown
  }
}
