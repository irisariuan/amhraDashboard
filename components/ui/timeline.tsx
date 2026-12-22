"use client"

import * as React from "react"
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from "framer-motion"
import { Maximize2, Trash2, ZoomIn, ZoomOut } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { RulerLabel, RulerLine, rulerSteps, RulerView } from "@/components/shared/ruler"
import { SOFT_SPRING, SPRING } from "@/components/shared/slide-highlight"
import { Button } from "@/components/ui/button"
import { AWAY } from "@/hooks/use-slider-zoom"
import { useContextActions } from "@/hooks/use-context-actions"
import { freePlace, roomAround, snapTo, type Clip } from "@/lib/clips"
import { UNIT_MS, writeSpan, writeTime, type TimeUnit } from "@/lib/time-span"
import { cn } from "@/lib/utils"

export interface TimelineClip extends Clip {
  label: string
  /** Shown but not to be moved, such as the song that plays */
  fixed?: boolean
}
export interface TimelineRow {
  id: string
  label: React.ReactNode
}

/** Height of the ruler and of a row (px) */
const RULER = 36
const ROW = 52
/** Closest look: how much of a unit there is for each px */
const CLOSEST = 0.05
/** One press of a zoom button looks this much closer */
const ZOOM = 2
/** Holding a time still this long (ms) looks this much closer, or further away while held off the timeline */
const HOLD = 450
const HOLD_ZOOM = 6
/** Nearer than this (px), an edge pulls */
const SNAP = 9
/** Moved further than this (px), a press is a drag */
const STILL = 4
/** While dragging this near a side (px), the view moves along, at most this fast (px a frame) */
const EDGE = 28
const PAN = 10
/** How wide (px) the ends of a clip that change its length are */
const GRIP = 10
/** Fast enough to feel held, slow enough to be seen jumping to an edge */
const CARRY = { type: "spring", stiffness: 1400, damping: 75, mass: 0.8 } as const

const clamp = (n: number, least: number, most: number) => Math.min(Math.max(n, least), Math.max(most, least))
/** How much of the colours a clip shows, zoomed in or out */
const SHARE = [0.6, 0.3] as const
/** Colours of its own for each clip, the same every time: 0 to 1 */
const seedOf = (id: string) => ([...id].reduce((sum, sign) => (sum * 31 + sign.charCodeAt(0)) % 9973, 7) * 0.618034) % 1

type Part = "move" | "start" | "end"
/** What is carried, and where it would come down */
interface Carried {
  id: string
  part: Part
  /** Follows the pointer */
  row: string
  start: number
  end: number
  /** Where it goes on letting go; null: back to where it was */
  land: { row: string; start: number; end: number } | null
  /** The edge it met */
  edge: number | null
}

/**
 * Rows of things in time, `length` ms long. Drag a clip along its row or onto
 * another one, or drag its ends; it snaps to the others and to the playhead,
 * and goes to the nearest free place on letting go. Drag the space between
 * them or scroll sideways to look elsewhere; pinch, Ctrl + scroll or the
 * buttons zoom. Holding the playhead or the end of a clip still zooms in under
 * it, holding it above or below the timeline zooms out, and letting go goes
 * back. On a clip that has the focus, the arrow keys move it, and with
 * Shift change its end. Without `onChange`, it is only to look at.
 */
