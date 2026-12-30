import * as React from "react"

import { NumberDisplay } from "@/components/ui/number-display"
import { cn } from "@/lib/utils"

/** The box things stand in on a page */
export const CARD = "amhra-bare min-w-0 rounded-xl border border-ink/10 bg-panel p-4 sm:p-5"

/** A box with a title row, the frame of every section */
export function Card({
  title,
  icon,
  hint,
  action,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & {
  title?: React.ReactNode
  icon?: React.ReactNode
  /** A line under the title that says what it is for */
  hint?: React.ReactNode
  /** At the end of the title row */
  action?: React.ReactNode
}) {
  return (
    <section className={cn(CARD, className)} {...props}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100 [&>svg]:h-[1.125rem] [&>svg]:w-[1.125rem] [&>svg]:shrink-0 [&>svg]:text-zinc-400">
              {icon}
              {title}
            </h3>
            {hint && <div className="mt-1 text-sm text-zinc-400">{hint}</div>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** One figure with its name, for a row of them. A plain number rolls when it changes */
export function Stat({ label, note, className, children }: { label: React.ReactNode; note?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("amhra-bare min-w-0 rounded-xl border border-ink/10 bg-panel p-3 sm:p-4", className)}>
      <p className="text-xs text-zinc-400">{label}</p>
      <div data-figure className="mt-1 text-xl font-semibold tabular-nums text-zinc-100 sm:text-2xl">{typeof children === "number" ? <NumberDisplay value={children} /> : children}</div>
      {note && <p className="mt-0.5 text-xs text-zinc-400">{note}</p>}
    </div>
  )
}

/** The top of a page: its name, what it is for, and what can be done there */
export function PageHeader({ title, action, className, children }: { title: React.ReactNode; action?: React.ReactNode; className?: string; children?: React.ReactNode }) {
  return (
    <header className={cn("mb-5 flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        <h2 className="text-2xl font-bold">{title}</h2>
        {children && <div className="mt-1 max-w-2xl text-sm text-zinc-400">{children}</div>}
      </div>
      {action}
    </header>
  )
}
