"use client"

import * as React from "react"
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "framer-motion"
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { landOn, landOnMark, RulerLabel, rulerSteps, RulerView } from "@/components/shared/ruler"
import { SOFT_SPRING, SPRING } from "@/components/shared/slide-highlight"
import { Button } from "@/components/ui/button"
import { BOX, FIELD, INNER } from "@/components/ui/field"
import { NumberRoll, type Roll } from "@/components/ui/number-roll"
import { usePadTaps } from "@/components/ui/pad"
import { Segmented } from "@/components/ui/segmented"
import { TimePad } from "@/components/ui/time-pad"
import { AWAY } from "@/hooks/use-slider-zoom"
import { useSwipeSteps } from "@/hooks/use-swipe-steps"
import { DragPace } from "@/lib/drag-pace"
import { digitWorth, readTime, shapeOf, UNIT_MS, writeSpan, writeTime, type TimeUnit } from "@/lib/time-span"
import { cn } from "@/lib/utils"

export interface Span {
  /** Whole milliseconds */
  start: number
  end: number
}

type Held = "start" | "end" | "both" | "view"

// Closest look: how much of a unit there is for each px
const CLOSEST = 0.25
// What the arrow keys, those with Shift, and Page up and down change
const KEY_STEPS: Record<TimeUnit, [number, number, number]> = {
  ms: [1, 100, 1000],
  second: [1000, 10_000, 60_000],
  minute: [60_000, 600_000, 3_600_000],
  hour: [3_600_000, 21_600_000, 86_400_000],
  day: [86_400_000, 604_800_000, 2_592_000_000],
}
// Wider than this (px), a unit is a step the handles spring over
const COARSE = 6
// One press of a zoom button, and holding a handle still, look this much closer
const ZOOM = 3
const HOLD_ZOOM = 8
// Holding still this long (ms) looks closer; moving further than this (px) is not still
const HOLD = 450
const STILL = 3
// While dragging this near a side (px), the view moves along, at most this fast (px a frame)
const EDGE = 22
const PAN = 9
// A handle's width (px), and that of the strip it folds into at the side of the view
const HANDLE = 14
// It gets this much wider while it is held
const HELD = 1.25
const STRIP = 4
// A handle can be taken from this far away (px)
const REACH = 14

const clamp = (n: number, least: number, most: number) => Math.min(Math.max(n, least), Math.max(most, least))

/**
 * Picks a part of something `max` ms long, exact to one `unit`. Drag the
 * start, the end or all of it: from mark to mark, or slowly to anywhere
 * between them. Hold a handle still and the ruler zooms in
 * under it, and back out step by step while it is held off the ruler, or at
 * once on letting go. Pinch, Ctrl + scroll or the buttons
 * zoom too, a sideways scroll moves the view. The times can also be typed,
 * and the arrow keys change the digit at the caret. With `lengths` there is a
 * choice to pick a start and a length instead: the start then takes the length
 * along, and the handle at the end sets how long it is.
 */
export function TimeRange(props: Omit<React.ComponentProps<typeof TimeRuler>, "single">) {
  return <TimeRuler {...props} />
}

/**
 * Picks only how long something is, up to `max` ms: one marker on the ruler of
 * `TimeRange`, which counts from 0. A press anywhere brings the marker there.
 * Dragged, it lands on the marks, and slowly on round lengths between them; the
 * closer the look, the finer they are.
 */
export function TimeLength({ value, onChange, ...props }: { value: number; onChange: (ms: number) => void } & Pick<React.ComponentProps<typeof TimeRuler>, "max" | "unit" | "shortest" | "beside" | "gray" | "disabled" | "className" | "aria-label">) {
  return <TimeRuler {...props} single value={{ start: 0, end: value }} onChange={(next) => onChange(next.end)} />
}

