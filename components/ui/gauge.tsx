"use client"

import * as React from "react"
import { ArrowLeftToLine, ArrowRightToLine, Grip } from "lucide-react"
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { FINE, SPRING } from "@/components/shared/slide-highlight"
import { Sparks } from "@/components/shared/sparks"
import { DepthDot, StepDots } from "@/components/shared/step-dots"
import { TAP, useGaugeNumber } from "@/components/ui/gauge-number"
import { NumberDisplay } from "@/components/ui/number-display"
import { useT } from "@/components/i18n/i18n-provider"
import { useContextActions } from "@/hooks/use-context-actions"
import { useSliderWheel } from "@/hooks/use-slider-wheel"
import { AWAY, toView, useSliderZoom } from "@/hooks/use-slider-zoom"
import { DragPace } from "@/lib/drag-pace"
import { DEEP_FROM, holdStep, markCount, restStep, stepShares, stopsEvery } from "@/lib/slider-steps"
import { cn } from "@/lib/utils"

// The arc, in degrees clockwise from the right: open at the bottom
const FROM = 135
const SWEEP = 270
// How many parts the marks inside the arc divide it into, the first that puts them all on whole steps
const PARTS = [20, 24, 16, 15, 12, 25, 10]
/** Pressed this close (px) to the middle of the thumb, it is taken hold of, not sent elsewhere */
const GRAB = 9
/** How far (a share of the arc) it gives when pulled past an end */
const GIVE = 0.03
/** Nearer to the middle than this (a share of the size) a pointer does not turn it */
const CORE = 0.16
/** Turned by hand it is a heavy dial: it comes after the pointer, without a swing */
const DIAL = { type: "spring", stiffness: 260, damping: 34, mass: 1 } as const
/** Where a finger can take hold of the thumb, in px across */
const REACH = 44
/** A pause this long (ms) between two typed digits starts a new number */
const TYPING = 1000

const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high)
const short = (n: number) => Math.round(n * 100) / 100

/** The point at a share of the arc, `radius` away from the middle */
function point(size: number, share: number, radius: number) {
  const angle = ((FROM + share * SWEEP) * Math.PI) / 180
  return [short(size / 2 + Math.cos(angle) * radius), short(size / 2 + Math.sin(angle) * radius)] as const
}

/** Beyond an end it gives less and less, like rubber. `by` is how far past it is, 0 to 1 */
const give = (by: number) => GIVE * (1 - (1 - clamp(by, 0, 1)) ** 2)

/** An angle from the start, in the gap as one beyond the nearer end */
const beside = (turned: number) => (turned - SWEEP < (360 - SWEEP) / 2 ? turned : turned - 360)

/** The outline of the band from one share of the arc to another, with round ends */
function band(size: number, width: number, start: number, share: number) {
  const outer = size / 2
  const inner = outer - width
  const end = Math.max(share, start + 0.001)
  const large = (end - start) * SWEEP > 180 ? 1 : 0
  const at = (where: number, radius: number) => point(size, where, radius).join(" ")
  const cap = width / 2
  return `path("M ${at(start, outer)} A ${outer} ${outer} 0 ${large} 1 ${at(end, outer)} A ${cap} ${cap} 0 0 1 ${at(end, inner)} A ${inner} ${inner} 0 ${large} 0 ${at(start, inner)} A ${cap} ${cap} 0 0 1 ${at(start, outer)} Z")`
}

/** `last` is where on the shown part of the arc the pointer is, 0 to 1. `turned` is its angle from the start, below 0 or above the arc's in the gap. `grab` is how far (degrees) from the thumb it took hold of it. While it `rests`, it only scrolls or taps */
type Hold = { id: number; way: "turn" | "lift"; x: number; y: number; from: number; last: number; turned: number; across?: boolean; moved?: boolean; grab?: number; rests?: boolean }

/**
 * A number set on a dial. Press or drag along the arc, or drag up and down (or
 * sideways) in the middle; scroll sideways, or up and down once it has the
 * focus; use the arrow keys or type the number. A tap on the number opens the number
 * pad, and another lets it be typed in place. Dragged, it goes from mark to mark, or slowly to anywhere
 * between them. Holding the arc still zooms in for a finer choice. With
 * `steps`, it only stops at every so many, shown as white dots. `format` writes the value, `label` names it under the arc.
 */