export function Timeline({
  rows,
  clips,
  length,
  unit = "second",
  shortest = UNIT_MS[unit],
  now,
  onSeek,
  onChange,
  onRemove,
  className,
  "aria-label": ariaLabel,
}: {
  rows: readonly TimelineRow[]
  clips: readonly TimelineClip[]
  length: number
  /** The smallest step. Values are still in ms */
  unit?: TimeUnit
  /** The least a clip can be cut to */
  shortest?: number
  /** Where the playhead is, in ms */
  now?: number
  onSeek?: (ms: number) => void
  /** A clip got a new place or length */
  onChange?: (id: string, to: { row: string; start: number; end: number }) => void
  onRemove?: (id: string) => void
  className?: string
  "aria-label": string
}) {
  const t = useT()
  const reduce = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const track = React.useRef<HTMLDivElement>(null)
  const one = UNIT_MS[unit]
  const hours = length >= 3_600_000
  const write = (ms: number) => writeTime(ms, unit, hours)

  // The view: `at` ms is shown at `anchor` px, with e^zoom ms for each px
  const [width, setWidth] = React.useState(0)
  const zoom = useMotionValue(0)
  const at = useMotionValue(0)
  const anchor = React.useRef(0)
  const from = useMotionValue(0)
  const per = useMotionValue(1)
  const [view, setView] = React.useState({ from: 0, per: 1 })
  const widest = width ? length / width : 1
  const closest = Math.min(CLOSEST * one, widest)

  const [carried, setCarried] = React.useState<Carried | null>(null)
  // The same at once, for a release that comes before the next render
  const landing = React.useRef<Carried | null>(null)
  const hold = (next: Carried | null) => {
    landing.current = next
    setCarried(next)
  }
  const press = React.useRef<{
    id: number
    x: number
    y: number
    moved: boolean
    clip?: TimelineClip
    part: Part | "view" | "seek"
    /** From the time that is held to the pointer, px */
    grab: number
    /** The time that is held; null for a whole clip and the view */
    value: number | null
    /** Where it was last held still */
    still: [number, number]
    /** Zoom to go back to, once holding still has changed it */
    before: number | null
    /** Held above or below the timeline */
    away: boolean
  } | null>(null)
  const waiting = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [seeking, setSeeking] = React.useState(false)
  const fingers = React.useRef(new Map<number, number>())
  const [holding, setHolding] = React.useState(false)

  const look = () => {
    const scale = clamp(Math.exp(zoom.get()), closest, widest)
    return { per: scale, from: clamp(at.get() - anchor.current * scale, 0, length - width * scale) }
  }
  const see = () => {
    const seen = look()
    from.set(seen.from)
    per.set(seen.per)
    setView(seen)
    // The time that is held stays the same while it zooms, wherever that takes it
    const held = press.current
    if (held && held.value !== null && zoom.isAnimating()) held.grab = held.x - track.current!.getBoundingClientRect().left - (held.value - seen.from) / seen.per
  }
  useMotionValueEvent(zoom, "change", see)
  useMotionValueEvent(at, "change", see)

  // A new width or length keeps the whole in view if it was, or else the same place
  const wasLong = React.useRef(0)
  const resize = React.useEffectEvent((next: number) => {
    const whole = !width || !wasLong.current || view.per >= (wasLong.current / width) * 0.999
    wasLong.current = length
    const scale = whole ? length / next : Math.min(view.per, length / next)
    const start = clamp(whole ? 0 : view.from, 0, length - next * scale)
    setWidth(next)
    zoom.jump(Math.log(scale))
    anchor.current = 0
    at.jump(start)
    from.set(start)
    per.set(scale)
    setView({ per: scale, from: start })
  })
  React.useLayoutEffect(() => {
    const el = track.current!
    const sizes = new ResizeObserver(([entry]) => resize(entry.contentRect.width))
    sizes.observe(el)
    return () => sizes.disconnect()
  }, [length])

  /** Zooms to `scale` ms a px; what is at `x` px stays there, or `ms` goes there */
  function zoomTo(scale: number, x: number, ms?: number, jump = false) {
    const seen = look()
    anchor.current = x
    at.jump(ms ?? seen.from + x * seen.per)
    zoom.jump(Math.log(seen.per))
    const to = Math.log(clamp(scale, closest, widest))
    if (jump || reduce) zoom.jump(to)
    else animate(zoom, to, SOFT_SPRING)
    see()
  }
  function panBy(px: number) {
    const seen = look()
    zoom.jump(Math.log(seen.per))
    anchor.current = 0
    at.jump(clamp(seen.from + px * seen.per, 0, length - width * seen.per))
    see()
  }

  /** Moves the view so that `ms` is in it */
  function bring(ms: number) {
    const seen = look()
    const to = seen.from + width * seen.per
    if (ms < seen.from) panBy((ms - seen.from) / seen.per - EDGE)
    else if (ms > to) panBy((ms - to) / seen.per + EDGE)
  }

  const place = (event: { clientX: number }) => event.clientX - track.current!.getBoundingClientRect().left
  const whole = (ms: number) => Math.round(ms / one) * one

  /** Where what is held is now, for a pointer at these px */
  function carry(clientX: number, clientY: number) {
    const held = press.current
    if (!held?.clip || held.part === "view" || held.part === "seek") return
    const clip = held.clip
    const box = track.current!.getBoundingClientRect()
    const seen = look()
    const ms = seen.from + (clientX - box.left - held.grab) * seen.per
    const others = clips.filter((other) => other.id !== clip.id)
    const edges = [0, ...(now === undefined ? [] : [now]), ...others.flatMap((other) => [other.start, other.end])]
    if (held.part === "move") {
      const size = clip.end - clip.start
      const row = rows[clamp(Math.floor((clientY - box.top - RULER) / ROW), 0, rows.length - 1)].id
      const met = snapTo(ms, size, edges, SNAP * seen.per)
      const start = clamp(met.edge === null ? whole(met.start) : met.start, 0, length - size)
      const free = freePlace(others, row, start, size, length)
      hold({ id: clip.id, part: "move", row, start, end: start + size, edge: free === start ? met.edge : null, land: free === null ? null : { row, start: free, end: free + size } })
      return
    }
    const room = roomAround(clips, clip, length)
    const met = snapTo(ms, 0, edges, SNAP * seen.per)
    const time = met.edge === null ? whole(met.start) : met.start
    const start = held.part === "start" ? clamp(time, room.from, clip.end - shortest) : clip.start
    const end = held.part === "end" ? clamp(time, clip.start + shortest, room.to) : clip.end
    held.value = held.part === "start" ? start : end
    const to = { row: clip.row, start, end }
    hold({ id: clip.id, part: held.part, ...to, land: to, edge: (held.part === "start" ? start : end) === met.edge ? met.edge : null })
  }

  // Held still, it looks closer and closer; off the timeline, further and further away
  const closer = React.useEffectEvent(() => {
    const held = press.current
    if (!held || held.value === null) return
    const seen = look()
    if (held.away ? seen.per >= widest * 0.99 : seen.per <= closest * 1.01) return
    held.before ??= seen.per
    // Away, first back to where it began
    const to = !held.away ? seen.per / HOLD_ZOOM : seen.per < held.before * 0.99 ? Math.min(seen.per * HOLD_ZOOM, held.before) : seen.per * HOLD_ZOOM
    zoomTo(to, clamp((held.value - seen.from) / seen.per, 0, width), held.value)
    waiting.current = setTimeout(() => closer(), HOLD * 2)
  })
  const waitStill = React.useEffectEvent(() => {
    clearTimeout(waiting.current)
    if (press.current?.value != null) waiting.current = setTimeout(() => closer(), HOLD)
  })
  React.useEffect(() => () => clearTimeout(waiting.current), [])

  // Near a side, the view goes along
  const along = React.useEffectEvent(() => {
    const held = press.current
    if (!held?.moved || held.part === "view" || held.away || zoom.isAnimating()) return
    const box = track.current!.getBoundingClientRect()
    const x = held.x - box.left
    const into = x < EDGE ? x - EDGE : x > width - EDGE ? x - width + EDGE : 0
    const seen = look()
    if (!into || (into < 0 ? seen.from <= 0 : seen.from >= length - width * seen.per - 0.01)) return
    clearTimeout(waiting.current)
    panBy(clamp(into / EDGE, -1, 1) * PAN)
    if (held.part === "seek") seek(x)
    else carry(held.x, held.y)
  })
  React.useEffect(() => {
    if (!holding) return
    let frame = requestAnimationFrame(function run() {
      along()
      frame = requestAnimationFrame(run)
    })
    return () => cancelAnimationFrame(frame)
  }, [holding])

  function seek(x: number) {
    const seen = look()
    const held = press.current
    const ms = clamp(whole(seen.from + clamp(x - (held?.grab ?? 0), 0, width) * seen.per), 0, length)
    if (held) held.value = ms
    if (ms !== now) onSeek?.(ms)
  }

  function down(event: React.PointerEvent) {
    if (event.button !== 0) return
    const x = place(event)
    fingers.current.set(event.pointerId, x)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (fingers.current.size > 1) {
      // A second finger: from now on it is a pinch
      drop()
      return
    }
    const target = event.target as Element
    const el = target.closest<HTMLElement>("[data-clip]")
    const clip = onChange && el ? clips.find((one) => one.id === el.dataset.clip && !one.fixed) : undefined
    const part = clip ? ((target.closest<HTMLElement>("[data-part]")?.dataset.part as Part | undefined) ?? "move") : target.closest("[data-ruler]") && onSeek ? "seek" : "view"
    const seen = look()
    // The playhead itself is taken where it is; beside it, it comes to the pointer
    const held = clip ? (part === "end" ? clip.end : clip.start) : part === "seek" && target.closest("[role=slider]") ? now! : null
    press.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      clip,
      part,
      grab: held === null ? 0 : x - (held - seen.from) / seen.per,
      value: part === "move" ? null : held,
      still: [event.clientX, event.clientY],
      before: null,
      away: false,
    }
    setHolding(true)
    if (part === "seek") {
      press.current.moved = true
      setSeeking(true)
      seek(x)
    }
    waitStill()
  }
  function move(event: React.PointerEvent) {
    const known = fingers.current
    if (!known.has(event.pointerId)) return
    const x = place(event)
    if (known.size > 1) {
      const [a, b] = [...known.values()]
      known.set(event.pointerId, x)
      const [c, d] = [...known.values()]
      const seen = look()
      zoomTo((seen.per * Math.max(Math.abs(a - b), 12)) / Math.max(Math.abs(c - d), 12), (c + d) / 2, seen.from + ((a + b) / 2) * seen.per, true)
      return
    }
    known.set(event.pointerId, x)
    const held = press.current
    if (!held) return
    if (!held.moved && Math.hypot(event.clientX - held.x, event.clientY - held.y) < STILL) return
    if (held.part === "view") panBy(held.x - event.clientX)
    held.moved = true
    held.x = event.clientX
    held.y = event.clientY
    const box = track.current!.getBoundingClientRect()
    const away = event.clientY < box.top - AWAY || event.clientY > box.bottom + AWAY
    if (away !== held.away || Math.hypot(held.x - held.still[0], held.y - held.still[1]) > STILL) {
      held.away = away
      held.still = [held.x, held.y]
      waitStill()
    }
    if (held.part === "seek") seek(x)
    else carry(event.clientX, event.clientY)
  }
  function up(event: React.PointerEvent) {
    if (!fingers.current.delete(event.pointerId) || press.current?.id !== event.pointerId) return
    const held = press.current
    const last = landing.current
    drop()
    // Not closer again, if it was held off the timeline for longer
    const seen = look()
    if (held.before !== null && held.value !== null && seen.per < held.before * 0.999) zoomTo(held.before, clamp((held.value - seen.from) / seen.per, 0, width), held.value)
    if (event.type === "pointerup" && last?.land) put(last.id, last.land)
  }
  function put(id: string, to: { row: string; start: number; end: number }) {
    const clip = clips.find((one) => one.id === id)
    if (clip && (clip.row !== to.row || clip.start !== to.start || clip.end !== to.end)) onChange?.(id, to)
  }

  function drop() {
    clearTimeout(waiting.current)
    press.current = null
    hold(null)
    setHolding(false)
    setSeeking(false)
  }
  const cancel = React.useEffectEvent(drop)
  const carrying = carried !== null
  React.useEffect(() => {
    if (!carrying) return
    // Lets go of it where it was, without also closing a dialog around it
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      event.stopPropagation()
      cancel()
    }
    window.addEventListener("keydown", key, true)
    return () => window.removeEventListener("keydown", key, true)
  }, [carrying])

  const wheel = React.useEffectEvent((event: WheelEvent) => {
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
    const el = track.current!
    const listen = (event: WheelEvent) => wheel(event)
    el.addEventListener("wheel", listen, { passive: false })
    return () => el.removeEventListener("wheel", listen)
  }, [])

  function key(event: React.KeyboardEvent, clip: TimelineClip) {
    if (!onChange || clip.fixed || event.metaKey || event.ctrlKey || event.altKey) return
    if (onRemove && (event.key === "Delete" || event.key === "Backspace")) {
      event.preventDefault()
      return onRemove(clip.id)
    }
    // What a mark on the ruler is worth, so a press can be seen
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    const down = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!by && !down) return
    event.preventDefault()
    const size = clip.end - clip.start
    const step = rulerSteps(view.per, one).small
    const room = roomAround(clips, clip, length)
    if (by && event.shiftKey) return put(clip.id, { ...clip, end: clamp(clip.end + by * step, clip.start + shortest, room.to) })
    if (by) {
      const start = clamp(clip.start + by * step, room.from, room.to - size)
      put(clip.id, { row: clip.row, start, end: start + size })
      return bring(by < 0 ? start : start + size)
    }
    // The next row that way with room for it
    const others = clips.filter((other) => other.id !== clip.id)
    for (let i = rows.findIndex((row) => row.id === clip.row) + down!; rows[i]; i += down!) {
      const start = freePlace(others, rows[i].id, clip.start, size, length)
      if (start !== null) return put(clip.id, { row: rows[i].id, start, end: start + size })
    }
  }

  useContextActions(root, (target) => {
    const clip = clips.find((one) => one.id === target.closest<HTMLElement>("[data-clip]")?.dataset.clip)
    if (!clip || !onRemove || clip.fixed) return []
    return [{ label: t("common.remove"), hint: clip.label, icon: <Trash2 />, run: () => onRemove(clip.id) }]
  })

  const { step, small } = rulerSteps(view.per, one)
  const parts = step >= 1000 ? 0 : step >= 100 ? 1 : step >= 10 ? 2 : 3
  const first = Math.ceil(view.from / small)
  const marks = width ? Math.max(Math.floor(Math.min(view.from + width * view.per, length) / small) - first + 1, 0) : 0
  const majors = Array.from({ length: marks }, (_, i) => (first + i) * small).filter((ms) => ms % step === 0)
  const all = view.per >= widest * 0.999
  const xOf = (ms: number) => (ms - view.from) / view.per
  const land = carried?.part === "move" ? carried.land : null
  const height = RULER + rows.length * ROW

  return (
    <div ref={root} role="group" aria-label={ariaLabel} className={cn("grid gap-2", className)}>
      <div className="flex overflow-hidden rounded-xl border border-ink/10 bg-field">
        <div className="w-20 shrink-0 border-r border-ink/10 sm:w-28" style={{ paddingTop: RULER }}>
          {rows.map((row) => (
            <div key={row.id} className="flex items-center border-t border-ink/5 px-2 text-xs text-zinc-300 sm:px-3 sm:text-sm" style={{ height: ROW }}>
              <span className="min-w-0 truncate">{row.label}</span>
            </div>
          ))}
        </div>
        <div
          ref={track}
          data-no-pull
          // Clips go along with the pointer instead of stretching
          data-no-rubber
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onLostPointerCapture={(event) => event.target === event.currentTarget && up(event)}
          onFocus={(event) => {
            // Reached with the keys while out of view. The browser may not scroll to it, as the ruler would stay
            if (!(event.target as Element).matches(":focus-visible")) return
            const clip = clips.find((one) => one.id === (event.target as HTMLElement).dataset.clip)
            const seen = look()
            if (!clip) return now === undefined ? undefined : bring(now)
            if (clip.end < seen.from || clip.start > seen.from + width * seen.per) bring(clip.start)
          }}
          className={cn("relative min-w-0 flex-1 touch-pan-y select-none overflow-clip", carried ? "cursor-grabbing" : !all && (holding ? "cursor-grabbing" : "cursor-grab"))}
          style={{ height }}
        >
          <div data-ruler aria-hidden className={cn("absolute inset-x-0 top-0", onSeek && "cursor-pointer touch-none")} style={{ height: RULER }} />
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {rows.map((row, i) => (
              <div
                key={row.id}
                className={cn("absolute inset-x-0 border-t border-ink/5 transition-colors duration-150", carried?.part === "move" && carried.row === row.id && "bg-ink/[0.04]")}
                style={{ top: RULER + i * ROW, height: ROW }}
              />
            ))}
            {Array.from({ length: marks }, (_, i) => (
              <span
                key={(first + i) * small}
                className="absolute left-0 h-[5px] w-px bg-ink/25"
                style={{ top: RULER - 5, transform: `translateX(${xOf((first + i) * small)}px)` }}
              />
            ))}
            <RulerView value={{ ...view, width }}>
              <AnimatePresence initial={false}>
                {majors.map((ms) => (
                  <RulerLine key={ms} ms={ms} className="bottom-0 bg-ink/10" style={{ top: RULER - 10 }} />
                ))}
              </AnimatePresence>
              <div className="absolute inset-x-0 top-0" style={{ height: RULER + 10 }}>
                <AnimatePresence initial={false}>
                  {majors.map((ms) => (
                    <RulerLabel key={ms} ms={ms} inside={now !== undefined && Math.abs(ms - now) < step / 2}>
                      {unit === "ms" ? writeSpan(ms, parts, hours) : write(ms)}
                    </RulerLabel>
                  ))}
                </AnimatePresence>
              </div>
            </RulerView>
            {/* Where it comes down */}
            {land && carried && (
              <div
                className="absolute left-0 rounded-lg border border-dashed border-ink/40 bg-ink/[0.06]"
                style={{ top: RULER + rows.findIndex((row) => row.id === land.row) * ROW + 5, height: ROW - 10, width: Math.max((land.end - land.start) / view.per, 4), transform: `translateX(${xOf(land.start)}px)` }}
              />
            )}
          </div>
          <ul className="contents">
            {clips.map((clip) => {
              const held = carried?.id === clip.id ? carried : null
              const shown = held ?? clip
              const row = rows.findIndex((one) => one.id === shown.row)
              if (row < 0) return null
              return (
                <ClipBox
                  key={clip.id}
                  clip={clip}
                  start={shown.start}
                  end={shown.end}
                  top={RULER + row * ROW + 5}
                  held={held?.part}
                  lost={held?.land === null}
                  from={from}
                  per={per}
                  movable={!!onChange && !clip.fixed}
                  spoken={`${clip.label}, ${write(clip.start)} – ${write(clip.end)}`}
                  time={held ? `${write(held.start)} – ${write(held.end)}` : undefined}
                  onKeyDown={(event) => key(event, clip)}
                />
              )
            })}
          </ul>
          {carried?.edge != null && (
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-20 w-px bg-sky-300 shadow-[0_0_10px_1px_rgb(92_225_255/0.7)]" style={{ transform: `translateX(${xOf(carried.edge)}px)` }} />
          )}
          {now !== undefined && <Playhead now={now} from={from} per={per} label={onSeek && t("timeline.playhead")} text={write(now)} held={seeking} width={width} max={length} step={Math.max(small, one)} onSeek={onSeek} />}
        </div>
      </div>
      <div className="flex justify-end gap-1">
        <Button type="button" variant="ghost" size="icon" className="size-8" disabled={all} aria-label={t("timeRange.zoomOut")} onClick={() => zoomTo(Math.exp(zoom.get()) * ZOOM, width / 2)}>
          <ZoomOut className="size-4" aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="size-8" disabled={view.per <= closest * 1.01} aria-label={t("timeRange.zoomIn")} onClick={() => zoomTo(Math.exp(zoom.get()) / ZOOM, width / 2)}>
          <ZoomIn className="size-4" aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="size-8" disabled={all} aria-label={t("timeRange.whole")} onClick={() => zoomTo(widest, width / 2)}>
          <Maximize2 className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  )
}

