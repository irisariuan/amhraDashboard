"use client"

import * as React from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ChevronDown } from "lucide-react"

import { SPRING } from "@/components/shared/slide-highlight"
import { cn } from "@/lib/utils"

interface Group {
  open: string | null
  setOpen: (id: string | null) => void
}
const GroupContext = React.createContext<Group | null>(null)

/** Folds of which only one is open at a time */
export function FoldGroup({ className, children }: { className?: string; children: React.ReactNode }) {
  const [open, setOpen] = React.useState<string | null>(null)
  return (
    <GroupContext.Provider value={{ open, setOpen }}>
      <div className={cn("space-y-2", className)}>{children}</div>
    </GroupContext.Provider>
  )
}

/** A section that folds away under its title */
export function Fold({
  title,
  hint,
  icon,
  small,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  className,
  children,
}: {
  title: React.ReactNode
  /** Under the title, such as what is set in it */
  hint?: React.ReactNode
  icon?: React.ReactNode
  /** A line of small text without a frame, for more about something in a row or on a card */
  small?: boolean
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
  children: React.ReactNode
}) {
  const id = React.useId()
  const reduce = useReducedMotion()
  const group = React.useContext(GroupContext)
  const [inner, setInner] = React.useState(defaultOpen)
  const open = openProp ?? (group ? group.open === id : inner)
  // Clipped only while it moves, so menus and glows inside are whole
  const [still, setStill] = React.useState(true)

  function toggle() {
    setStill(false)
    if (group) group.setOpen(open ? null : id)
    else setInner(!open)
    onOpenChange?.(!open)
  }

  return (
    <div className={cn(!small && "amhra-bare rounded-xl border border-ink/10 bg-panel transition-colors duration-200 hover:border-ink/20", className)}>
      <button
        type="button"
        id={`${id}-title`}
        data-fold=""
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        className={cn(
          "flex items-center text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 [&_svg]:shrink-0",
          // Easier to hit than it looks
          small ? "relative max-w-full gap-1 rounded-sm text-xs text-zinc-400 transition-colors after:absolute after:-inset-2 hover:text-ink" : "min-h-12 w-full gap-3 rounded-[calc((0.75rem-1px)*var(--squircle))] px-4 py-3"
        )}
      >
        {icon && <span aria-hidden className="text-zinc-400 [&>svg]:h-5 [&>svg]:w-5">{icon}</span>}
        <span className="min-w-0 flex-1">
          <span className={cn("block", !small && "text-sm font-semibold text-zinc-100")}>{title}</span>
          {hint && <span className="mt-0.5 block truncate text-xs text-zinc-400">{hint}</span>}
        </span>
        <motion.span aria-hidden initial={false} animate={{ rotate: open ? 180 : 0 }} transition={reduce ? { duration: 0 } : SPRING}>
          <ChevronDown data-turns="" className={small ? "h-3.5 w-3.5" : "h-4 w-4 text-zinc-400"} />
        </motion.span>
      </button>
      <motion.div
        id={id}
        role="region"
        aria-labelledby={`${id}-title`}
        // Out of reach while folded
        inert={!open}
        initial={false}
        animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }}
        transition={reduce ? { duration: 0 } : { ...SPRING, opacity: { duration: 0.18 } }}
        onAnimationStart={() => setStill(false)}
        onAnimationComplete={() => setStill(true)}
        className={cn((!open || !still) && "overflow-hidden")}
      >
        <div className={small ? "pt-1" : "px-4 pb-4 pt-1"}>{children}</div>
      </motion.div>
    </div>
  )
}
