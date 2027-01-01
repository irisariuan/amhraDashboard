"use client"

import * as React from "react"
import { RotateCcw, Grip } from "lucide-react"
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { FINE, SPRING } from "@/components/shared/slide-highlight"
import { Sparks } from "@/components/shared/sparks"
import { DepthDot } from "@/components/shared/step-dots"
import { TAP, useGaugeNumber } from "@/components/ui/gauge-number"
import { NumberDisplay } from "@/components/ui/number-display"
import { useT } from "@/components/i18n/i18n-provider"
import { useContextActions } from "@/hooks/use-context-actions"
import { useDialZoom } from "@/hooks/use-dial-zoom"
import { useSliderWheel } from "@/hooks/use-slider-wheel"
import { AWAY } from "@/hooks/use-slider-zoom"
import { DragPace } from "@/lib/drag-pace"
import { nextLap, type Laps } from "@/lib/laps"
import { DEEP_FROM, dotGrowth, markCount } from "@/lib/slider-steps"
import { cn } from "@/lib/utils"

// How many marks there are around it, the first that puts them all on whole steps
const MARKS = [24, 12, 20, 16, 10]
/** Pressed this close (px) to the middle of the thumb, it is taken hold of, not sent elsewhere */
const GRAB = 9
/** Nearer to the middle than this (a share of the size) a pointer does not turn it */
const CORE = 0.16
/** Turned by hand it is a heavy dial: it comes after the pointer, without a swing */
const HEAVY = { type: "spring", stiffness: 260, damping: 34, mass: 1 } as const
/** A pause this long (ms) between two typed digits starts a new number */
const TYPING = 1000
/** How many turns one scroll can go, half of them each way */
const SCROLL = 200

const short = (n: number) => Math.round(n * 100) / 100

/** The point so many turns clockwise from the top, `radius` away from the middle */
function point(size: number, turns: number, radius: number) {
  const angle = (turns - 0.25) * 2 * Math.PI
  return [short(size / 2 + Math.cos(angle) * radius), short(size / 2 + Math.sin(angle) * radius)] as const
}

/** The outline of the band from one place to another, in turns and either way round, with round ends */
function band(size: number, width: number, from: number, to: number) {
  const outer = size / 2
  const inner = outer - width
  if (Math.abs(to - from) >= 1) {
    const ring = (radius: number) => `M ${outer} ${outer - radius} A ${radius} ${radius} 0 1 1 ${outer} ${outer + radius} A ${radius} ${radius} 0 1 1 ${outer} ${outer - radius} Z`
    return `path(evenodd, "${ring(outer)} ${ring(inner)}")`
  }
  const start = Math.min(from, to)
  const end = Math.max(from, to, start + 0.0005)
  const large = end - start > 0.5 ? 1 : 0
  const at = (where: number, radius: number) => point(size, where, radius).join(" ")
  const cap = width / 2
  return `path(evenodd, "M ${at(start, outer)} A ${outer} ${outer} 0 ${large} 1 ${at(end, outer)} A ${cap} ${cap} 0 0 1 ${at(end, inner)} A ${inner} ${inner} 0 ${large} 0 ${at(start, inner)} A ${cap} ${cap} 0 0 1 ${at(start, outer)} Z")`
}

const angleOf = (dx: number, dy: number) => Math.atan2(dy, dx) / (2 * Math.PI)

type Hold = { id: number; way: "turn" | "lift"; x: number; y: number; from: number; turned: number; angle: number; across?: boolean; moved?: boolean }

/**
 * A gauge that turns on and on, both ways, for a value with no lowest or
 * highest, or with `min` and `max` too many turns apart for one ring.
 * `turn` is how much one time round is. Drag along the ring, or up and down
 * (or sideways) in the middle; scroll sideways, or up and down once it has the
 * focus; use the arrow keys or type the number. Dragged, it goes from mark to
 * mark, or slowly to anywhere between them. Holding the ring still zooms
 * in, so that a time round is less, for a finer choice. A tap on
 * the number opens the number pad, and another lets it be typed in place.
 */
