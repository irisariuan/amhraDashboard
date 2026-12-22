import * as React from "react"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { cn } from "@/lib/utils"

/**
 * A native range in Amhra's look (.amhra-range), over a track that is filled
 * with the flowing mesh up to the value. `className` sets its place and size.
 */
export function Slider({
  value,
  min = 0,
  max = 100,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "value" | "min" | "max"> & { value: number; min?: number; max?: number }) {
  const percent = max > min ? (Math.min(Math.max(value - min, 0), max - min) / (max - min)) * 100 : 0
  return (
    <span className={cn("relative inline-flex w-full min-w-0 items-center has-[:disabled]:opacity-50", className)}>
      <span aria-hidden className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-[var(--amhra-track)]">
        <span className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}>
          <MeshCanvas />
        </span>
      </span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        className="amhra-range relative w-full min-w-0 disabled:cursor-not-allowed"
        {...props}
      />
    </span>
  )
}
