import * as React from "react"

import { MeshFill } from "@/components/shared/mesh-seed"
import { cn } from "@/lib/utils"

/** One of several that can be on at the same time. `place` is its number among those that are */
export function Chip({
  on,
  place,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"button">, "type"> & { on: boolean; place?: number }) {
  return (
    <button
      type="button"
      data-chip=""
      aria-pressed={on}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-[background-color,border-color,color,box-shadow] duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:opacity-50",
        on
          ? "amhra-ring border-transparent bg-ink/[0.06] text-ink shadow-[0_0_16px_-8px_rgba(92,225,255,0.55)]"
          : "border-ink/10 text-zinc-400 hover:border-ink/20 hover:bg-ink/[0.04] hover:text-zinc-200",
        className
      )}
      {...props}
    >
      {on && place !== undefined && (
        <MeshFill aria-hidden className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.6)]">
          {place}
        </MeshFill>
      )}
      {children}
    </button>
  )
}
