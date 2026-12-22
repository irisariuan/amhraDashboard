import * as React from "react"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { cn } from "@/lib/utils"

/**
 * A bar that fills up in Amhra's colours, with a light running along it while
 * the work goes on. Without a `value` it is not known how far it is. The
 * pointer over it turns into the loading animation, which shows how far it is
 * too. As a `meter` it shows how full something is instead.
 */
export function Progress({
  value,
  max = 100,
  label,
  detail,
  meter,
  tone,
  hideLabel,
  thin,
  className,
}: {
  value?: number
  max?: number
  label: string
  /** At the end of the line above it, such as "3 of 12" */
  detail?: React.ReactNode
  meter?: boolean
  /** One colour, for something that went wrong or is nearly full */
  tone?: "warning" | "critical"
  /** Only for screen readers */
  hideLabel?: boolean
  /** A fine line, for the edge of something */
  thin?: boolean
  className?: string
}) {
  const id = React.useId()
  const share = value === undefined ? undefined : max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0
  const running = !meter && share !== 1 && !tone
  return (
    <div data-progress-part={label} data-loading={running || undefined} data-progress={running ? share : undefined} className={cn("min-w-0", className)}>
      {(!hideLabel || detail) && (
        <div className="mb-2 flex justify-between gap-3 text-sm">
          <span id={id} className={cn("min-w-0 truncate text-zinc-400", hideLabel && "sr-only")}>
            {label}
          </span>
          <span data-detail="" className="shrink-0 tabular-nums text-zinc-100">{detail}</span>
        </div>
      )}
      <div
        role={meter ? "meter" : "progressbar"}
        aria-label={hideLabel && !detail ? label : undefined}
        aria-labelledby={hideLabel && !detail ? undefined : id}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className={cn("relative overflow-hidden rounded-full bg-ink/10", thin ? "h-0.5" : "h-2")}
      >
        <div
          className={cn(
            "absolute inset-0 overflow-hidden rounded-full transition-[translate] duration-500 ease-[cubic-bezier(0.2,0.9,0.3,1)] motion-reduce:transition-none",
            share === undefined && "amhra-progress-unknown",
            tone === "warning" && "bg-amber-400",
            tone === "critical" && "bg-red-400"
          )}
          // Moved in from the start, which keeps its round end and is cheap to draw
          style={share === undefined ? undefined : { translate: `${(share - 1) * 100}% 0` }}
        >
          {!tone && <MeshCanvas />}
          {running && share !== undefined && <span aria-hidden className="amhra-progress-light absolute inset-0" />}
        </div>
      </div>
    </div>
  )
}
