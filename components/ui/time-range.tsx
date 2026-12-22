"use client"

import * as React from "react"
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from "framer-motion"
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { SOFT_SPRING, SPRING } from "@/components/shared/slide-highlight"
import { Button } from "@/components/ui/button"
import { BOX, FIELD, INNER } from "@/components/ui/field"
import { NumberRoll, type Roll } from "@/components/ui/number-roll"
import { digitWorth, readSpan, writeSpan } from "@/lib/time-span"
import { cn } from "@/lib/utils"

export interface Span {
  /** Whole milliseconds */
  start: number
  end: number
}

type Held = "start" | "end" | "both" | "view"

// Closest look: ms for each px
const CLOSEST = 0.25
// One press of a zoom button, and holding a handle still, look this much closer
const ZOOM = 3
const HOLD_ZOOM = 8
// Holding still this long (ms) looks closer; moving further than this (px) is not still
const HOLD = 450
const STILL = 3
// While dragging this near a side (px), the view moves along, at most this fast (px a frame)
const EDGE = 22
const PAN = 9
// A handle can be taken from this far away (px)
const REACH = 14

// Distances between marks, in ms
const STEPS = [
  1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000,
  1_800_000, 3_600_000, 7_200_000, 14_400_000,
]
const LABEL_ROOM = 74
const MARK_ROOM = 7

const clamp = (n: number, least: number, most: number) => Math.min(Math.max(n, least), Math.max(most, least))

/**
 * Picks a part of something `max` ms long, exact to the millisecond. Drag the
 * start, the end or all of it; hold a handle still and the ruler zooms in
 * under it, and back out on letting go. Pinch, Ctrl + scroll or the buttons
 * zoom too, a sideways scroll moves the view. The times can also be typed,
 * and the arrow keys change the digit at the caret.
 */
