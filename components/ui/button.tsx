"use client"

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { useLoadingEnd } from "@/components/shared/loading-end"
import { Spinner } from "@/components/shared/spinner"

// Amhra's button. The main one is dark glass with the icon's rainbow as its
// edge; the edge slides and glows on hover and keyboard focus.
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-[background-color,color,box-shadow,opacity] duration-150 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 disabled:aria-busy:pointer-events-auto disabled:aria-busy:opacity-80 active:scale-[0.98] motion-reduce:active:scale-100",
  {
    variants: {
      variant: {
        default:
          "amhra-ring amhra-ring-flow bg-zinc-950 text-zinc-50 hover:bg-zinc-900 focus-visible:ring-2 focus-visible:ring-sky-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
        destructive:
          "border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200 focus-visible:ring-2 focus-visible:ring-red-400/60",
        outline:
          "amhra-ring amhra-ring-quiet border border-ink/10 bg-panel text-zinc-200 hover:border-ink/20 hover:bg-ink/[0.06] hover:text-ink focus-visible:border-transparent",
        secondary:
          "amhra-ring amhra-ring-quiet bg-ink/[0.07] text-zinc-100 hover:bg-ink/[0.12]",
        ghost:
          "amhra-ring amhra-ring-quiet text-zinc-300 hover:bg-ink/[0.06] hover:text-ink",
        link: "rounded-sm text-sky-300 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-sky-300/60",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 px-3",
        lg: "h-11 px-8",
        icon: "h-10 w-10",
        // In a row or on a card, among other small things
        "icon-sm": "h-8 w-8 [&_svg]:h-4 [&_svg]:w-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/** Zooms away when the button is done */
function ButtonSpinner() {
  const icon = React.useRef<HTMLSpanElement>(null)
  useLoadingEnd(icon, "icon")
  return (
    <span ref={icon} className="grid">
      <Spinner decorative className="h-4 w-4 lg:h-4 lg:w-4" />
    </span>
  )
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /** Busy: shows Amhra's loading animation in front and blocks clicks */
  loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, asChild = false, loading, disabled, children, ...props },
    ref
  ) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={asChild ? disabled : disabled || loading}
        aria-busy={loading || undefined}
        // Also a link that looks like one
        data-rubber="whole"
        data-loading={loading || undefined}
        {...props}
      >
        {loading && !asChild ? (
          <>
            <ButtonSpinner />
            {!size?.startsWith("icon") && children}
          </>
        ) : (
          children
        )}
      </Comp>
    )
  }
)
Button.displayName = "Button"

/**
 * What a button in a crowded row says: only its icon on small screens, the
 * words on others. Give the button `SHORT_BUTTON` and the words as its
 * `aria-label`, which the tooltip then shows.
 */
function ShortLabel({ icon, children }: { icon: React.ReactNode; children: string }) {
  return (
    <>
      <span aria-hidden className="sm:hidden [&>svg]:h-4 [&>svg]:w-4">
        {icon}
      </span>
      <span className="max-sm:hidden">{children}</span>
    </>
  )
}
const SHORT_BUTTON = "max-sm:w-9 max-sm:px-0"

export { Button, buttonVariants, ShortLabel, SHORT_BUTTON }