export function Gauge({
  value,
  onChange,
  min = 0,
  max = 100,
  steps,
  sparks,
  scrolls,
  step = steps ?? 1,
  size = 168,
  label,
  format,
  name,
  disabled,
  className,
}: {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  steps?: number
  /** Sparks fly off the thumb as it moves */
  sparks?: boolean
  /** In something that scrolls: a finger turns it only by its thumb, and scrolls from anywhere else on it */
  scrolls?: boolean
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
  const stops = stepShares(steps, min, max)
  const share = max > min ? clamp((value - min) / (max - min), 0, 1) : 0
  const at = useMotionValue(share)
  const middle = size / 2 - width / 2
  const arc = ((SWEEP * Math.PI) / 180) * middle
  const zoom = useSliderZoom({ length: arc, step: step / (max - min || 1), rest: () => share, thumb: at, onPan: () => follow() })
  const seen = useTransform(() => clamp(toView(at.get(), zoom.view.get()), -GIVE, 1 + GIVE))
  const clipPath = useTransform(seen, (now) => band(size, width, Math.min(now, 0), now))
  // It ends where the full band does, and stretches with a pull past an end
  const trackPath = useTransform(seen, (now) => band(size, width, Math.min(now, 0), Math.max(now, 1)))
  const x = useTransform(seen, (now) => point(size, now, middle)[0])
  const y = useTransform(seen, (now) => point(size, now, middle)[1])
  const rootRef = React.useRef<HTMLDivElement>(null)
  const holdRef = React.useRef<Hold | null>(null)
  const sentRef = React.useRef(value)
  const typedRef = React.useRef({ text: "", time: 0 })
  const [pace] = React.useState(() => new DragPace())
  const count = (max - min || 1) / step
  const parts = steps ? PARTS[0] : markCount(count, PARTS)
  const tapRef = React.useRef(false)
  const [held, setHeld] = React.useState(false)

  const go = (to: number) => {
    if (reduce) at.set(to)
    else if (holdRef.current) animate(at, to, { ...DIAL, ...FINE })
    else animate(at, to, { ...SPRING, ...FINE })
  }
  const settle = React.useEffectEvent(() => {
    sentRef.current = value
    if (!holdRef.current) go(share)
  })
  React.useEffect(() => settle(), [value, share, reduce])

  const send = (next: number) => {
    // Counted from the lowest value, and without the tail floating sums leave
    const stepped = Number((min + Math.round((next - min) / step) * step).toFixed(8))
    const top = stops.length ? min + stops[stops.length - 1] * (max - min) : max
    const valid = clamp(stepped, min, top)
    if (valid === sentRef.current) return
    sentRef.current = valid
    onChange(valid)
  }
  const sendShare = (to: number) => send(min + clamp(to, 0, 1) * (max - min))

  /** The nearest of the marks that show: those inside the arc, or zoomed in the dots on it */
  const onMark = (to: number, now?: number) => {
    const close = zoom.view.get().zoom
    const unit = step / (max - min || 1)
    return restStep(clamp(to, 0, 1), unit, steps || close >= DEEP_FROM ? stopsEvery(unit, arc, close) : count / parts, now)
  }

  // Turned by hand it rests on the value it snapped to, and only gives a little beyond the ends.
  // `fresh`: it comes there from elsewhere
  const turn = (to: number, fresh?: boolean) => {
    const span = max - min || 1
    const now = (sentRef.current - min) / span
    const unit = step / span
    // Of the steps, it stops at those that have a dot
    const snapped = steps || pace.snaps ? onMark(to, fresh ? undefined : now) : holdStep(clamp(to, 0, 1), unit, now)
    sendShare(snapped)
    if (!zoom.gliding()) go(to < 0 || to > 1 ? to : snapped)
  }

  // The view moved along under a pointer held at an end
  const follow = () => {
    const hold = holdRef.current
    if (!hold || hold.way !== "turn") return
    turn(zoom.toShare(hold.last))
  }

  const fontSize = size * 0.19
  const edit = useGaugeNumber({ root: rootRef, value, min, max, step, label, fontSize, disabled, onPick: send })

  const move = (hold: Hold, clientX: number, clientY: number, fresh?: boolean) => {
    if (hold.rests) {
      hold.moved ||= Math.hypot(clientX - hold.x, clientY - hold.y) >= TAP
      return
    }
    if (hold.way === "lift" && !hold.moved) {
      // So little is still a tap on the number
      if (Math.hypot(clientX - hold.x, clientY - hold.y) < TAP) return
      hold.moved = true
      edit.leave()
      hold.x = clientX
      hold.y = clientY
      hold.from = (sentRef.current - min) / (max - min || 1)
    }
    const box = rootRef.current!.getBoundingClientRect()
    let to: number
    if (hold.way === "lift") {
      to = hold.from + (hold.y - clientY + clientX - hold.x) / (size * 1.2)
      to = to < 0 ? -give(-to * 1.5) : to > 1 ? 1 + give((to - 1) * 1.5) : to
    } else {
      const dx = clientX - box.left - box.width / 2
      const dy = clientY - box.top - box.height / 2
      const off = Math.hypot(dx, dy)
      // Around the very middle a small move is a big turn. It waits there, and goes on from where the pointer comes out
      if (off < size * CORE) {
        hold.across = true
        return
      }
      const turned = ((Math.atan2(dy, dx) * 180) / Math.PI - FROM - (hold.grab ?? 0) + 1080) % 360
      if (hold.across) hold.turned = beside(turned)
      hold.across = false
      // On from where it was, by the shorter way round
      const by = ((turned - hold.turned + 900) % 360) - 180
      const gap = 360 - SWEEP
      hold.turned += by
      // Through the gap it stays at the end it came from, until halfway up the other side
      if (hold.turned > 360 + SWEEP / 2) hold.turned -= 360
      if (hold.turned < SWEEP / 2 - 360) hold.turned += 360
      to = hold.turned > SWEEP ? 1 + give((hold.turned - SWEEP) / gap) : hold.turned < 0 ? -give(-hold.turned / gap) : hold.turned / SWEEP
      hold.last = clamp(to, 0, 1)
      zoom.move(hold.last, off > size / 2 + AWAY)
      to = zoom.toShare(to)
    }
    turn(to, fresh)
  }

  const press = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0 || holdRef.current) return
    const box = event.currentTarget.getBoundingClientRect()
    const dx = event.clientX - box.left - box.width / 2
    const dy = event.clientY - box.top - box.height / 2
    const byFinger = scrolls && event.pointerType === "touch"
    const grabbed = byFinger && (event.target as Element).closest("[data-thumb]") !== null
    const onArc = byFinger ? grabbed : Math.hypot(dx, dy) > size / 2 - width * 2.2
    const hold: Hold = { id: event.pointerId, way: onArc ? "turn" : "lift", x: event.clientX, y: event.clientY, from: share, last: share, turned: 0, rests: byFinger && !grabbed }
    event.currentTarget.setPointerCapture(event.pointerId)
    holdRef.current = hold
    pace.press(event.clientX, event.clientY, event.timeStamp)
    tapRef.current = false
    if (hold.rests) return
    setHeld(true)
    if (!onArc) return
    edit.leave()
    // A press goes straight there, from wherever it was
    const turned = ((Math.atan2(dy, dx) * 180) / Math.PI - FROM + 720) % 360
    if (grabbed) {
      // Taken hold of beside its middle, it does not jump under the finger
      hold.turned = share * SWEEP
      hold.grab = beside(turned) - hold.turned
      return zoom.press(share)
    }
    hold.turned = beside(turned)
    hold.last = clamp(hold.turned / SWEEP, 0, 1)
    zoom.press(hold.last)
    const [thumbX, thumbY] = point(size, share, middle)
    const onThumb = Math.hypot(event.clientX - box.left - thumbX, event.clientY - box.top - thumbY) <= GRAB
    move(hold, event.clientX, event.clientY, !steps && !onThumb)
  }
  const letGo = (event: React.PointerEvent) => {
    // Not another finger
    const hold = holdRef.current
    if (event.pointerId !== hold?.id) return
    tapRef.current = event.type === "pointerup" && hold.way === "lift" && !hold.moved
    holdRef.current = null
    setHeld(false)
    const to = max > min ? (sentRef.current - min) / (max - min) : 0
    zoom.release(to)
    go(to)
  }

  const key = (event: React.KeyboardEvent) => {
    if (disabled || event.metaKey || event.ctrlKey || event.altKey) return
    const now = sentRef.current
    const steps: Record<string, number> = {
      ArrowUp: now + step,
      ArrowRight: now + step,
      ArrowDown: now - step,
      ArrowLeft: now - step,
      PageUp: now + step * 10,
      PageDown: now - step * 10,
      Home: min,
      End: max,
    }
    if (event.key in steps) {
      event.preventDefault()
      typedRef.current.text = ""
      return send(steps[event.key])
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

  useSliderWheel({ root: rootRef, length: () => arc, step: step / (max - min || 1), share, disabled, onTurn: (to, _, snaps) => sendShare(snaps && !steps ? onMark(to, (sentRef.current - min) / (max - min || 1)) : to), onCancel: sendShare })

  const write = (n: number) => format?.(n) ?? String(n)
  useContextActions(rootRef, () => {
    if (disabled) return []
    return [
      { label: t("numpad.openDigits"), icon: <Grip />, run: edit.open },
      { label: t("menu.lowest"), hint: write(min), icon: <ArrowLeftToLine />, disabled: value <= min, run: () => send(min) },
      { label: t("menu.highest"), hint: write(max), icon: <ArrowRightToLine />, disabled: value >= max, run: () => send(max) },
    ]
  })

  const text = format ? format(value) : undefined
  return (
    <div className={cn("relative shrink-0 rounded-full", className)} style={{ width: size, height: size }}>
      <div
        ref={rootRef}
        data-no-hold=""
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={text}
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
          "group/gauge relative rounded-full outline-none select-none",
          scrolls ? "touch-pan-y" : "touch-none",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-grab data-held:cursor-grabbing",
        )}
      >
        <motion.span aria-hidden className="absolute inset-0 bg-[var(--amhra-track)]" style={{ clipPath: trackPath }} />
        <motion.span aria-hidden className="absolute inset-0" style={{ clipPath }}>
          {/* A little larger, as its edge is put on a whole pixel, which could cut the line flat */}
          <MeshCanvas className="-inset-px h-[calc(100%+2px)] w-[calc(100%+2px)]" />
        </motion.span>
        <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className="pointer-events-none absolute inset-0 stroke-ink" strokeLinecap="round" strokeWidth={1.5}>
          {Array.from({ length: parts + 1 }, (_, i) => {
            const where = i / parts
            const long = i % (parts % 4 ? 5 : parts / 4) === 0
            const [x1, y1] = point(size, where, size / 2 - width - 6)
            const [x2, y2] = point(size, where, size / 2 - width - (long ? 12 : 9))
            return (
              <line
                key={i}
                {...{ x1, y1, x2, y2 }}
                className={cn("transition-opacity duration-300", where <= share + 0.0001 ? "opacity-70" : "opacity-20")}
              />
            )
          })}
        </svg>
        <StepDots
          unit={step / (max - min || 1)}
          view={zoom.view}
          length={arc}
          zoomedOnly={!steps}
          place={(where) => point(size, where, middle)}
        />
        {sparks && <Sparks moves={seen} place={() => [x.get(), y.get()]} share={() => at.get()} />}
        <motion.span aria-hidden className="pointer-events-none absolute top-0 left-0" style={{ x, y }}>
          {scrolls && !disabled && (
            <span data-thumb="" className="pointer-events-auto absolute -translate-1/2 touch-none rounded-full" style={{ width: REACH, height: REACH }} />
          )}
          <span
            className="absolute -translate-1/2 rounded-full bg-white shadow-[0_1px_4px_rgb(0_0_0/0.45)] transition-[scale,box-shadow] duration-200 group-hover/gauge:scale-110 group-focus-visible/gauge:shadow-[0_0_0_4px_rgb(92_225_255/0.35),0_0_16px_2px_rgb(163_92_255/0.6)] group-data-held/gauge:scale-125"
            style={{ width: width - 4, height: width - 4, padding: (width - 4) * 0.28 }}
          >
            <DepthDot view={zoom.view} />
          </span>
        </motion.span>
        <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center font-semibold text-ink" style={{ fontSize }}>
          <span className={cn("rounded-lg px-1.5 transition-colors duration-150", edit.typing ? "invisible" : !disabled && "pointer-events-auto cursor-text group-data-held/gauge:cursor-grabbing hover:bg-ink/[0.07]")}>
            <NumberDisplay value={value} format={format} />
          </span>
        </span>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-[18%] bottom-[2%] truncate text-center text-xs text-zinc-400"
        >
          {label}
        </span>
        {name && <input type="hidden" name={name} value={value} disabled={disabled} />}
      </div>
      {edit.layer}
    </div>
  )
}
