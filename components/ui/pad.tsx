"use client"

import * as React from "react"
import { motion, useReducedMotion } from "framer-motion"

import { Moving } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"
import { useOnScreen } from "@/hooks/use-on-screen"
import { cn } from "@/lib/utils"

/**
 * The popup of a pad with keys, for a field. Leaving it any way but Escape
 * saves. It takes the focus, so a keyboard types on it too.
 */
export function PadPanel({
  label,
  anchor,
  back,
  save,
  close,
  onType,
  onTyped,
  className,
  children,
}: {
  label: string
  /** What it sits at. A press inside this one's parent does not count as outside */
  anchor: React.RefObject<HTMLElement | null>
  /** What gets the focus back */
  back: React.RefObject<HTMLElement | null>
  save: () => void
  close: () => void
  /** A key of the keyboard; true if the pad has a use for it */
  onType: (key: string) => boolean
  onTyped: () => void
  className?: string
  children: React.ReactNode
}) {
  const reduce = useReducedMotion()
  const panel = React.useRef<HTMLDivElement>(null)
  useOnScreen({ open: true, anchor, popup: panel, end: true })

  const leave = React.useEffectEvent(() => {
    save()
    close()
  })
  React.useEffect(() => {
    panel.current?.focus({ preventScroll: true })
    const press = (event: PointerEvent) => {
      const at = event.target as Node
      // The field's own box is not outside: a press there would open it again
      if (!panel.current?.contains(at) && !anchor.current?.parentElement?.contains(at)) leave()
    }
    document.addEventListener("pointerdown", press)
    return () => document.removeEventListener("pointerdown", press)
  }, [anchor])

  return (
    <Moving
      ref={panel}
      popover="manual"
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      // A label around the field must not pass presses here on to it
      onClick={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault()
          event.stopPropagation()
          close()
          back.current?.focus()
          return
        }
        if (event.metaKey || event.ctrlKey || event.altKey) return
        // A key reached with Tab is pressed as any button is
        if (event.target !== event.currentTarget && event.key === "Enter") return
        if (onType(event.key)) event.preventDefault()
      }}
      onKeyUp={onTyped}
      onBlur={(event) => {
        const to = event.relatedTarget as Node | null
        if (to && !event.currentTarget.contains(to) && !anchor.current?.parentElement?.contains(to)) {
          save()
          close()
        }
      }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
      transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: 0.12 } }}
      className={cn(
        "fixed inset-auto z-50 m-0 cursor-default overflow-y-auto overscroll-contain rounded-2xl border border-ink/10 bg-zinc-950/95 p-3 text-left text-zinc-100 shadow-[0_18px_48px_-12px_var(--amhra-shade),0_0_30px_-12px_rgba(92,225,255,0.35)] outline-hidden backdrop-blur-md",
        className,
      )}
    >
      {children}
    </Moving>
  )
}

export function PadKey({
  label,
  strong,
  lit,
  disabled,
  onPress,
  className,
  children,
}: {
  /** For keys whose face says too little */
  label?: string
  /** The digits stand out from the keys that do something */
  strong?: boolean
  /** Pressed on the keyboard right now */
  lit?: boolean
  disabled?: boolean
  onPress: () => void
  className?: string
  children: React.ReactNode
}) {
  const reduce = useReducedMotion()
  return (
    <motion.button
      type="button"
      aria-label={label}
      disabled={disabled}
      // The pad keeps the focus, so the keyboard goes on working
      onPointerDown={(event) => event.pointerType === "mouse" && event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
      animate={{ scale: lit && !reduce ? 0.88 : 1 }}
      whileTap={reduce ? undefined : { scale: 0.88 }}
      transition={SPRING}
      className={cn(
        "grid h-11 touch-manipulation select-none place-items-center rounded-xl text-lg font-medium tabular-nums transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:pointer-events-none disabled:opacity-35",
        strong ? "bg-ink/[0.07] text-zinc-100 hover:bg-ink/[0.13]" : "bg-ink/[0.03] text-sky-300 hover:bg-ink/[0.1]",
        className,
      )}
    >
      {children}
    </motion.button>
  )
}
