import { useEffect } from "react"

interface UseAutosizeTextAreaOptions {
  ref: React.RefObject<HTMLTextAreaElement | null>
  maxHeight?: number
  borderWidth?: number
  dependencies?: unknown[]
}

export function useAutosizeTextArea({
  ref,
  maxHeight = 240,
  borderWidth = 0,
  dependencies = [],
}: UseAutosizeTextAreaOptions) {
  useEffect(() => {
    const el = ref.current
    if (!el) return

    // Reset height to auto to measure correct scrollHeight
    el.style.height = "auto"

    const contentHeight = el.scrollHeight + borderWidth * 2
    const nextHeight = Math.min(contentHeight, maxHeight)

    el.style.height = `${nextHeight}px`
    el.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden"
  }, [ref, maxHeight, borderWidth, ...dependencies])

  useEffect(() => {
    const el = ref.current
    if (!el) return

    // Recalculate on element resize (e.g., width changes)
    const observer = new ResizeObserver(() => {
      el.style.height = "auto"
      const contentHeight = el.scrollHeight + borderWidth * 2
      const nextHeight = Math.min(contentHeight, maxHeight)
      el.style.height = `${nextHeight}px`
      el.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden"
    })

    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, maxHeight, borderWidth])
}


