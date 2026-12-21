import * as React from "react"

import { cn } from "@/lib/utils"

/** A native range in Amhra's look (.amhra-range), filled in its colours up to the value */
export function Slider({
  value,
  min = 0,
  max = 100,
  className,
  style,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "value" | "min" | "max"> & { value: number; min?: number; max?: number }) {
  const percent = max > min ? (Math.min(Math.max(value - min, 0), max - min) / (max - min)) * 100 : 0
  return (
    <input
      type="range"
      value={value}
      min={min}
      max={max}
      className={cn("amhra-range w-full min-w-0 disabled:cursor-not-allowed disabled:opacity-50", className)}
      style={
        {
          // Where the fill ends, and how far Firefox's progress bar must
          // stretch the colours to keep them track-wide
          "--pct": `${percent}%`,
          "--pct-size": `${10000 / Math.max(percent, 1)}%`,
          ...style,
        } as React.CSSProperties
      }
      {...props}
    />
  )
}
