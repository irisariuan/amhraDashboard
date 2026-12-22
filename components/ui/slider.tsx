"use client"

import * as React from "react"
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Moving } from "@/components/shared/motion-blur"
import { DAMPED_SPRING, SPRING } from "@/components/shared/slide-highlight"
import { DepthDot, StepDots } from "@/components/shared/step-dots"
import { useSliderWheel } from "@/hooks/use-slider-wheel"
import { AWAY, toView, useSliderZoom, type SliderView } from "@/hooks/use-slider-zoom"
import { holdStep } from "@/lib/slider-steps"
import { cn } from "@/lib/utils"

// Half the thumb (px): all of it stays inside the track
const HALF = 7
// Pressing this close to the thumb (px) picks it up instead of moving it
const GRAB = 9

/** Where a zoomed-in track goes on beyond its ends, it fades out there */
export function useFadedEnds(view: MotionValue<SliderView>) {
  return useTransform(view, ({ from, zoom }) => {
    if (zoom <= 1.01) return "none"
    const seen = (beyond: number) => `rgb(0 0 0 / ${1 - Math.min(beyond * zoom * 6, 1)})`
    return `linear-gradient(90deg, ${seen(from)}, #000 28px, #000 calc(100% - 28px), ${seen(1 - from - 1 / zoom)})`
  })
}

/**
 * A native range in Amhra's look, over a track that is filled with the flowing
 * mesh up to the value. Holding it still zooms in for a finer choice. With
 * `steps`, it only stops at every so many, shown as white dots, which hold on to
 * the thumb as it is dragged past. Scrolling sideways changes it too, and up and
 * down once it has the focus. The browser's
 * range underneath is for the keyboard, forms and screen readers. `className`
 * sets its place and size.
 */
export function Slider({
  value,
  min = 0,
  max = 100,
  step: finest = 1,
  steps,
  className,
  onPointerUp,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "value" | "min" | "max" | "step" | "ref" | "onPointerUp"> & {
  value: number
  min?: number
  max?: number
  step?: number
  steps?: number
  /** Let go of, after a click or a drag */
  onPointerUp?: () => void
}) {
  const reduce = useReducedMotion()
  const step = steps ?? finest
  const range = max > min ? max - min : 1
  const share = Math.min(Math.max((value - min) / range, 0), 1)
  const rootRef = React.useRef<HTMLSpanElement>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const trackRef = React.useRef<HTMLSpanElement>(null)
  const holdRef = React.useRef<{ id: number; off: number; at: number } | null>(null)
  const [held, setHeld] = React.useState(false)

  const at = useMotionValue(share)
  const put = (to: number) => {
    const input = inputRef.current!
    const most = min + Math.floor(range / step + 1e-6) * step
    const next = Number(Math.min(Math.max(min + Math.round((to * range) / step) * step, min), most).toFixed(8))
    if (Number(input.value) === next) return
    // As if the browser's own slider had moved, so `onChange` gets its usual event
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, String(next))
    input.dispatchEvent(new Event("input", { bubbles: true }))
  }
  const follow = () => {
    if (!holdRef.current) return
    const to = zoom.toShare(holdRef.current.at)
    // It rests on the step it is on until the next one is clearly nearer
    put(steps ? holdStep(to, step / range, (Number(inputRef.current!.value) - min) / range) : to)
  }
  const zoom = useSliderZoom({ length: trackRef, step: step / range, onPan: () => follow() })

  // The thumb springs over to the next step, and small changes stay right under the pointer
  React.useEffect(() => {
    const close = !steps && Math.abs(share - at.get()) * zoom.view.get().zoom < 0.02
    if (reduce || (close && !at.isAnimating())) at.jump(share)
    else animate(at, share, held ? DAMPED_SPRING : SPRING)
  }, [share, at, reduce, steps, held, zoom.view])
  const seen = useTransform(() => Math.min(Math.max(toView(at.get(), zoom.view.get()), 0), 1))
  const left = useTransform(seen, (now) => `${now * 100}%`)
  const clipPath = useTransform(seen, (now) => `inset(0 calc(${1 - now} * (100% - ${HALF * 2}px) + ${HALF}px) 0 0)`)
  const maskImage = useFadedEnds(zoom.view)

  useSliderWheel({
    root: rootRef,
    length: () => trackRef.current?.offsetWidth ?? 0,
    step: step / range,
    share,
    disabled: props.disabled,
    onTurn: put,
    onEnd: onPointerUp,
  })

  const place = (event: React.PointerEvent) => {
    const box = trackRef.current!.getBoundingClientRect()
    return Math.min(Math.max((event.clientX - (holdRef.current?.off ?? 0) - box.left) / box.width, 0), 1)
  }
  const down = (event: React.PointerEvent<HTMLElement>) => {
    if (props.disabled || holdRef.current || event.button !== 0) return
    const box = trackRef.current!.getBoundingClientRect()
    const off = event.clientX - box.left - toView(share, zoom.view.get()) * box.width
    const hold = { id: event.pointerId, off: Math.abs(off) <= GRAB ? off : 0, at: 0 }
    event.currentTarget.setPointerCapture(event.pointerId)
    inputRef.current!.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
    holdRef.current = hold
    hold.at = place(event)
    setHeld(true)
    zoom.press(hold.at)
    if (!hold.off) follow()
  }
  const move = (event: React.PointerEvent) => {
    const hold = holdRef.current
    if (event.pointerId !== hold?.id) return
    const to = place(event)
    const box = trackRef.current!.getBoundingClientRect()
    const off = Math.max(box.top - event.clientY, event.clientY - box.bottom, box.left - event.clientX, event.clientX - box.right)
    zoom.move(to, off > AWAY)
    if (to === hold.at) return
    hold.at = to
    follow()
  }
  const up = (event: React.PointerEvent) => {
    if (event.pointerId !== holdRef.current?.id) return
    holdRef.current = null
    setHeld(false)
    zoom.release(share)
    onPointerUp?.()
  }

  return (
    <span
      ref={rootRef}
      data-held={held || undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      // Keeps the focus on the range
      onMouseDown={(event) => event.preventDefault()}
      className={cn(
        "group/slider relative inline-flex w-full min-w-0 touch-none items-center select-none after:absolute after:inset-x-0 after:-inset-y-2",
        props.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        className,
      )}
    >
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-[var(--amhra-track)] transition-[height] duration-200 ease-out group-data-held/slider:h-2.5 motion-reduce:transition-none"
        style={{ maskImage }}
      >
        <motion.span className="absolute inset-0" style={{ clipPath }}>
          <MeshCanvas />
        </motion.span>
      </motion.span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        ref={inputRef}
        className="amhra-range peer pointer-events-none relative w-full min-w-0 opacity-0"
        {...props}
      />
      <span ref={trackRef} aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: HALF, right: HALF }}>
        <StepDots unit={step / range} view={zoom.view} zoomedOnly={!steps} />
        <Moving className="absolute top-1/2 -mt-[7px] -ml-[7px] size-3.5" style={{ left }}>
          <div className="size-3.5 rounded-full bg-white p-1 shadow-[0_1px_4px_rgb(0_0_0/0.5),0_0_10px_-2px_rgb(92_225_255/0.7)] transition-[scale,box-shadow] duration-200 ease-out group-hover/slider:scale-110 group-has-focus-visible/slider:shadow-[0_0_0_3px_var(--color-zinc-950),0_0_0_5px_rgb(125_211_252/0.6)] group-data-held/slider:scale-125 motion-reduce:transition-none">
            <DepthDot view={zoom.view} />
          </div>
        </Moving>
      </span>
    </span>
  )
}
