"use client"

import * as React from "react"

import { SlideHighlight } from "@/components/shared/slide-highlight"
import { BOUNCE, useTabDrag } from "@/hooks/use-tab-drag"
import { cn } from "@/lib/utils"

export interface Segment<T> {
  value: T
  label: React.ReactNode
  /** For labels that are only a picture */
  name?: string
  disabled?: boolean
}

/**
 * One choice out of a few short ones, side by side. The highlight glides to
 * the picked one and can be dragged there, as that of the tabs. In a narrow
 * place the choices wrap onto more lines with `wrap`.
 */
export function Segmented<T extends string | number | boolean | null>({
  value,
  options,
  onChange,
  muted,
  keeps,
  wrap,
  small,
  disabled,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "onChange"> & {
  value: T
  options: readonly Segment<T>[]
  onChange: (value: T) => void
  /** Gray: it shows a default, which nobody chose */
  muted?: boolean
  /** The lit one can be picked too, which makes a default shown here a choice */
  keeps?: boolean
  wrap?: boolean
  small?: boolean
  disabled?: boolean
}) {
  const { held, handlers } = useTabDrag('[role="radio"]', (option) => {
    option.focus({ preventScroll: true })
    option.click()
  })
  const picked = options.findIndex((option) => option.value === value)
  // One stop for the Tab key: the picked one, or the first that can be picked
  const stop = options[picked] && !options[picked].disabled ? picked : options.findIndex((option) => !option.disabled)

  // The arrow keys pick the next one, as in any group of radio buttons
  function onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const all = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])'))
    const next = all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]
    next?.focus()
    next?.click()
  }

  return (
    <div
      role="radiogroup"
      className={cn(
        "group/tabs relative flex w-fit max-w-full select-none items-center gap-1 rounded-xl border border-ink/5 bg-panel p-1 text-zinc-400",
        wrap && "flex-wrap",
        className
      )}
      {...props}
      {...handlers}
      onKeyDown={onKeyDown}
    >
      <SlideHighlight
        selector='[aria-checked="true"]'
        className={cn(
          "rounded-(--radius-inside) transition-[background-color,box-shadow] duration-200",
          muted ? "bg-zinc-600/50" : "amhra-ring bg-zinc-950 shadow-[0_0_18px_-8px_rgba(92,225,255,0.6)] [--amhra-ring-opacity:0.9]"
        )}
        held={held}
        spring={BOUNCE}
      />
      {options.map((option, i) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={i === picked}
          aria-label={option.name}
          data-state={i === picked ? "checked" : "unchecked"}
          disabled={disabled || option.disabled}
          tabIndex={i === stop ? 0 : -1}
          onClick={() => (keeps || i !== picked) && onChange(option.value)}
          className={cn(
            "relative z-10 inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-(--radius-inside) font-medium transition-colors duration-150 hover:text-zinc-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:pointer-events-none disabled:opacity-50 aria-checked:touch-pan-y aria-checked:text-ink data-[under]:text-ink group-data-pressed/tabs:focus-visible:ring-0",
            small ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-sm"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
