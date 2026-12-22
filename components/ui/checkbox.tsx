"use client"

import * as React from "react"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { MeshEdge } from "@/components/shared/mesh-seed"
import { cn } from "@/lib/utils"

// The box or circle itself. The real input lies over it, unseen, so forms,
// labels, keys and screen readers work as with any other
const MARK =
  "pointer-events-none grid size-full place-items-center overflow-hidden text-white transition-[box-shadow,scale] duration-200 ease-out peer-active:scale-90 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-300/60 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-zinc-950 motion-reduce:transition-none"
// Not ticked: colours on the edge, and a breath of them inside while
// pointed at; gray for a value nobody chose or a disabled one. It gives way to the fill, which covers its edge as well
const EMPTY = "empty relative overflow-hidden col-start-1 row-start-1 size-full rounded-[inherit] transition-[opacity,--amhra-cover] duration-200 motion-reduce:transition-none"
const EMPTY_GRAY = "border border-ink/25 bg-field"
// Amhra's colours, or gray for a value nobody chose, growing from the middle
const FILL =
  "fill relative overflow-hidden col-start-1 row-start-1 size-full scale-0 rounded-[inherit] opacity-0 transition-[scale,opacity] duration-250 ease-[cubic-bezier(0.2,0.9,0.3,1.3)] motion-reduce:transition-none"
const REAL = "peer absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"

type Props = Omit<React.ComponentProps<"input">, "type"> & {
  /** Gray: it shows a default, which nobody chose */
  muted?: boolean
}

/** A checkbox whose tick is drawn in. `className` sets its place and size. */
export function Checkbox({ className, muted, indeterminate, ref, ...props }: Props & { indeterminate?: boolean }) {
  const gray = muted || props.disabled
  const input = React.useRef<HTMLInputElement>(null)
  React.useImperativeHandle(ref, () => input.current!)
  React.useEffect(() => {
    if (input.current) input.current.indeterminate = !!indeterminate
  }, [indeterminate])
  return (
    <span className={cn("relative inline-block size-4 shrink-0 has-[:disabled]:opacity-50", className)}>
      <input ref={input} type="checkbox" data-muted={muted || undefined} className={REAL} {...props} />
      <span
        aria-hidden
        className={cn(
          MARK,
          "rounded-[calc(5px*var(--squircle))] peer-checked:[&>.empty]:opacity-0 peer-indeterminate:[&>.empty]:opacity-0",
          "peer-checked:[&>.fill]:scale-100 peer-checked:[&>.fill]:opacity-100 peer-indeterminate:[&>.fill]:scale-100 peer-indeterminate:[&>.fill]:opacity-100",
          "peer-checked:[&_.tick]:[stroke-dashoffset:0] peer-indeterminate:[&_.tick]:[stroke-dashoffset:1] peer-indeterminate:[&_.dash]:[stroke-dashoffset:0]",
          !gray && "peer-hover:[&>.empty]:[--amhra-cover:78%] peer-hover:shadow-[0_0_10px_-2px_rgba(104,189,234,0.6)] peer-checked:shadow-[0_0_14px_-2px_rgba(163,92,255,0.75)]",
        )}
      >
        <span className={cn(EMPTY, gray ? EMPTY_GRAY : "[--amhra-cover:100%]")}>{!gray && <MeshEdge className="rounded-[calc(5px*var(--squircle)-1px)]" />}</span>
        <span className={cn(FILL, gray && "bg-zinc-500")}>{!gray && <MeshCanvas />}</span>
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
  const gray = muted || props.disabled
  return (
    <span className={cn("relative inline-block size-4 shrink-0 has-[:disabled]:opacity-50", className)}>
      <input type="radio" className={REAL} {...props} />
      <span
        aria-hidden
        className={cn(
          MARK,
          "rounded-full peer-checked:[&>.empty]:opacity-0 peer-checked:[&>.fill]:scale-100 peer-checked:[&>.fill]:opacity-100",
          !gray && "peer-hover:[&>.empty]:[--amhra-cover:78%] peer-hover:shadow-[0_0_10px_-2px_rgba(104,189,234,0.6)] peer-checked:shadow-[0_0_14px_-2px_rgba(163,92,255,0.75)]",
        )}
      >
        <span className={cn(EMPTY, gray ? EMPTY_GRAY : "[--amhra-cover:100%]")}>{!gray && <MeshEdge className="rounded-full" />}</span>
        <span className={cn(FILL, gray && "bg-zinc-500")}>{!gray && <MeshCanvas />}</span>
        <span className="fill z-10 col-start-1 row-start-1 size-[40%] scale-0 rounded-full bg-white opacity-0 shadow-[0_1px_2px_rgb(0_0_0/0.35)] transition-[scale,opacity] duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1.6)] motion-reduce:transition-none" />
      </span>
    </span>
  )
}
