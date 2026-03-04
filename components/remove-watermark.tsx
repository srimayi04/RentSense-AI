"use client"
import { useEffect } from "react"

function hideIn(root: ParentNode | Document | ShadowRoot) {
  const selectors = [
    'a[aria-label="Built with v0"]',
    'a[aria-label*="Built with v0"]',
    "[data-v0-branding]",
    "[data-built-with-v0]",
    ".v0-branding",
    ".v0-watermark",
  ]
  for (const sel of selectors) {
    root.querySelectorAll<HTMLElement>(sel).forEach((el) => {
      el.style.setProperty("display", "none", "important")
      el.style.setProperty("visibility", "hidden", "important")
      el.style.setProperty("opacity", "0", "important")
      el.style.setProperty("pointer-events", "none", "important")
    })
  }
  // Heuristic text match (common for watermark buttons)
  ;(root instanceof Document || root instanceof ShadowRoot || (root as any).querySelectorAll) &&
    Array.from((root as Document | ShadowRoot).querySelectorAll?.("a,button,div,span") ?? []).forEach((el: Element) => {
      const text = (el.textContent || "").trim()
      if (text && /Built with v0/i.test(text)) {
        const n = el as HTMLElement
        n.style.setProperty("display", "none", "important")
        n.style.setProperty("visibility", "hidden", "important")
        n.style.setProperty("opacity", "0", "important")
        n.style.setProperty("pointer-events", "none", "important")
      }
    })

  // Recurse into open shadow roots
  Array.from((root as ParentNode).querySelectorAll?.("*") ?? []).forEach((el) => {
    const anyEl = el as any
    if (anyEl?.shadowRoot) {
      hideIn(anyEl.shadowRoot as ShadowRoot)
    }
  })

  // Same-origin iframes
  Array.from((root as ParentNode).querySelectorAll?.("iframe") ?? []).forEach((frame) => {
    try {
      const doc = (frame as HTMLIFrameElement).contentDocument
      if (doc) hideIn(doc)
    } catch {
      // cross-origin - ignore
    }
  })
}

export default function RemoveWatermark() {
  useEffect(() => {
    // run immediately and a few times quickly
    hideIn(document)
    let rafRuns = 0
    const rafLoop = () => {
      hideIn(document)
      if (++rafRuns < 10) requestAnimationFrame(rafLoop)
    }
    requestAnimationFrame(rafLoop)

    // keep guarding periodically
    const interval = setInterval(() => hideIn(document), 2000)

    // observe DOM mutations
    const mo = new MutationObserver(() => hideIn(document))
    mo.observe(document.documentElement, { childList: true, subtree: true })

    return () => {
      clearInterval(interval)
      mo.disconnect()
    }
  }, [])
  return null
}
