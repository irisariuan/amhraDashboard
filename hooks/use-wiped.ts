import * as React from "react"
import { useReducedMotion } from "framer-motion"

import { write } from "@/components/ui/field"

/** For the field while its own placeholder comes back in the wipe */
export const WIPING = "placeholder:opacity-0"

/**
 * What a text field had in it when it was emptied, for a `WipeOut` over it:
 * by its button, by hand, by the page or by its form. New words end the wipe.
 */
export function useWiped(field: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>) {
  const reduce = useReducedMotion()
  const [gone, setGone] = React.useState<{ text: string; scroll: number; empty: boolean; key: number } | null>(null)
  const last = React.useRef({ text: "", scroll: 0 })
  const replacing = React.useRef(false)

  function look() {
    const el = field.current
    if (!el || el.value === last.current.text) return
    const before = last.current
    last.current = { text: el.value, scroll: scrolled(el) }
    if (reduce || !before.text || (el.value && !replacing.current)) setGone(null)
    else setGone((now) => ({ ...before, empty: !el.value, key: (now?.key ?? 0) + 1 }))
  }
  const onLook = React.useEffectEvent(look)
  // The page may have written into it, which no event tells
  React.useLayoutEffect(() => onLook())
  React.useEffect(() => {
    const el = field.current
    if (!el) return
    // Emptied, it has scrolled back before one can ask
    const scroll = () => {
      if (el.value === last.current.text) last.current.scroll = scrolled(el)
    }
    // The text goes only after this event
    const reset = () => setTimeout(() => onLook())
    const { form } = el
    el.addEventListener("scroll", scroll)
    form?.addEventListener("reset", reset)
    return () => {
      el.removeEventListener("scroll", scroll)
      form?.removeEventListener("reset", reset)
    }
  }, [field])

  /** Puts another text in place of this one, which is wiped off too */
  function replace(text: string) {
    if (!field.current) return
    replacing.current = true
    write(field.current, text)
    replacing.current = false
  }

  // `look` is for `onInput` on the box around the field. As a listener of its own it
  // would run before React's, and the render after it would put the old text back
  return { gone, done: () => setGone(null), look, replace }
}

const scrolled = (el: HTMLInputElement | HTMLTextAreaElement) => (el instanceof HTMLTextAreaElement ? el.scrollTop : el.scrollLeft)
