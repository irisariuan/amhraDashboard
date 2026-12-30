import * as React from "react"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { cn } from "@/lib/utils"

/** For one at the top of a scrolling box, whose edge would cut the glow off */
export const GLOW_ROOM = "pt-14"

/** What stands in place of a list with nothing in it, and what to do about it */
export function Empty({
  icon,
  title,
  children,
  action,
  small,
  className,
}: {
  icon: React.ReactNode
  title: React.ReactNode
  children?: React.ReactNode
  action?: React.ReactNode
  /** For a list inside a card */
  small?: boolean
  className?: string
}) {
  return (
    <div className={cn("flex flex-col items-center text-center", small ? "px-4 py-6" : "px-6 py-10", className)}>
      <div aria-hidden className={cn("relative mb-3", small ? "h-11 w-11" : "h-14 w-14")}>
        {/* The colours shine out from behind the icon */}
        <span className="absolute -inset-3 overflow-hidden rounded-full opacity-45 blur-lg">
          <MeshCanvas />
        </span>
        <span
          className={cn(
            "amhra-ring relative grid h-full w-full place-items-center rounded-2xl bg-zinc-950 text-zinc-200 [--amhra-ring-opacity:0.7]",
            small ? "[&>svg]:h-5 [&>svg]:w-5" : "[&>svg]:h-6 [&>svg]:w-6"
          )}
        >
          {icon}
        </span>
      </div>
      <p className={cn("amhra-bare font-medium text-zinc-100", small ? "text-sm" : "text-base")}>{title}</p>
      {children && <div className="amhra-bare mt-1 max-w-sm text-balance text-sm text-zinc-400">{children}</div>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}