export function Dial({
  value,
  onChange,
  turn = 100,
  step = 1,
  start = 0,
  min = -Infinity,
  max = Infinity,
  sparks,
  size = 168,
  label,
  format,
  name,
  disabled,
  className,
}: {
  value: number
  onChange: (value: number) => void
  /** How much one time round is */
  turn?: number
  step?: number
  /** The value at the top, which the menu goes back to */
  start?: number
  /** Where it stops, if it does */
  min?: number
  max?: number
  /** Sparks fly off the thumb as it moves */
  sparks?: boolean
  /** Its width and height in px */
  size?: number
  label: string
  format?: (value: number) => string
  name?: string
  disabled?: boolean
  className?: string
}) {
  const t = useT()
  const reduce = useReducedMotion()
  const width = Math.round(size * 0.085)
  const middle = size / 2 - width / 2
  const turns = (value - start) / turn
  const at = useMotionValue(turns)
  const lapsRef = React.useRef<Laps>({ real: turns, goal: turns })
  const { zoom, seen, shift, ...near } = useDialZoom({ unit: step / turn, round: 2 * Math.PI * middle, at })
  const view = useTransform(zoom, (now) => ({ from: 0, zoom: now }))
  // The way from the start, which zoomed in is soon more than the ring has room for
  const long = useTransform(() => at.get() * zoom.get())
  const clipPath = useTransform(() => band(size, width, seen.get() - long.get(), seen.get()))
  const x = useTransform(seen, (now) => point(size, now, middle)[0])
  const y = useTransform(seen, (now) => point(size, now, middle)[1])
  // On a full ring a shade ahead of the thumb still shows where it is
  const shade = useTransform(long, (now) => Math.min(Math.max(Math.abs(now) - 0.97, 0) * 12, 1))
  // It begins outside of the line's round end, which has the thumb in its middle. Turned with it, that is always at the top
  const roundEnd = `radial-gradient(circle at 50% ${width / 2}px, transparent ${width / 2 - 0.25}px, #000 ${width / 2 + 0.25}px)`
  const facing = useTransform(() => `rotate(${short((seen.get() % 1) * 360)}deg) scaleX(${long.get() < 0 ? -1 : 1})`)
  const ticks = useTransform(zoom, (now) => 1 - Math.min((now - 1) / 0.4, 1))
  const rootRef = React.useRef<HTMLDivElement>(null)
  const holdRef = React.useRef<Hold | null>(null)
  const scrollRef = React.useRef<number | null>(null)
  const sentRef = React.useRef(value)
  const typedRef = React.useRef({ text: "", time: 0 })
  const [pace] = React.useState(() => new DragPace())
  const marks = markCount(turn / step, MARKS)
  const tapRef = React.useRef(false)
  const [held, setHeld] = React.useState(false)

  const settle = React.useEffectEvent(() => {
    sentRef.current = value
    const { start: from, ...next } = nextLap(lapsRef.current, at.get(), turns)
    lapsRef.current = next
    const velocity = at.getVelocity()
    if (from !== at.get()) {
      shift(from - at.get())
      at.jump(from)
    }
    if (reduce) at.set(next.goal)
    else animate(at, next.goal, { ...(holdRef.current ? HEAVY : SPRING), ...FINE, velocity })
  })
  React.useEffect(() => settle(), [turns, reduce])

  const send = (next: number) => {
    // Without the tail floating sums leave
    const stepped = Math.min(Math.max(Number((start + Math.round((next - start) / step) * step).toFixed(8)), min), max)
    if (stepped === sentRef.current || !Number.isSafeInteger(Math.round(stepped))) return
    sentRef.current = stepped
    onChange(stepped)
  }

  /**
   * Turned to `to`, it goes to the nearest of the marks that show: those inside
   * the ring, or zoomed in the dots on it. Slowly, to any step. It rests where it is
   * until the next one is clearly nearer, unless it comes there `fresh` from elsewhere
   */
  const sendTurned = (to: number, snaps = pace.snaps, fresh?: boolean) => {
    const dots = zoom.get() >= DEEP_FROM ? (dotGrowth((step / turn) * zoom.get() * 2 * Math.PI * middle) === 1 ? 1 : 10) : 0
    const gap = snaps ? (dots ? dots * step : turn / marks) : step
    if (!fresh && to > min && to < max && Math.abs(to - sentRef.current) <= gap * 0.6) return
    // An end counts as a mark too
    const near = start + Math.round((to - start) / gap) * gap
    send([min, max].find((end) => Math.abs(end - to) < Math.abs(near - to)) ?? near)
  }

  const write = (n: number) => format?.(n) ?? String(n)
  // Long numbers are written smaller, so that they stay inside the ring
  const fontSize = size * Math.min(0.19, 1.05 / write(value).length)
  const edit = useGaugeNumber({ root: rootRef, value, ...(min > -Infinity && { min }), ...(max < Infinity && { max }), step, label, fontSize, disabled, onPick: send })

  const move = (hold: Hold, clientX: number, clientY: number) => {
    if (hold.way === "lift" && !hold.moved) {
      // So little is still a tap on the number
      if (Math.hypot(clientX - hold.x, clientY - hold.y) < TAP) return
      hold.moved = true
      edit.leave()
      hold.x = clientX
      hold.y = clientY
      hold.from = sentRef.current
    }
    if (hold.way === "lift") return sendTurned(hold.from + ((hold.y - clientY + clientX - hold.x) / (size * 1.6)) * turn)
    const box = rootRef.current!.getBoundingClientRect()
    const dx = clientX - box.left - box.width / 2
    const dy = clientY - box.top - box.height / 2
    // Around the very middle a small move is a big turn. It waits there, and goes on from where the pointer comes out
    if (Math.hypot(dx, dy) < size * CORE) {
      hold.across = true
      return
    }
    const angle = angleOf(dx, dy)
    if (near.anew()) {
      hold.from = sentRef.current
      hold.turned = 0
    }
    // On from where it was, by the shorter way round
    if (!hold.across) hold.turned += ((angle - hold.angle + 2.5) % 1) - 0.5
    hold.across = false
    hold.angle = angle
    near.move(clientX, clientY, Math.hypot(dx, dy) > size / 2 + AWAY)
    sendTurned(hold.from + (hold.turned * turn) / zoom.get())
  }

  const press = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0 || holdRef.current) return
    const box = event.currentTarget.getBoundingClientRect()
    const dx = event.clientX - box.left - box.width / 2
    const dy = event.clientY - box.top - box.height / 2
    const onRing = Math.hypot(dx, dy) > size / 2 - width * 2.2
    const hold: Hold = { id: event.pointerId, way: onRing ? "turn" : "lift", x: event.clientX, y: event.clientY, from: sentRef.current, turned: 0, angle: angleOf(dx, dy) }
    event.currentTarget.setPointerCapture(event.pointerId)
    holdRef.current = hold
    pace.press(event.clientX, event.clientY, event.timeStamp)
    tapRef.current = false
    setHeld(true)
    if (!onRing) return
    edit.leave()
    // A press goes straight there, by the shorter way round
    const now = (sentRef.current - start) / turn
    const by = (hold.angle + 0.25 - now) % 1
    hold.turned = by > 0.5 ? by - 1 : by < -0.5 ? by + 1 : by
    // Well past an end that way, it is the other way round that is meant
    const to = hold.from + hold.turned * turn
    if (to < min - turn / 10) hold.turned += 1
    else if (to > max + turn / 10) hold.turned -= 1
    const [thumbX, thumbY] = point(size, now, middle)
    sendTurned(hold.from + hold.turned * turn, true, Math.hypot(event.clientX - box.left - thumbX, event.clientY - box.top - thumbY) > GRAB)
    near.press(event.clientX, event.clientY)
  }
  const letGo = (event: React.PointerEvent) => {
    // Not another finger
    const hold = holdRef.current
    if (event.pointerId !== hold?.id) return
    tapRef.current = event.type === "pointerup" && hold.way === "lift" && !hold.moved
    holdRef.current = null
    near.release()
    setHeld(false)
  }

  const key = (event: React.KeyboardEvent) => {
    if (disabled || event.metaKey || event.ctrlKey || event.altKey) return
    const now = sentRef.current
    const places: Record<string, number> = {
      ArrowUp: now + step,
      ArrowRight: now + step,
      ArrowDown: now - step,
      ArrowLeft: now - step,
      PageUp: now + turn,
      PageDown: now - turn,
      Home: start,
    }
    if (event.key in places) {
      event.preventDefault()
      typedRef.current.text = ""
      return send(places[event.key])
    }
    if (event.key === "Enter") {
      event.preventDefault()
      return edit.open()
    }
    if (!/^[\d.,-]$/.test(event.key)) return
    event.preventDefault()
    const typed = typedRef.current
    typed.text = (event.timeStamp - typed.time < TYPING ? typed.text : "") + event.key.replace(",", ".")
    typed.time = event.timeStamp
    const number = Number(typed.text)
    if (!Number.isNaN(number)) send(number)
  }

  const endScroll = () => {
    scrollRef.current = null
  }
  useSliderWheel({
    root: rootRef,
    length: () => 2 * Math.PI * middle * SCROLL,
    step: step / (turn * SCROLL),
    share: 0.5,
    disabled,
    onTurn: (to, _, snaps) => {
      scrollRef.current ??= sentRef.current
      sendTurned(scrollRef.current + (to - 0.5) * SCROLL * turn, snaps)
    },
    onEnd: endScroll,
    onCancel: () => {
      if (scrollRef.current !== null) send(scrollRef.current)
      endScroll()
    },
  })

  useContextActions(rootRef, () =>
    disabled ? [] : [{ label: t("numpad.openDigits"), icon: <Grip />, run: edit.open }, { label: t("menu.toStart"), hint: write(start), icon: <RotateCcw />, disabled: value === start, run: () => send(start) }],
  )

  return (
    <div className={cn("relative shrink-0 rounded-full", className)} style={{ width: size, height: size }}>
      <div
        ref={rootRef}
        data-no-hold=""
        role="spinbutton"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min > -Infinity ? min : undefined}
        aria-valuemax={max < Infinity ? max : undefined}
        aria-valuetext={format ? format(value) : undefined}
        aria-disabled={disabled || undefined}
        data-held={held || undefined}
        onPointerDown={press}
        onPointerMove={(event) => {
          if (holdRef.current?.id !== event.pointerId) return
          pace.move(event.clientX, event.clientY, event.timeStamp)
          move(holdRef.current, event.clientX, event.clientY)
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onLostPointerCapture={letGo}
        onClick={() => {
          if (tapRef.current) edit.tap()
          tapRef.current = false
        }}
        onKeyDown={key}
        style={{ width: size, height: size }}
        className={cn(
          "group/gauge relative touch-none rounded-full outline-none select-none",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-grab data-held:cursor-grabbing",
        )}
      >
        <span aria-hidden className="absolute inset-0 bg-[var(--amhra-track)]" style={{ clipPath: band(size, width, 0, 1) }} />
        <motion.span aria-hidden className="absolute inset-0" style={{ clipPath }}>
          {/* A little larger, as its edge is put on a whole pixel, which could cut the line flat */}
          <MeshCanvas className="-inset-px h-[calc(100%+2px)] w-[calc(100%+2px)]" />
          <motion.span
            className="absolute inset-0 bg-[conic-gradient(rgb(0_0_0/0.6),transparent_35%)]"
            style={{ opacity: shade, transform: facing, maskImage: roundEnd, WebkitMaskImage: roundEnd }}
          />
        </motion.span>
        <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className="pointer-events-none absolute inset-0 stroke-ink" strokeLinecap="round" strokeWidth={1.5}>
          <motion.g style={{ opacity: ticks }}>
            {Array.from({ length: marks }, (_, i) => {
              const where = i / marks
              const long = i % (marks % 4 ? 5 : marks / 4) === 0
              const [x1, y1] = point(size, where, size / 2 - width - 6)
              const [x2, y2] = point(size, where, size / 2 - width - (long ? 12 : 9))
              return <line key={i} {...{ x1, y1, x2, y2 }} className={long ? "opacity-70" : "opacity-20"} />
            })}
          </motion.g>
        </svg>
        <Dots {...{ size, middle, at, zoom, seen, unit: step / turn }} first={(min - start) / step} last={(max - start) / step} away={() => lapsRef.current.real - lapsRef.current.goal} />
        {sparks && <Sparks moves={at} place={() => [x.get(), y.get()]} />}
        <motion.span aria-hidden className="pointer-events-none absolute top-0 left-0" style={{ x, y }}>
          <span
            className="absolute -translate-1/2 rounded-full bg-white shadow-[0_1px_4px_rgb(0_0_0/0.45)] transition-[scale,box-shadow] duration-200 group-hover/gauge:scale-110 group-focus-visible/gauge:shadow-[0_0_0_4px_rgb(92_225_255/0.35),0_0_16px_2px_rgb(163_92_255/0.6)] group-data-held/gauge:scale-125"
            style={{ width: width - 4, height: width - 4, padding: Math.round(width * 0.2) }}
          >
            <DepthDot view={view} />
          </span>
        </motion.span>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center font-semibold text-ink transition-[font-size] duration-200 motion-reduce:transition-none"
          style={{ fontSize: fontSize }}
        >
          <span className={cn("rounded-lg px-1.5 transition-colors duration-150", edit.typing ? "invisible" : !disabled && "pointer-events-auto cursor-text group-data-held/gauge:cursor-grabbing hover:bg-ink/[0.07]")}>
            <NumberDisplay value={value} format={format} />
          </span>
        </span>
        <span aria-hidden className="pointer-events-none absolute inset-x-[24%] bottom-[24%] truncate text-center text-xs text-zinc-400">
          {label}
        </span>
        {name && <input type="hidden" name={name} value={value} disabled={disabled} />}
      </div>
      {edit.layer}
    </div>
  )
}

