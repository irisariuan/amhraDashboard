"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { SPRING } from "@/components/shared/slide-highlight"
import { cn } from "@/lib/utils"

const TONES = {
  info: { look: "border-sky-400/25 bg-sky-400/10", ink: "text-sky-200", icon: "text-sky-300", Icon: Info },
  good: { look: "border-emerald-400/25 bg-emerald-400/10", ink: "text-emerald-200", icon: "text-emerald-300", Icon: CircleCheck },
  warning: { look: "border-amber-400/25 bg-amber-400/10", ink: "text-amber-200", icon: "text-amber-300", Icon: TriangleAlert },
  critical: { look: "border-red-400/30 bg-red-400/10", ink: "text-red-200", icon: "text-red-300", Icon: CircleAlert },
}

/** Something to know about the page it stands on, for as long as it is true */
export function Notice({
  tone = "info",
  title,
  icon,
  action,
  onClose,
  live,
  className,
  children,
}: {
  tone?: keyof typeof TONES
  title?: React.ReactNode
  /** In place of the tone's own */
  icon?: React.ReactNode
  /** Buttons at its end */
  action?: React.ReactNode
  /** Shows a button to put it away */
  onClose?: () => void
  /** Read out as it appears */
  live?: boolean
  className?: string
  children?: React.ReactNode
}) {
  const t = useT()
  const { look, ink, icon: tint, Icon } = TONES[tone]
  return (
    <div
      data-notice=""
      role={live ? (tone === "critical" || tone === "warning" ? "alert" : "status") : undefined}
      className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3.5 py-2.5 text-sm", look, className)}
    >
      <div className="flex min-w-[12rem] flex-1 gap-3">
        <span aria-hidden className={cn("mt-px shrink-0 [&>svg]:h-[1.125rem] [&>svg]:w-[1.125rem]", tint)}>
          {icon ?? <Icon />}
        </span>
        <div data-words="" className="min-w-0 flex-1">
          {title && <p className="font-medium text-zinc-100">{title}</p>}
          {children && <div className={ink}>{children}</div>}
        </div>
      </div>
      {(action || onClose) && (
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {action}
          {onClose && (
            <button
              type="button"
              aria-label={t("common.close")}
              data-close=""
              onClick={onClose}
              className="amhra-icon-button -mr-1.5 grid h-8 w-8 place-items-center rounded-lg text-zinc-400 transition-colors hover:bg-ink/[0.08] hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Makes room for what comes in and closes up after what goes, such as a `Notice` */
export function Appear({
  show,
  className,
  outer,
  children,
}: {
  show: boolean
  className?: string
  /** Classes of the box that grows, such as to make it stick */
  outer?: string
  children: React.ReactNode
}) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={reduce ? { duration: 0 } : { ...SPRING, opacity: { duration: 0.15 } }}
          className={cn("overflow-hidden", outer)}
        >
          <div className={className}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
