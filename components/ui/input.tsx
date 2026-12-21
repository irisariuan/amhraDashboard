import * as React from "react"

import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

// Dark field; on focus its edge turns into the icon's rainbow with a soft glow.
// Phones get 16px text: iOS zooms the whole page into any smaller field on focus
const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "amhra-edge-focus flex h-10 w-full rounded-lg border border-ink/10 bg-field px-3 py-2 text-base text-zinc-100 transition-[border-color,box-shadow] duration-150 [--amhra-fill:var(--color-field)] sm:text-sm file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-zinc-400 hover:border-ink/20 focus-visible:border-transparent focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