function TimeRuler({
  value,
  max: length,
  unit = "ms",
  shortest = UNIT_MS[unit],
  onChange,
  typed,
  lengths,
  longest = Infinity,
  single,
  beside,
  gray,
  disabled,
  className,
  "aria-label": ariaLabel,
}: {
  value: Span
  max: number
  /** The smallest step. Values are still in ms */
  unit?: TimeUnit
  /** The least there has to be between start and end */
  shortest?: number
  onChange: (value: Span) => void
  /** What a time put in a field makes of it. Without it only that end moves, up to the other */
  typed?: (part: "start" | "length" | "end", ms: number) => Span
  /** Offers to pick a start and a length instead of a start and an end */
  lengths?: boolean
  /** The most there can be between start and end, when picked as a length */
  longest?: number
  /** Only the end can be moved, which then is the length */
  single?: boolean
  /** Stands next to the field of a `single` one */
  beside?: React.ReactNode
  /** Nobody chose the value: it has no colour, and a press on it chooses it */
  gray?: boolean
  disabled?: boolean
  className?: string
  "aria-label"?: string
}) {
  const t = useT()
  const reduce = useReducedMotion()
  const track = React.useRef<HTMLDivElement>(null)
  const startRef = React.useRef<HTMLDivElement>(null)
  const endRef = React.useRef<HTMLDivElement>(null)
  const { start, end } = value
  const [byLength, setByLength] = React.useState(false)
  const lasting = single || (!!lengths && byLength)
  const one = UNIT_MS[unit]
  const max = Math.floor(length / one) * one
  const hours = max >= 3_600_000
  const write = (ms: number) => writeTime(ms, unit, hours)
  // How far each end can go
  const lastStart = lasting ? max - (end - start) : end - shortest
  const lastEnd = lasting ? Math.min(start + longest, max) : max

  // The view: `at` ms is shown at `anchor` px, with e^zoom ms for each px
  const [width, setWidth] = React.useState(0)
  const zoom = useMotionValue(0)
  const at = useMotionValue(0)
  const anchor = React.useRef(0)
  const [view, setView] = React.useState({ from: 0, per: 1 })
  const widest = width ? max / width : 1
  const closest = Math.min(CLOSEST * one, widest)

  // The handles run after the value on a spring, except under a finger
  const startAt = useMotionValue(start)
  const endAt = useMotionValue(end)
  const [shown, setShown] = React.useState(value)
  const [held, setHeld] = React.useState<Held | null>(null)

  const drag = React.useRef<{
    id: number
    what: Held
    /** From the pointer to what it holds, px */
    off: number
    x: number
    still: number
    moved: boolean
    /** Pressed beside the marker, which comes to the pointer */
    jumps: boolean
    length: number
    /** Zoom to go back to, once holding still has changed it */
    before: number | null
    /** Held off the ruler, above or below it */
    away: boolean
    /** This time stays picked while it zooms out, as it may no longer be under the pointer */
    kept: number | null
    /** Since then a pointer at `at` stands for the place `to`, so that both ends can still be reached */
    turn: { at: number; to: number } | null
  } | null>(null)
  // Not slowly, what is dragged goes from mark to mark
  const [pace] = React.useState(() => new DragPace())
  const pinch = React.useRef(new Map<number, number>())
  const holding = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const look = () => {
    const per = clamp(Math.exp(zoom.get()), closest, widest)
    return { per, from: clamp(at.get() - anchor.current * per, 0, max - width * per) }
  }
  /** The place on the ruler that the pointer stands for */
  const placeOf = (now: NonNullable<typeof drag.current>) => {
    if (!now.turn) return now.x - now.off
    const { at: from, to } = now.turn
    return clamp(now.x > from ? to + ((now.x - from) * (width - to)) / Math.max(width - from, 1) : (now.x * to) / Math.max(from, 1), 0, width)
  }
  const see = () => {
    const seen = look()
    setView(seen)
    const now = drag.current
    if (now && now.kept !== null) now.turn = { at: now.x, to: clamp((now.kept - seen.from) / seen.per, 0, width) }
    else follow()
  }
  useMotionValueEvent(zoom, "change", see)
  useMotionValueEvent(at, "change", see)
  useMotionValueEvent(startAt, "change", (ms) => setShown((was) => ({ ...was, start: ms })))
  useMotionValueEvent(endAt, "change", (ms) => setShown((was) => ({ ...was, end: ms })))

  // A new width keeps the whole in view if it was, or else the same place
  const resize = React.useEffectEvent((next: number) => {
    const whole = !width || view.per >= widest * 0.999
    setWidth(next)
    const per = whole ? max / next : Math.min(view.per, max / next)
    zoom.jump(Math.log(per))
    anchor.current = 0
    at.jump(whole ? 0 : view.from)
    setView({ per, from: clamp(whole ? 0 : view.from, 0, max - next * per) })
  })
  React.useLayoutEffect(() => {
    const el = track.current
    if (!el) return
    const sizes = new ResizeObserver(([entry]) => resize(entry.contentRect.width))
    sizes.observe(el)
    return () => sizes.disconnect()
  }, [max])

  // A single marker always goes from one round length to the next
  const coarse = single || one / view.per > COARSE
  React.useEffect(() => {
    const own = held && held !== "view" && !coarse && !pace.snaps
    for (const [motion, ms] of [[startAt, start], [endAt, end]] as const) {
      if (motion.get() === ms) continue
      if (own || reduce) motion.jump(ms)
      else animate(motion, ms, SPRING)
    }
  }, [start, end, held, coarse, startAt, endAt, reduce, pace])

  /** Zooms to `per` ms a px; what is at `x` px stays there, or `ms` goes there */
  function zoomTo(per: number, x: number, ms?: number, jump = false) {
    const now = look()
    anchor.current = x
    at.jump(now.from + x * now.per)
    const to = Math.log(clamp(per, closest, widest))
    zoom.jump(Math.log(now.per))
    if (jump || reduce) {
      zoom.jump(to)
      if (ms !== undefined) at.jump(ms)
      return
    }
    animate(zoom, to, SOFT_SPRING)
    if (ms !== undefined) animate(at, ms, SOFT_SPRING)
  }

  function panBy(px: number) {
    const { from, per } = look()
    zoom.jump(Math.log(per))
    anchor.current = 0
    at.jump(clamp(from + px * per, 0, max - width * per))
  }

  function change(next: Span) {
    const s = clamp(Math.round(next.start / one) * one, 0, max - shortest)
    const e = clamp(Math.round(next.end / one) * one, s + shortest, max)
    if (gray || s !== start || e !== end) onChange({ start: s, end: e })
  }
  const setStart = (ms: number) => {
    if (!lasting) return change({ start: clamp(ms, 0, lastStart), end })
    // Rounded first, so that the length stays the same
    const s = clamp(Math.round(ms / one) * one, 0, lastStart)
    change({ start: s, end: s + end - start })
  }
  const setEnd = (ms: number) => change({ start, end: clamp(ms, start + shortest, lastEnd) })
  /** Where something dragged to `ms` stops, up to `most`. `now` is where it is, unless it is to come from there at once */
  const stopAt = (ms: number, per: number, most: number, now?: number) =>
    pace.snaps ? landOnMark(ms, per, one, most, now) : single ? landOn(ms, per, one, most) : ms

  /** Puts what is held under the pointer, also when the view moved and the pointer did not. `fresh`: it comes there from elsewhere */
  function follow(fresh = false) {
    const now = drag.current
    if (!now || now.what === "view" || !now.moved) return
    const { from, per } = look()
    const ms = from + placeOf(now) * per
    if (now.kept !== null) now.kept = ms
    if (now.what === "start") setStart(stopAt(ms, per, lastStart, start))
    else if (now.what === "end") setEnd(stopAt(ms, per, lastEnd, fresh ? undefined : end))
    else {
      const s = clamp(Math.round(stopAt(ms, per, max - now.length, start) / one) * one, 0, max - now.length)
      change({ start: s, end: s + now.length })
    }
  }

  // Held still, it looks closer and closer; off the ruler, further and further away
  const closer = React.useEffectEvent(() => {
    const now = drag.current
    const { per } = look()
    if (!now || (now.what !== "start" && now.what !== "end")) return
    if (now.jumps && !now.moved) {
      now.moved = true
      follow(true)
      waitStill()
      return
    }
    const ms = now.what === "start" ? start : end
    if (now.away) {
      if (per >= widest * 0.99) return
      // First back to where it began
      const to = now.before !== null && per < now.before * 0.99 ? Math.min(per * HOLD_ZOOM, now.before) : per * HOLD_ZOOM
      now.kept = ms
      zoomTo(to, clamp((ms - look().from) / per, 0, width))
    } else {
      if (per <= closest * 1.01) return
      now.before ??= per
      now.kept = null
      // Where the pointer is, so nothing under it moves
      zoomTo(per / HOLD_ZOOM, placeOf(now), ms)
    }
    holding.current = setTimeout(() => closer(), HOLD * 2)
  })
  const waitStill = React.useEffectEvent(() => {
    clearTimeout(holding.current)
    holding.current = setTimeout(() => closer(), HOLD)
  })

  // Near a side, the view goes along
  const along = React.useEffectEvent(() => {
    const now = drag.current
    if (!now?.moved || now.what === "view" || (now.kept !== null && zoom.isAnimating())) return
    const into = now.x < EDGE ? now.x - EDGE : now.x > width - EDGE ? now.x - width + EDGE : 0
    const { from, per } = look()
    if (!into || (into < 0 ? from <= 0 : from >= max - width * per - 0.01)) return
    clearTimeout(holding.current)
    now.kept = null
    panBy(clamp(into / EDGE, -1, 1) * PAN)
  })
  const dragging = held !== null
  React.useEffect(() => {
    if (!dragging) return
    let frame = requestAnimationFrame(function run() {
      along()
      frame = requestAnimationFrame(run)
    })
    return () => cancelAnimationFrame(frame)
  }, [dragging])
  React.useEffect(() => () => clearTimeout(holding.current), [])

  const place = (event: { clientX: number }) => event.clientX - track.current!.getBoundingClientRect().left

  function down(event: React.PointerEvent) {
    if (disabled || event.button !== 0) return
    const x = place(event)
    pinch.current.set(event.pointerId, x)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (pinch.current.size > 1) {
      // A second finger: from now on it is a pinch
      clearTimeout(holding.current)
      drag.current = null
      setHeld("view")
      return
    }
    const { from, per } = look()
    const s = (start - from) / per
    const e = (end - from) / per
    const reach = event.pointerType === "touch" ? REACH * 1.6 : REACH
    // The middle of a short range still moves all of it
    const inner = Math.min(reach, Math.max((e - s) / 3, 0))
    const nearStart = x - s >= -reach && x - s <= inner
    const nearEnd = e - x >= -reach && e - x <= inner
    // Of two that are close together, the one on the pointer's side
    // A single marker has no start that could be out of view
    const strip = folded(x, single ? 0 : s, e, width, reach)
    const byMarker = nearEnd || strip === "end"
    // With one marker, a press beside it takes it there. Zoomed in, a drag there moves the view
    const jumps = !!single && !byMarker && view.per >= widest * 0.999
    const what: Held = single
      ? byMarker || jumps ? "end" : "view"
      : strip ?? (nearStart && (!nearEnd || x < (s + e) / 2) ? "start" : nearEnd ? "end" : x > s && x < e && (s >= 0 || e <= width) ? "both" : "view")
    drag.current = {
      id: event.pointerId,
      what,
      // A strip is pulled out to the pointer
      off: strip || jumps ? 0 : what === "end" ? x - e : what === "view" ? 0 : x - s,
      x,
      still: x,
      moved: false,
      jumps,
      length: end - start,
      before: null,
      away: false,
      kept: null,
      turn: null,
    }
    pace.press(event.clientX, event.clientY, event.timeStamp)
    setHeld(what)
    if (what === "start" || what === "end") {
      const handle = what === "start" ? startRef : endRef
      handle.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
      // A finger may only be about to scroll the page
      if (jumps && event.pointerType !== "touch") come()
      waitStill()
    }
  }

  function come() {
    if (!drag.current) return
    drag.current.moved = true
    follow(true)
  }

  function move(event: React.PointerEvent) {
    const fingers = pinch.current
    if (!fingers.has(event.pointerId)) return
    const x = place(event)
    if (fingers.size > 1) {
      const [a, b] = [...fingers.values()]
      fingers.set(event.pointerId, x)
      const [c, d] = [...fingers.values()]
      const { from, per } = look()
      const middle = from + ((a + b) / 2) * per
      zoomTo((per * Math.max(Math.abs(a - b), 12)) / Math.max(Math.abs(c - d), 12), (c + d) / 2, middle, true)
      return
    }
    fingers.set(event.pointerId, x)
    const now = drag.current
    if (!now) return
    const box = track.current!.getBoundingClientRect()
    const away = event.clientY < box.top - AWAY || event.clientY > box.bottom + AWAY
    if (away !== now.away) {
      now.away = away
      if (now.what === "start" || now.what === "end") waitStill()
    }
    if (!now.moved && Math.abs(x - now.still) < STILL) return
    pace.move(event.clientX, event.clientY, event.timeStamp)
    if (now.what === "view") panBy(now.moved ? now.x - x : 0)
    now.x = x
    now.moved = true
    if (now.what === "view") return
    follow()
    if (now.what !== "both" && Math.abs(x - now.still) > STILL) {
      now.still = x
      waitStill()
    }
  }

  function up(event: React.PointerEvent) {
    pinch.current.delete(event.pointerId)
    if (pinch.current.size) return
    clearTimeout(holding.current)
    const now = drag.current
    drag.current = null
    setHeld(null)
    if (!now || event.type === "pointercancel") return
    const { from, per } = look()
    if (now.jumps && !now.moved) setEnd(stopAt(from + now.x * per, per, lastEnd))
    else if (gray && now.what === "end" && !now.moved) onChange(value)
    else if (now.what === "view" && !now.moved) {
      // A click beside it brings the nearer end there
      const ms = from + now.x * per
      if (!single && Math.abs(ms - start) < Math.abs(ms - end)) setStart(stopAt(ms, per, lastStart))
      else setEnd(stopAt(ms, per, lastEnd))
    }
    // Not closer again, if it was held off the ruler for longer
    if (now.before !== null && per < now.before * 0.999) {
      const ms = now.what === "start" ? start : end
      zoomTo(now.before, clamp((ms - from) / per, 0, width))
    }
  }

  const onWheel = React.useEffectEvent((event: WheelEvent) => {
    if (disabled) return
    const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.shiftKey ? event.deltaY : 0
    if (event.ctrlKey || event.metaKey) {
      // Pinching a touchpad arrives as this too, in small steps
      event.preventDefault()
      zoomTo(look().per * Math.exp(clamp(event.deltaY, -40, 40) * 0.012), place(event), undefined, true)
    } else if (sideways && view.per < widest * 0.999) {
      event.preventDefault()
      panBy(sideways)
    }
  })
  React.useEffect(() => {
    const el = track.current
    const wheel = (event: WheelEvent) => onWheel(event)
    // Once it zoomed under a finger, that finger no longer scrolls the page
    const stay = (event: TouchEvent) => {
      if (drag.current && drag.current.before !== null && event.cancelable) event.preventDefault()
    }
    el?.addEventListener("wheel", wheel, { passive: false })
    el?.addEventListener("touchmove", stay, { passive: false })
    return () => {
      el?.removeEventListener("wheel", wheel)
      el?.removeEventListener("touchmove", stay)
    }
  }, [])

  function onKey(event: React.KeyboardEvent, which: "start" | "end") {
    if (gray && !disabled && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault()
      return onChange(value)
    }
    const ms = which === "start" ? start : end
    const [small, large, page] = KEY_STEPS[unit]
    const step = event.shiftKey ? large : small
    const to: Record<string, number> = {
      ArrowLeft: ms - step,
      ArrowDown: ms - step,
      ArrowRight: ms + step,
      ArrowUp: ms + step,
      PageDown: ms - page,
      PageUp: ms + page,
      Home: which === "start" ? 0 : start + shortest,
      End: which === "start" ? lastStart : lastEnd,
    }
    if (disabled || !(event.key in to)) return
    event.preventDefault()
    const next = to[event.key]
    if (which === "start") setStart(next)
    else setEnd(next)
    show(next)
  }

  function put(part: "start" | "length" | "end", ms: number) {
    if (typed) {
      const next = typed(part, ms)
      if (next.start !== start || next.end !== end) onChange(next)
      show(part === "start" ? next.start : next.end)
      return
    }
    if (part === "start") setStart(ms)
    else setEnd(part === "length" ? start + ms : ms)
    show(part === "length" ? start + ms : ms)
  }

  /** Brings a moment into view if it is not */
  function show(ms: number) {
    const { from, per } = look()
    if (ms < from || ms > from + width * per) zoomTo(per, width / 2, clamp(ms, (width / 2) * per, max - (width / 2) * per))
  }

  const { step, small } = rulerSteps(view.per, one)
  const parts = step >= 1000 ? 0 : step >= 100 ? 1 : step >= 10 ? 2 : 3
  const first = Math.ceil(view.from / small)
  const marks = width ? Math.max(Math.floor(Math.min(view.from + width * view.per, max) / small) - first + 1, 0) : 0
  const xOf = (ms: number) => (ms - view.from) / view.per
  const left = xOf(shown.start)
  const right = xOf(shown.end)
  const whole = view.per >= widest * 0.999
  const zoomed = !whole && width > 0
  // The times and marks fade out just before a handle. Right under its edge, white
  // ones would shine through where that lies between two pixels, and flicker as it moves
  const gaps = `linear-gradient(90deg, ${(single ? (["end"] as const) : (["start", "end"] as const))
    .map((which) => {
      const [at, thick] = handleBox(which, which === "start" ? left : right, width)
      const more = held === which ? thick * (HELD - 1) : 0
      const from = HANDLE + at - (which === "start" ? more : 0)
      const to = HANDLE + at + thick + (which === "end" ? more : 0)
      return `#000 ${from - 5}px, transparent ${from - 1}px, transparent ${to + 1}px, #000 ${to + 5}px`
    })
    .join(", ")})`

  const handle = (which: "start" | "end") => {
    const x = which === "start" ? left : right
    const [at, thick] = handleBox(which, x, width)
    // From a whole handle (0) to a strip (1)
    const fold = (HANDLE - thick) / (HANDLE - STRIP)
    const ms = which === "start" ? start : end
    // What it says: a time, or how long it lasts
    const long = lasting && which === "end"
    const says = long ? end - start : ms
    return (
      <div
        ref={which === "start" ? startRef : endRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={t(which === "start" ? "dateTime.start" : long ? "timeRange.length" : "dateTime.end")}
        aria-valuemin={which === "start" ? 0 : long ? shortest : start + shortest}
        aria-valuemax={which === "start" ? lastStart : long ? lastEnd - start : max}
        aria-valuenow={says}
        aria-valuetext={write(says)}
        aria-disabled={disabled || undefined}
        onKeyDown={(event) => onKey(event, which)}
        data-no-pull
        className={cn(
          "group absolute inset-y-0 z-10 w-(--thick) cursor-ew-resize touch-none outline-hidden after:absolute after:inset-y-0 after:-inset-x-[7px]",
          held === which && "z-20",
        )}
        // Beside the time it marks, so the two never lie on each other
        style={{ left: 0, transform: `translateX(${at}px)`, "--thick": `${thick}px`, "--wide": held === which && fold < 0.5 ? HELD : 1 } as React.CSSProperties}
      >
        <span
          className={cn(
            "grid h-full w-full place-items-center overflow-hidden border shadow-[0_0_14px_-2px_var(--amhra-handle-glow)] transition-[scale,box-shadow] duration-200 group-focus-visible:shadow-[0_0_0_2px_var(--color-sky-300),0_0_18px_var(--amhra-handle-glow)]",
            which === "start" ? "origin-right rounded-l-lg" : "origin-left rounded-r-lg",
            "scale-x-(--wide)",
          )}
          // As a strip it is round at both ends, and bright enough to be found
          style={{
            borderRadius: fold > 0.5 ? STRIP : undefined,
            background: `color-mix(in srgb, var(--amhra-handle-strip) ${fold * 100}%, var(--amhra-handle))`,
            borderColor: `color-mix(in srgb, var(--amhra-handle-strip) ${fold * 100}%, var(--amhra-handle-edge))`,
          }}
        >
          <span className="h-5 w-0.5 rounded-full bg-(--amhra-handle-grip)" style={{ opacity: 1 - fold * 2 }} />
        </span>
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-ink/10 bg-zinc-950/95 px-1.5 py-0.5 text-xs tabular-nums shadow-lg transition-[opacity,translate] duration-150 motion-reduce:transition-none",
            held === which ? "opacity-100" : "translate-y-1 opacity-0",
          )}
          style={{ marginLeft: clamp(at + thick / 2, 34, width - 34) - at - thick / 2 }}
        >
          {write(says)}
        </span>
      </div>
    )
  }

  return (
    <div role="group" aria-label={ariaLabel} className={cn("grid gap-3", disabled && "opacity-50", className)}>
      {lengths && (
        <Segmented
          small
          aria-label={t("timeRange.mode")}
          value={byLength}
          options={[
            { value: false, label: t("timeRange.byEnd") },
            { value: true, label: t("timeRange.byLength") },
          ]}
          onChange={setByLength}
          disabled={disabled}
        />
      )}
      <div className={single ? "flex flex-wrap items-end gap-x-3 gap-y-2 *:first:w-40" : "grid grid-cols-3 gap-2"}>
        {!single && <TimeField label={t("dateTime.start")} ms={start} max={typed ? max : lastStart} hours={hours} unit={unit} disabled={disabled} onChange={(ms) => put("start", ms)} />}
        <TimeField label={t("timeRange.length")} ms={end - start} max={typed ? max : lastEnd - start} hours={hours} unit={unit} disabled={disabled} onChange={(ms) => put("length", ms)} />
        {single ? beside : lasting ? (
          // It follows from the other two
          <div className="grid min-w-0 content-start gap-1 text-xs text-zinc-400">
            {t("dateTime.end")}
            <output className="flex h-10 min-w-0 items-center overflow-hidden px-2 text-sm tabular-nums text-zinc-300 sm:px-3">{write(end)}</output>
          </div>
        ) : (
          <TimeField label={t("dateTime.end")} ms={end} max={max} hours={hours} unit={unit} disabled={disabled} onChange={(ms) => put("end", ms)} />
        )}
      </div>

      {/* Room at the sides for the handles at the very start and end */}
      <div className="px-3.5">
        <div
          ref={track}
          onPointerDown={down}
          // The handle keeps the focus it just got
          onMouseDown={(event) => (drag.current?.what === "start" || drag.current?.what === "end") && event.preventDefault()}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onLostPointerCapture={(event) => event.target === event.currentTarget && up(event)}
          data-no-pull
          data-rubber="ends"
          className={cn(
            "relative h-16 select-none transition-[filter] duration-200",
            gray && held === null && "grayscale",
            zoomed ? "touch-none" : "touch-pan-y",
            held === "both" || held === "view" ? "cursor-grabbing" : "cursor-grab",
            disabled && "pointer-events-none",
          )}
        >
          <div aria-hidden className="absolute inset-y-0 -inset-x-3.5 overflow-hidden rounded-lg border border-ink/10 bg-field">
            <div className="absolute inset-y-0 inset-x-[13px]">
              <div
                className="absolute inset-0 opacity-60"
                style={{ clipPath: `inset(0 ${clamp(width - right, -14, width + 14)}px 0 ${clamp(single ? left - 14 : left, -14, width + 14)}px)` }}
              >
                <div className="absolute inset-y-0 -inset-x-3.5">
                  <MeshCanvas className="absolute inset-0" />
                </div>
              </div>
              <div className="absolute inset-y-0 -inset-x-3.5" style={{ maskImage: gaps, WebkitMaskImage: gaps }}>
                <div className="absolute inset-y-0 inset-x-3.5">
                  {Array.from({ length: marks }, (_, i) => {
                    const n = first + i
                    const major = (n * small) % step === 0
                    const inside = n * small >= shown.start && n * small <= shown.end
                    return (
                      <span
                        key={n * small}
                        className={cn("absolute bottom-0 w-px", major ? "h-4" : "h-2", inside ? "bg-ink/60" : "bg-ink/25")}
                        style={{ left: 0, transform: `translateX(${xOf(n * small)}px)` }}
                      />
                    )
                  })}
                  <RulerView value={{ ...view, width }}>
                    <AnimatePresence initial={false}>
                      {Array.from({ length: marks }, (_, i) => (first + i) * small)
                        .filter((ms) => ms % step === 0)
                        .map((ms) => (
                          <RulerLabel key={ms} ms={ms} inside={ms >= shown.start && ms <= shown.end}>
                            {unit === "ms" ? writeSpan(ms, parts, hours) : write(ms)}
                          </RulerLabel>
                        ))}
                    </AnimatePresence>
                  </RulerView>
                </div>
              </div>
            </div>
          </div>
          {!single && handle("start")}
          {handle("end")}
        </div>
      </div>

      <div className="flex items-center gap-1">
        <Overview max={max} from={view.from} span={width * view.per} start={shown.start} end={shown.end} on={zoomed} go={(ms) => zoomTo(view.per, width / 2, ms, true)} />
        <Button type="button" variant="ghost" size="icon" className="size-8" disabled={disabled || whole} aria-label={t("timeRange.zoomOut")} onClick={() => zoomTo(Math.exp(zoom.isAnimating() ? zoom.get() : Math.log(view.per)) * ZOOM, width / 2)}>
          <ZoomOut className="size-4" aria-hidden />
        </Button>
        <Button
          type="button" variant="ghost" size="icon" className="size-8"
          disabled={disabled || view.per <= closest * 1.01}
          aria-label={t("timeRange.zoomIn")}
          onClick={() => {
            // Towards what is picked: all of it while that still fits, then its start
            const fits = (end - start) / (view.per / ZOOM) < width * 0.9
            zoomTo(view.per / ZOOM, width / 2, fits ? (start + end) / 2 : start)
          }}
        >
          <ZoomIn className="size-4" aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="size-8" disabled={disabled || whole} aria-label={t("timeRange.whole")} onClick={() => zoomTo(widest, width / 2)}>
          <Maximize2 className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  )
}

/**
 * Where a handle is and how wide. It lies beside the time it marks, so the two
 * never lie on each other; out of view it is squashed into a strip against the
 * side. With both on one side, the strips stand next to each other.
 */
function handleBox(which: "start" | "end", x: number, width: number): [left: number, thick: number] {
  const aside = STRIP + 2
  const least = -HANDLE + (which === "end" ? aside : 0)
  const most = width + HANDLE - (which === "start" ? aside : 0)
  const from = which === "start" ? x - HANDLE : x
  const left = clamp(from, least, most - STRIP)
  return [left, clamp(from + HANDLE, least + STRIP, most) - left]
}

/** The strip, if any, that a press at `x` is on */
function folded(x: number, start: number, end: number, width: number, reach: number): Held | undefined {
  const hits = ([["start", start], ["end", end]] as const).flatMap(([which, at]) => {
    if (at >= 0 && at <= width) return []
    const [left, thick] = handleBox(which, at, width)
    const off = Math.abs(x - left - thick / 2)
    return off <= reach ? [{ which, off }] : []
  })
  return hits.sort((a, b) => a.off - b.off)[0]?.which
}

/** All of it, small: what is picked, and the part in view, which can be dragged */
function Overview({ max, from, span, start, end, on, go }: { max: number; from: number; span: number; start: number; end: number; on: boolean; go: (middle: number) => void }) {
  const percent = (ms: number) => `${(ms / max) * 100}%`
  const drive = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    go(clamp((event.clientX - box.left) / box.width, 0, 1) * max)
  }
  return (
    <div
      aria-hidden
      data-no-pull
      className={cn("relative mr-2 flex h-8 flex-1 touch-none items-center transition-opacity duration-200", on ? "cursor-pointer" : "pointer-events-none opacity-0")}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drive(event)
      }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && drive(event)}
    >
      <span className="relative h-1.5 w-full rounded-full bg-[var(--amhra-track)]">
        <span className="absolute inset-y-0 min-w-0.5 rounded-full bg-sky-400/70" style={{ left: percent(start), width: percent(end - start) }} />
        <span className="absolute -inset-y-1 min-w-2 rounded-full border border-ink/50 bg-ink/10" style={{ left: `min(${percent(from)}, 100% - 0.5rem)`, width: percent(span) }} />
      </span>
    </div>
  )
}

/**
 * A time to type in, or to enter on its own pad, which a touch opens instead
 * of the phone's keyboard; touched again, that one comes. Up and down change the digit at
 * the caret; swiping up and down changes the hours, minutes, seconds or
 * milliseconds under the finger.
 */
function TimeField({ label, ms, max, hours, unit, disabled, onChange }: { label: string; ms: number; max: number; hours: boolean; unit: TimeUnit; disabled?: boolean; onChange: (ms: number) => void }) {
  const input = React.useRef<HTMLInputElement>(null)
  const box = React.useRef<HTMLSpanElement>(null)
  const [pad, setPad] = React.useState(false)
  const reduce = useReducedMotion()
  const [draft, setDraft] = React.useState<string | null>(null)
  const [roll, setRoll] = React.useState<Roll & { left: number; width: number } | null>(null)
  const written = writeTime(ms, unit, hours)
  // The digit to stay on, counted from the end as the front can grow
  const digit = React.useRef<number | null>(null)

  React.useLayoutEffect(() => {
    if (digit.current === null) return
    const index = written.length - digit.current
    input.current?.setSelectionRange(index, index + 1)
    digit.current = null
  }, [written])

  // The part being swiped, counted from the end, and where the time has got to:
  // a throw can be faster than the page is drawn
  const parts = React.useRef<HTMLSpanElement>(null)
  const [part, setPart] = React.useState(0)
  const swipe = React.useRef({ part: 0, ms: 0 })
  const { on, swiping, wasSwipe } = useSwipeSteps({
    input,
    off: disabled,
    begin(x) {
      const middles = Array.from(parts.current!.querySelectorAll("[data-part]"), (el) => {
        const { left, width } = el.getBoundingClientRect()
        return Math.abs(left + width / 2 - x)
      }).reverse()
      const at = middles.indexOf(Math.min(...middles))
      swipe.current = { part: at, ms: draft === null ? ms : (readTime(draft, unit) ?? ms) }
      setPart(at)
      setDraft(null)
      setPad(false)
    },
    step(times, speed) {
      const now = swipe.current
      // Slowly to the single millisecond
      const worth = [speed > 0.35 ? 10 : 1, 1000, 60_000, 3_600_000, 86_400_000][now.part + ["ms", "second", "minute", "hour", "day"].indexOf(unit)]
      const to = clamp(now.ms + times * worth, 0, max)
      if (to === now.ms) return
      rollTo(writeTime(now.ms, unit, hours), to, to > now.ms ? 1 : -1)
      now.ms = to
      onChange(to)
    },
  })

  // Only the whole keyboard of a phone has a ":"
  const taps = usePadTaps({ input, open: pad, setOpen: setPad, keyboard: "text", off: disabled })

  function rollTo(from: string, to: number, way: 1 | -1) {
    const el = input.current
    if (!el || reduce) return
    setRoll({ from, to: writeTime(to, unit, hours), way, left: el.offsetLeft, width: el.offsetWidth })
  }

  function finish() {
    if (draft === null) return
    setDraft(null)
    const read = readTime(draft, unit)
    if (read !== null && read !== ms) onChange(clamp(read, 0, max))
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    const el = event.currentTarget
    if (event.key === "Enter") return finish()
    if (event.key === "Escape" && draft !== null) {
      event.stopPropagation()
      return setDraft(null)
    }
    const way = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0
    if (!way) return
    event.preventDefault()
    const now = draft === null ? ms : (readTime(draft, unit) ?? ms)
    const text = writeTime(now, unit, hours)
    const caret = draft === null ? (el.selectionStart ?? text.length) : text.length
    let index = Math.min(caret, text.length - 1)
    if (!digitWorth(text, index, unit)) index -= 1
    const to = clamp(now + way * digitWorth(text, index, unit), 0, max)
    setDraft(null)
    if (to === ms) return
    digit.current = text.length - index
    rollTo(text, to, way)
    onChange(to)
  }

  return (
    <label className="grid min-w-0 gap-1 text-xs text-zinc-400">
      <span className="flex justify-between gap-1">
        {label}
        {/* "1:30" alone could be minutes or hours */}
        {unit !== "ms" && <span className="text-zinc-500">{shapeOf(unit, hours)}</span>}
      </span>
      <span ref={box} className={cn(FIELD, BOX, "px-2 tabular-nums sm:pl-3 sm:pr-1")}>
        {/* The same text unseen, to find the part under a finger and light it up */}
        <span ref={parts} aria-hidden className="pointer-events-none absolute left-2 whitespace-pre text-transparent sm:left-3">
          {written.split(/([:.])/).map((text, i, all) =>
            i % 2 ? (
              text
            ) : (
              <span key={all.length - i} data-part className="relative">
                <span
                  className={cn(
                    "absolute -inset-x-0.5 -inset-y-1 rounded-md bg-ink/[0.14] shadow-[0_0_14px_-3px_rgba(92,225,255,0.7)] transition-[opacity,scale] duration-150 motion-reduce:transition-none",
                    swiping && part === (all.length - 1 - i) / 2 ? "opacity-100" : "scale-75 opacity-0",
                  )}
                />
                {text}
              </span>
            ),
          )}
        </span>
        <input
          ref={input}
          enterKeyHint="done"
          autoComplete="off"
          disabled={disabled}
          value={draft ?? written}
          onChange={(event) => {
            setRoll(null)
            setDraft(event.target.value)
          }}
          {...on}
          onPointerDown={(event) => {
            taps.down(event)
            on.onPointerDown(event)
          }}
          onClick={(event) => taps.click(event, wasSwipe())}
          onBlur={finish}
          onKeyDown={onKeyDown}
          className={cn(
            INNER,
            "w-full touch-pan-x",
            swiping && "cursor-ns-resize selection:bg-transparent",
            roll && "[-webkit-text-fill-color:transparent]",
          )}
        />
        {roll && <NumberRoll roll={roll} left={roll.left} width={roll.width} done={() => setRoll(null)} />}
        <TimePad ms={ms} max={max} hours={hours} unit={unit} field={input} box={box} open={pad} setOpen={setPad} disabled={disabled} onChange={onChange} />
      </span>
    </label>
  )
}