function ClipBox({
  clip,
  start,
  end,
  top,
  held,
  lost,
  from,
  per,
  movable,
  spoken,
  time,
  onKeyDown,
}: {
  clip: TimelineClip
  start: number
  end: number
  top: number
  held?: Part
  /** There is no room for it where it is held */
  lost: boolean
  from: MotionValue<number>
  per: MotionValue<number>
  movable: boolean
  spoken: string
  /** Shown over it while it is held */
  time?: string
  onKeyDown: (event: React.KeyboardEvent) => void
}) {
  const reduce = useReducedMotion()
  const left = useMotionValue(start)
  const right = useMotionValue(end)
  const y = useMotionValue(top)
  React.useEffect(() => {
    const spring = held ? CARRY : SPRING
    for (const [motion, to, how] of [[left, start, spring], [right, end, spring], [y, top, SPRING]] as const) {
      if (motion.get() === to) continue
      if (reduce) motion.jump(to)
      else animate(motion, to, how)
    }
  }, [start, end, top, held, left, right, y, reduce])
  const x = useTransform(() => (left.get() - from.get()) / per.get())
  const width = useTransform(() => Math.max((right.get() - left.get()) / per.get() - 1, 4))
  // What is out of view on the left does not take the name along
  const inset = useTransform(() => clamp(-x.get(), 0, Math.max(width.get() - 56, 0)))
  const grip = "absolute inset-y-0 z-10 flex touch-none cursor-ew-resize items-center justify-center opacity-0 transition-opacity duration-150 group-hover/clip:opacity-100 group-focus-visible/clip:opacity-100 pointer-coarse:opacity-100"
  return (
    <motion.li
      data-clip={clip.id}
      role={movable ? "button" : undefined}
      tabIndex={movable ? 0 : undefined}
      aria-label={spoken}
      onKeyDown={onKeyDown}
      className={cn(
        "group/clip absolute left-0 top-0 list-none rounded-lg outline-hidden focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-sky-300",
        movable && "touch-none cursor-grab",
        held && "z-20 cursor-grabbing",
      )}
      style={{ x, y, width, height: ROW - 10 }}
    >
      <motion.div
        animate={{ scale: held === "move" ? 1.04 : 1, opacity: lost ? 0.45 : 1 }}
        transition={reduce ? { duration: 0 } : SPRING}
        className={cn("relative isolate h-full overflow-hidden rounded-lg transition-shadow duration-200", held && "shadow-[0_12px_28px_-10px_var(--amhra-shade),0_0_24px_-6px_rgba(92,225,255,0.6)]")}
      >
        {clip.fixed ? <span className="absolute inset-0 -z-10 bg-zinc-600" /> : <MeshCanvas className="-z-10" seed={seedOf(clip.id)} share={SHARE} />}
        <motion.span style={{ x: inset }} className="absolute inset-y-0 left-0 flex max-w-full items-center px-3 text-xs font-medium text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.65)]">
          <span className="truncate">{clip.label}</span>
        </motion.span>
        {movable &&
          (["start", "end"] as const).map((part) => (
            <span key={part} data-part={part} data-no-hold="" className={cn(grip, part === "start" ? "left-0" : "right-0", held === part && "opacity-100")} style={{ width: GRIP }}>
              <span className="h-4 w-[3px] rounded-full bg-white shadow-[0_0_3px_rgb(0_0_0/0.6)]" />
            </span>
          ))}
      </motion.div>
      <AnimatePresence>
        {time && (
          <motion.span
            initial={{ opacity: 0, y: reduce ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : 6 }}
            transition={SPRING}
            className="pointer-events-none absolute bottom-full left-0 mb-1.5 whitespace-nowrap rounded-md border border-ink/10 bg-zinc-950/95 px-1.5 py-0.5 text-xs tabular-nums text-zinc-100 shadow-lg"
          >
            {time}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.li>
  )
}

function Playhead({
  now,
  from,
  per,
  label,
  text,
  held,
  width,
  max,
  step,
  onSeek,
}: {
  now: number
  /** Shows its time while it is held */
  held: boolean
  width: number
  from: MotionValue<number>
  per: MotionValue<number>
  label?: string
  text: string
  max: number
  step: number
  onSeek?: (ms: number) => void
}) {
  const reduce = useReducedMotion()
  const at = useMotionValue(now)
  React.useEffect(() => {
    // A jump glides there; the small steps of something that plays just follow
    if (reduce || Math.abs(now - at.get()) / per.get() < 3) at.jump(now)
    else animate(at, now, CARRY)
  }, [now, at, per, reduce])
  const x = useTransform(() => (at.get() - from.get()) / per.get())
  // Its time stays inside at the sides
  const aside = useTransform(x, (px) => clamp(px, 34, width - 34) - px)
  return (
    <motion.span
      data-ruler
      {...(onSeek
        ? {
            role: "slider",
            tabIndex: 0,
            "aria-label": label,
            "aria-valuemin": 0,
            "aria-valuemax": max,
            "aria-valuenow": now,
            "aria-valuetext": text,
            onKeyDown: (event: React.KeyboardEvent) => {
              const to: Record<string, number> = { ArrowLeft: now - step, ArrowDown: now - step, ArrowRight: now + step, ArrowUp: now + step, Home: 0, End: max }
              if (!(event.key in to)) return
              event.preventDefault()
              onSeek(clamp(to[event.key], 0, max))
            },
          }
        : { "aria-hidden": true })}
      style={{ x }}
      className="group/head pointer-events-none absolute inset-y-0 left-0 z-20 w-px bg-ink outline-hidden"
    >
      <span
        className={cn(
          "absolute left-1/2 size-3 -translate-x-1/2 rounded-full bg-ink shadow-[0_0_0_3px_var(--color-field),0_0_12px_2px_rgb(163_92_255/0.6)] group-focus-visible/head:shadow-[0_0_0_3px_var(--color-sky-300)]",
          onSeek && "pointer-events-auto cursor-ew-resize touch-none after:absolute after:-inset-3",
        )}
        style={{ top: RULER - 6 }}
      />
      <motion.span className="absolute left-0 top-1" style={{ x: aside }}>
        <span
          className={cn(
            "absolute -translate-x-1/2 whitespace-nowrap rounded-md border border-ink/10 bg-zinc-950 px-1.5 py-0.5 text-xs tabular-nums text-zinc-100 shadow-lg transition-[opacity,translate] duration-150 motion-reduce:transition-none",
            held ? "opacity-100" : "translate-y-1 opacity-0",
          )}
        >
          {text}
        </span>
      </motion.span>
    </motion.span>
  )
}