/** Every step as a dot while it is zoomed in, except far from the thumb, where the ring begins anew */
function Dots({ size, middle, at, zoom, seen, unit, first, last, away }: { size: number; middle: number; at: MotionValue<number>; zoom: MotionValue<number>; seen: MotionValue<number>; unit: number; first: number; last: number; away: () => number }) {
  const draw = (every: number, radius: number) => () => {
    const now = zoom.get()
    const into = Math.min((now - 1) / 0.4, 1)
    const round = 2 * Math.PI * middle
    const here = (at.get() + (into ? away() : 0)) / unit
    const middleOf = seen.get()
    const gap = unit * now
    const grown = into * dotGrowth(gap * every * round)
    if (!grown) return ""
    let drawn = ""
    const far = 0.5 / gap
    for (let n = Math.ceil(Math.max(here - far, first - 1e-6) / every) * every; n <= Math.min(here + far, last + 1e-6); n += every) {
      if (every === 1 && n % 10 === 0) continue
      const off = (n - here) * gap
      const r = radius * grown * Math.min(((0.5 - Math.abs(off)) * round) / 24, 1)
      if (r < 0.1) continue
      const [x, y] = point(size, middleOf + off, middle)
      drawn += `M${short(x - r)} ${y}a${short(r)} ${short(r)} 0 1 0 ${short(r * 2)} 0a${short(r)} ${short(r)} 0 1 0 ${short(-r * 2)} 0`
    }
    return drawn
  }
  const small = useTransform(draw(1, 1.5))
  const large = useTransform(draw(10, 2.5))
  return (
    <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className="pointer-events-none absolute inset-0">
      <g fill="#fff" stroke="#000" strokeOpacity={0.22} strokeWidth={0.75} paintOrder="stroke">
        <motion.path d={small} opacity={0.65} />
        <motion.path d={large} />
      </g>
    </svg>
  )
}
