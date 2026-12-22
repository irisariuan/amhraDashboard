"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

// The box or circle itself. The real input lies over it, unseen, so forms,
// labels, keys and screen readers work as with any other
const MARK =
  "pointer-events-none grid size-full place-items-center overflow-hidden border text-white transition-[border-color,box-shadow,scale] duration-200 ease-out peer-active:scale-90 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-300/60 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-zinc-950 motion-reduce:transition-none"
// Colours on the edge and a breath of them inside; gray for a value nobody chose
const EMPTY = "amhra-tinted peer-hover:shadow-[0_0_10px_-2px_rgba(104,189,234,0.6)]"
const EMPTY_GRAY = "border-ink/25 bg-field peer-hover:border-ink/45"
// Amhra's colours, or gray for a value nobody chose, growing from the middle
const FILL =
  "col-start-1 row-start-1 size-full scale-0 rounded-[inherit] opacity-0 transition-[scale,opacity] duration-250 ease-[cubic-bezier(0.2,0.9,0.3,1.3)] motion-reduce:transition-none"
const COLOURS = "bg-[image:var(--amhra-mesh-static)] bg-[length:180%_180%] bg-[position:35%_55%]"
const REAL = "peer absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"

type Props = Omit<React.ComponentProps<"input">, "type"> & {
  /** Gray: it shows a default, which nobody chose */
  muted?: boolean
}

/** A checkbox whose tick is drawn in. `className` sets its place and size. */
export function Checkbox({ className, muted, indeterminate, ref, ...props }: Props & { indeterminate?: boolean }) {
  const input = React.useRef<HTMLInputElement>(null)
  React.useImperativeHandle(ref, () => input.current!)
  React.useEffect(() => {
    if (input.current) input.current.indeterminate = !!indeterminate
  }, [indeterminate])
  return (
    <span className={cn("relative inline-block size-4 shrink-0 has-[:disabled]:opacity-50", className)}>
      <input ref={input} type="checkbox" className={REAL} {...props} />
      <span
        aria-hidden
        className={cn(
          MARK,
          muted ? EMPTY_GRAY : EMPTY,
          "rounded-[5px]",
          muted && "peer-checked:border-transparent peer-indeterminate:border-transparent",
          "peer-checked:[&>span]:scale-100 peer-checked:[&>span]:opacity-100 peer-indeterminate:[&>span]:scale-100 peer-indeterminate:[&>span]:opacity-100",
          "peer-checked:[&_.tick]:[stroke-dashoffset:0] peer-indeterminate:[&_.tick]:[stroke-dashoffset:1] peer-indeterminate:[&_.dash]:[stroke-dashoffset:0]",
          !muted && "peer-checked:shadow-[0_0_14px_-2px_rgba(163,92,255,0.75)]",
        )}
      >
        <span className={cn(FILL, muted ? "bg-zinc-500" : COLOURS)} />
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="z-10 col-start-1 row-start-1 size-full drop-shadow-[0_1px_1px_rgb(0_0_0/0.35)] [&>path]:transition-[stroke-dashoffset] [&>path]:duration-250 [&>path]:ease-out [&>path]:[stroke-dasharray:1_2] [&>path]:[stroke-dashoffset:1.2] motion-reduce:[&>path]:transition-none"
        >
          <path className="tick" pathLength={1} d="M3.8 8.4 6.8 11.3 12.2 5" />
          <path className="dash" pathLength={1} d="M4.2 8h7.6" />
        </svg>
      </span>
    </span>
  )
}

/** One option of a set that shares a `name`. `className` sets its place and size. */
export function Radio({ className, muted, ...props }: Props) {
  return (
    <span className={cn("relative inline-block size-4 shrink-0 has-[:disabled]:opacity-50", className)}>
      <input type="radio" className={REAL} {...props} />
      <span
        aria-hidden
        className={cn(
          MARK,
          muted ? `${EMPTY_GRAY} peer-checked:border-transparent` : EMPTY,
          "rounded-full peer-checked:[&>span]:scale-100 peer-checked:[&>span]:opacity-100",
          !muted && "peer-checked:shadow-[0_0_14px_-2px_rgba(163,92,255,0.75)]",
        )}
      >
        <span className={cn(FILL, muted ? "bg-zinc-500" : COLOURS)} />
        <span className="z-10 col-start-1 row-start-1 size-[40%] scale-0 rounded-full bg-white opacity-0 shadow-[0_1px_2px_rgb(0_0_0/0.35)] transition-[scale,opacity] duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1.6)] motion-reduce:transition-none" />
      </span>
    </span>
  )
}
