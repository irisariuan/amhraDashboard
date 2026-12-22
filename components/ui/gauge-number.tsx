"use client"

import * as React from "react"
import { AnimatePresence } from "framer-motion"

import { NumpadPanel, type KeepPad } from "@/components/ui/numpad"
import { useOpened } from "@/components/ui/pad"
import { fit } from "@/lib/calculate"

/** Moved further than this (px), a press in the middle turns the gauge instead */
export const TAP = 5

/**
 * Lets the number in the middle of a gauge be typed. A tap on it opens the
 * number pad, one more swaps that for typing right there, with the phone's
 * keyboard. `layer` goes next to the gauge itself, in a box of its own.
 */
export function useGaugeNumber({
  root,
  value,
  min,
  max,
  step,
  label,
  fontSize,
  disabled,
  onPick,
}: {
  /** The gauge, which gets the focus back */
  root: React.RefObject<HTMLElement | null>
  value: number
  min?: number
  max?: number
  step: number
  label: string
  fontSize: number
  disabled?: boolean
  onPick: (value: number) => void
}) {
  const input = React.useRef<HTMLInputElement>(null)
  const keep = React.useRef<KeepPad>(null)
  const [pad, setPad] = React.useState(false)
  // What is typed in the middle; null while it is not
  const [text, setText] = React.useState<string | null>(null)
  const opened = useOpened(pad)
  const typing = text !== null

  const limits = { min: min === undefined ? "" : String(min), max: max === undefined ? "" : String(max), step: String(step) }
  // The number last put in, which `value` may not have come round to yet
  const picked = React.useRef<number | null>(null)
  const pick = (typed: string) => {
    if (disabled || !typed.trim() || Number.isNaN(Number(typed))) return
    picked.current = fit(Number(typed), limits)
    onPick(picked.current)
  }

  const leave = () => {
    finish(true)
    if (!pad) return
    keep.current?.()
    setPad(false)
  }
  // Said once: giving the focus back leaves the field too
  const open = React.useRef(false)
  const first = React.useRef("")
  const finish = (take: boolean) => {
    if (!open.current || text === null) return
    open.current = false
    setText(null)
    // Only what was typed: the number may have changed from elsewhere meanwhile
    if (take && text !== first.current) pick(text)
  }

  React.useLayoutEffect(() => {
    if (typing) input.current?.select()
  }, [typing])

  return {
    /** The gauge hides its own number meanwhile */
    typing,
    open: () => !disabled && setPad(true),
    /** Puts the number of an open pad in, and closes it */
    leave,
    /** A tap on the number */
    tap: () => {
      if (disabled) return
      if (!pad) return setPad(true)
      picked.current = null
      leave()
      open.current = true
      first.current = String(picked.current ?? value)
      setText(first.current)
      // At once: a phone only shows its keyboard for a focus during the tap
      input.current?.focus({ preventScroll: true })
    },
    layer: (
      <>
        <input
          ref={input}
          // As a number field, some browsers would drop the comma of "1,5"
          type="text"
          {...limits}
          autoComplete="off"
          // Escape only leaves the field, not a dialog around it
          data-own-escape={typing || undefined}
          inputMode={min !== undefined && min >= 0 ? "decimal" : undefined}
          aria-label={label}
          aria-hidden={!typing || undefined}
          tabIndex={-1}
          value={text ?? String(value)}
          onChange={(event) => setText(event.target.value.replace(",", ".").replace(/[^\d.-]/g, ""))}
          onBlur={() => finish(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault()
              return setText(String(fit((Number(text) || 0) + (event.key === "ArrowUp" ? step : -step), limits)))
            }
            if (event.key !== "Enter" && event.key !== "Escape") return
            // Neither sends a form nor closes a dialog around it
            event.preventDefault()
            event.stopPropagation()
            finish(event.key === "Enter")
            root.current?.focus()
          }}
          // Under 16px an iPhone would zoom in on it
          style={{ fontSize: Math.max(fontSize, 16) }}
          className={
            typing
              ? "absolute inset-x-[18%] top-1/2 -translate-y-1/2 rounded-lg bg-ink/[0.07] text-center font-semibold tabular-nums text-ink outline-hidden"
              : "pointer-events-none absolute inset-x-[18%] top-1/2 -translate-y-1/2 opacity-0"
          }
        />
        <AnimatePresence>
          {pad && <NumpadPanel key={opened} mode="digits" input={input} put={pick} keep={keep} button={root} close={() => setPad(false)} />}
        </AnimatePresence>
      </>
    ),
  }
}