export function TimeRange({
  value,
  max,
  shortest = 1,
  onChange,
  disabled,
  className,
  "aria-label": ariaLabel,
}: {
  value: Span
  max: number
  /** The least there has to be between start and end */
  shortest?: number
  onChange: (value: Span) => void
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
  const hours = max >= 3_600_000

  // The view: `at` ms is shown at `anchor` px, with e^zoom ms for each px
  const [width, setWidth] = React.useState(0)
  const zoom = useMotionValue(0)
  const at = useMotionValue(0)
  const anchor = React.useRef(0)
  const [view, setView] = React.useState({ from: 0, per: 1 })
  const widest = width ? Math.max(max / width, CLOSEST) : 1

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
    length: number
    /** Zoom to go back to, once holding still has changed it */
    before: number | null
  } | null>(null)
  const pinch = React.useRef(new Map<number, number>())
  const holding = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const look = () => {
    const per = clamp(Math.exp(zoom.get()), Math.min(CLOSEST, widest), widest)
    return { per, from: clamp(at.get() - anchor.current * per, 0, max - width * per) }
  }
  const see = () => {
    setView(look())
    follow()
  }
  useMotionValueEvent(zoom, "change", see)
  useMotionValueEvent(at, "change", see)
  useMotionValueEvent(startAt, "change", (ms) => setShown((was) => ({ ...was, start: ms })))
  useMotionValueEvent(endAt, "change", (ms) => setShown((was) => ({ ...was, end: ms })))

  // A new width keeps the whole in view if it was, or else the same place
  const resize = React.useEffectEvent((next: number) => {
    const whole = !width || view.per >= widest * 0.999
    setWidth(next)
    const per = clamp(whole ? max / next : view.per, CLOSEST, max / next)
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

  React.useEffect(() => {
    const own = held && held !== "view"
    for (const [motion, ms] of [[startAt, start], [endAt, end]] as const) {
      if (motion.get() === ms) continue
      if (own || reduce) motion.jump(ms)
      else animate(motion, ms, SPRING)
    }
  }, [start, end, held, startAt, endAt, reduce])

  /** Zooms to `per` ms a px; what is at `x` px stays there, or `ms` goes there */
  function zoomTo(per: number, x: number, ms?: number, jump = false) {
    const now = look()
    anchor.current = x
    at.jump(now.from + x * now.per)
    const to = Math.log(clamp(per, Math.min(CLOSEST, widest), widest))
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
    const s = clamp(Math.round(next.start), 0, max - shortest)
    const e = clamp(Math.round(next.end), s + shortest, max)
    if (s !== start || e !== end) onChange({ start: s, end: e })
  }
  const setStart = (ms: number) => change({ start: clamp(ms, 0, end - shortest), end })
  const setEnd = (ms: number) => change({ start, end: clamp(ms, start + shortest, max) })

  /** Puts what is held under the pointer, also when the view moved and the pointer did not */
  function follow() {
    const now = drag.current
    if (!now || now.what === "view" || !now.moved) return
    const { from, per } = look()
    const ms = from + (now.x - now.off) * per
    if (now.what === "start") setStart(ms)
    else if (now.what === "end") setEnd(ms)
    else {
      const s = clamp(Math.round(ms), 0, max - now.length)
      change({ start: s, end: s + now.length })
    }
  }

  // Held still, it looks closer and closer
  const closer = React.useEffectEvent(() => {
    const now = drag.current
    const { per } = look()
    if (!now || (now.what !== "start" && now.what !== "end") || per <= CLOSEST * 1.01) return
    now.before ??= per
    const ms = now.what === "start" ? start : end
    // Where the pointer is, so nothing under it moves
    zoomTo(per / HOLD_ZOOM, now.x - now.off, ms)
    holding.current = setTimeout(() => closer(), HOLD * 2)
  })
  const waitStill = React.useEffectEvent(() => {
    clearTimeout(holding.current)
    holding.current = setTimeout(() => closer(), HOLD)
  })

  // Near a side, the view goes along
  const along = React.useEffectEvent(() => {
    const now = drag.current
    if (!now?.moved || now.what === "view") return
    const into = now.x < EDGE ? now.x - EDGE : now.x > width - EDGE ? now.x - width + EDGE : 0
    const { from, per } = look()
    if (!into || (into < 0 ? from <= 0 : from >= max - width * per - 0.01)) return
    clearTimeout(holding.current)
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
    const what: Held =
      nearStart && (!nearEnd || x < (s + e) / 2) ? "start" : nearEnd ? "end" : x > s && x < e && (s >= 0 || e <= width) ? "both" : "view"
    drag.current = {
      id: event.pointerId,
      what,
      off: what === "end" ? x - e : what === "view" ? 0 : x - s,
      x,
      still: x,
      moved: false,
      length: end - start,
      before: null,
    }
    setHeld(what)
    if (what === "start" || what === "end") {
      const handle = what === "start" ? startRef : endRef
      handle.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
      waitStill()
    }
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
    if (!now.moved && Math.abs(x - now.still) < STILL) return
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
    if (now.what === "view" && !now.moved) {
      // A click beside it brings the nearer end there
      const ms = from + now.x * per
      if (Math.abs(ms - start) < Math.abs(ms - end)) setStart(ms)
      else setEnd(ms)
    }
    if (now.before !== null) zoomTo(now.before, now.x - now.off)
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
    el?.addEventListener("wheel", wheel, { passive: false })
    return () => el?.removeEventListener("wheel", wheel)
  }, [])

  function onKey(event: React.KeyboardEvent, which: "start" | "end") {
    const ms = which === "start" ? start : end
    const step = event.shiftKey ? 100 : 1
    const to: Record<string, number> = {
      ArrowLeft: ms - step,
      ArrowDown: ms - step,
      ArrowRight: ms + step,
      ArrowUp: ms + step,
      PageDown: ms - 1000,
      PageUp: ms + 1000,
      Home: which === "start" ? 0 : start + shortest,
      End: which === "start" ? end - shortest : max,
    }
    if (disabled || !(event.key in to)) return
    event.preventDefault()
    const next = to[event.key]
    if (which === "start") setStart(next)
    else setEnd(next)
    show(next)
  }

  /** Brings a moment into view if it is not */
  function show(ms: number) {
    const { from, per } = look()
    if (ms < from || ms > from + width * per) zoomTo(per, width / 2, clamp(ms, (width / 2) * per, max - (width / 2) * per))
  }

  const step = STEPS.find((s) => s / view.per >= LABEL_ROOM) ?? STEPS[STEPS.length - 1]
  const small = STEPS.find((s) => s / view.per >= MARK_ROOM && step % s === 0) ?? step
  const parts = step >= 1000 ? 0 : step >= 100 ? 1 : step >= 10 ? 2 : 3
  const first = Math.ceil(view.from / small)
  const marks = width ? Math.max(Math.floor(Math.min(view.from + width * view.per, max) / small) - first + 1, 0) : 0
  const xOf = (ms: number) => (ms - view.from) / view.per
  const left = xOf(shown.start)
  const right = xOf(shown.end)
  const whole = view.per >= widest * 0.999
  const zoomed = !whole && width > 0

  const handle = (which: "start" | "end") => {
    const x = which === "start" ? left : right
    const seen = x >= -1 && x <= width + 1
    const ms = which === "start" ? start : end
    return (
      <div
        ref={which === "start" ? startRef : endRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={t(which === "start" ? "dateTime.start" : "dateTime.end")}
        aria-valuemin={which === "start" ? 0 : start + shortest}
        aria-valuemax={which === "start" ? end - shortest : max}
        aria-valuenow={ms}
        aria-valuetext={writeSpan(ms, 3, hours)}
        aria-disabled={disabled || undefined}
        onKeyDown={(event) => onKey(event, which)}
        data-no-pull
        className={cn(
          "group absolute inset-y-0 z-10 grid w-7 cursor-ew-resize touch-none place-items-center outline-hidden transition-opacity duration-150",
          !seen && "pointer-events-none opacity-0",
          held === which && "z-20",
        )}
        // Beside the time it marks, so the two never lie on each other
        style={{ left: 0, transform: `translateX(${x - (which === "start" ? 21 : 7)}px)` }}
      >
        <span
          className={cn(
            "grid h-full w-3.5 place-items-center border border-black/15 bg-white shadow-[0_0_14px_-2px_rgba(92,225,255,0.7)] transition-[scale,box-shadow] duration-200 group-focus-visible:shadow-[0_0_0_2px_var(--color-sky-300),0_0_18px_rgba(92,225,255,0.8)]",
            which === "start" ? "origin-right rounded-l-lg" : "origin-left rounded-r-lg",
            held === which && "scale-x-125",
          )}
        >
          <span className="h-5 w-0.5 rounded-full bg-black/35" />
        </span>
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute bottom-full mb-1.5 whitespace-nowrap rounded-md border border-ink/10 bg-zinc-950/95 px-1.5 py-0.5 text-xs tabular-nums shadow-lg transition-[opacity,translate] duration-150 motion-reduce:transition-none",
            held === which ? "opacity-100" : "translate-y-1 opacity-0",
          )}
          style={{ marginLeft: clamp(x, 34, width - 34) - x }}
        >
          {writeSpan(ms, 3, hours)}
        </span>
      </div>
    )
  }

  return (
    <div role="group" aria-label={ariaLabel} className={cn("grid gap-3", disabled && "opacity-50", className)}>
      <div className="grid grid-cols-3 gap-2">
        <TimeField label={t("dateTime.start")} ms={start} max={end - shortest} hours={hours} disabled={disabled} onChange={(ms) => { setStart(ms); show(ms) }} />
        <TimeField label={t("timeRange.length")} ms={end - start} max={max - start} hours={hours} disabled={disabled} onChange={(ms) => { setEnd(start + ms); show(start + ms) }} />
        <TimeField label={t("dateTime.end")} ms={end} max={max} hours={hours} disabled={disabled} onChange={(ms) => { setEnd(ms); show(ms) }} />
      </div>

      {/* Room at the sides for the handles at the very start and end */}
      <div className="px-3.5">
        <div
          ref={track}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onLostPointerCapture={(event) => event.target === event.currentTarget && up(event)}
          data-no-pull
          className={cn(
            "relative h-16 select-none",
            zoomed ? "touch-none" : "touch-pan-y",
            held === "both" || held === "view" ? "cursor-grabbing" : "cursor-grab",
            disabled && "pointer-events-none",
          )}
        >
          <div aria-hidden className="absolute inset-y-0 -inset-x-3.5 overflow-hidden rounded-lg border border-ink/10 bg-field">
            <div className="absolute inset-y-0 inset-x-[13px]">
              <div
                className="absolute inset-0 opacity-60"
                style={{ clipPath: `inset(0 ${clamp(width - right, -14, width + 14)}px 0 ${clamp(left, -14, width + 14)}px)` }}
              >
                <div className="absolute inset-y-0 -inset-x-3.5">
                  <MeshCanvas className="absolute inset-0" />
                </div>
              </div>
              {Array.from({ length: marks }, (_, i) => {
                const n = first + i
                const major = (n * small) % step === 0
                const inside = n * small >= shown.start && n * small <= shown.end
                return (
                  <span
                    key={n * small}
                    className={cn("absolute bottom-0 w-px", major ? "h-4" : "h-2", inside ? "bg-ink/60" : "bg-ink/25")}
                    style={{ left: 0, transform: `translateX(${xOf(n * small)}px)` }}
                  >
                    {major && (
                      <span
                        className={cn("absolute bottom-6 left-0 -translate-x-1/2 whitespace-nowrap text-[11px] tabular-nums", inside ? "text-ink" : "text-zinc-400")}
                        // The first and last stay inside
                        style={{ marginLeft: clamp(xOf(n * small), 18, width - 18) - xOf(n * small) }}
                      >
                        {writeSpan(n * small, parts, hours)}
                      </span>
                    )}
                  </span>
                )
              })}
            </div>
          </div>
          {handle("start")}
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
          disabled={disabled || view.per <= CLOSEST * 1.01}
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

/** A time to type in. Up and down change the digit at the caret */
function TimeField({ label, ms, max, hours, disabled, onChange }: { label: string; ms: number; max: number; hours: boolean; disabled?: boolean; onChange: (ms: number) => void }) {
  const input = React.useRef<HTMLInputElement>(null)
  const [draft, setDraft] = React.useState<string | null>(null)
  const [roll, setRoll] = React.useState<Roll & { left: number; width: number } | null>(null)
  const written = writeSpan(ms, 3, hours)
  // The digit to stay on, counted from the end as the front can grow
  const digit = React.useRef<number | null>(null)

  React.useLayoutEffect(() => {
    if (digit.current === null) return
    const index = written.length - digit.current
    input.current?.setSelectionRange(index, index + 1)
    digit.current = null
  }, [written])

  function finish() {
    if (draft === null) return
    setDraft(null)
    const read = readSpan(draft)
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
    const now = draft === null ? ms : (readSpan(draft) ?? ms)
    const text = writeSpan(now, 3, hours)
    const caret = draft === null ? (el.selectionStart ?? text.length) : text.length
    let index = Math.min(caret, text.length - 1)
    if (!digitWorth(text, index)) index -= 1
    const to = clamp(now + way * digitWorth(text, index), 0, max)
    setDraft(null)
    if (to === ms) return
    digit.current = text.length - index
    const style = getComputedStyle(el)
    const inset = parseFloat(style.paddingLeft)
    setRoll({ from: text, to: writeSpan(to, 3, hours), way, left: el.offsetLeft + inset, width: el.offsetWidth - inset * 2 })
    onChange(to)
  }

  return (
    <label className="grid min-w-0 gap-1 text-xs text-zinc-400">
      {label}
      <span className={cn(FIELD, BOX, "px-2 tabular-nums sm:px-3")}>
        <input
          ref={input}
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          value={draft ?? written}
          onChange={(event) => {
            setRoll(null)
            setDraft(event.target.value)
          }}
          onBlur={finish}
          onKeyDown={onKeyDown}
          className={cn(INNER, "w-full", roll && "text-transparent")}
        />
        {roll && <NumberRoll roll={roll} left={roll.left} width={roll.width} done={() => setRoll(null)} />}
      </span>
    </label>
  )
}
