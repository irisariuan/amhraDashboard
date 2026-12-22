import * as React from "react"

import { edges, FIELD, type Edges } from "@/components/ui/field"
import { cn } from "@/lib/utils"

/** A field for longer text, which grows with it: from `rows` lines up to about half the screen */
export function Textarea({ className, rows = 3, style, showInvalid, showValid, ...props }: React.ComponentProps<"textarea"> & Edges) {
  return (
    <textarea
      rows={rows}
      className={cn(FIELD, "block field-sizing-content max-h-[50dvh] resize-none", className)}
      // The lines and the padding and edges around them
      style={{ minHeight: `calc(${rows}lh + 1.125rem)`, ...style }}
      {...edges({ showInvalid, showValid })}
      {...props}
      placeholder={props.placeholder ?? " "}
    />
  )
}
