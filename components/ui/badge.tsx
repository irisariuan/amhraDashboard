import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
  {
    variants: {
      variant: {
        // The icon's rainbow as a thin edge
        default: "amhra-ring bg-zinc-950 text-zinc-50",
        secondary: "bg-white/10 text-zinc-200",
        destructive: "border border-red-500/40 bg-red-500/15 text-red-300",
        outline: "border border-white/15 text-zinc-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
