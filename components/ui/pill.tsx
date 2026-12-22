import * as React from "react"
import { CircleAlert, CircleCheck, Clock, Info, TriangleAlert } from "lucide-react"

import { cn } from "@/lib/utils"

export type Tone = "good" | "warning" | "critical" | "info" | "neutral"

const TONES = {
  good: { look: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200", Icon: CircleCheck },
  warning: { look: "border-amber-400/30 bg-amber-400/10 text-amber-200", Icon: TriangleAlert },
  critical: { look: "border-red-400/30 bg-red-400/10 text-red-200", Icon: CircleAlert },
  info: { look: "border-sky-400/30 bg-sky-400/10 text-sky-200", Icon: Info },
  neutral: { look: "border-ink/10 bg-ink/5 text-zinc-300", Icon: Clock },
}

/** A state, always with an icon and a word, as colour alone says too little */
export function Pill({
  tone = "neutral",
  plain,
  icon,
  short,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & {
  tone?: Tone
  /** A fact rather than a state: no icon */
  plain?: boolean
  /** In place of the tone's own */
  icon?: React.ReactNode
  /** On small screens only its icon, with these words, the same as its own, as a tooltip */
  short?: string
}) {
  const { look, Icon } = TONES[tone]
  return (
    <span
      data-badge=""
      {...(short && { "data-short": "", role: "img", "aria-label": short })}
      className={cn("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", look, short && "max-sm:px-1.5 max-sm:py-1.5", className)}
      {...props}
    >
      {!plain && (icon || <Icon aria-hidden className="h-3.5 w-3.5" />)}
      {short ? <span className="max-sm:hidden">{children}</span> : children}
    </span>
  )
}
