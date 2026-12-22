"use client"

import * as React from "react"
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { SPRING } from "@/components/shared/slide-highlight"
import { cn } from "@/lib/utils"

// How far (px) to pull past the edge before the page turns
export const FULL = 110
// How far (px) it can be pulled where there is no further page
export const STOP = 64
// How far the page can follow the pull at most
const LIMIT = 140
// A trackpad says nothing when the fingers lift; this long (ms) without
// movement counts as letting go
const IDLE = 140
// After a turn, how long (ms) until the next one can begin, so the page can
// be seen on its way through several
const PAUSE = 200
// Stretch of time (ms) the speed of a scroll is taken over
const SPAN = 60

// Back from the end a bit slower, so the stop sign can be seen
const SLOW = { ...SPRING, stiffness: 200 }

/** Follows the pull less and less the further it goes, like Apple's rubber band */
const rubber = (pull: number) => {
  const far = Math.abs(pull) * 0.75
  return Math.sign(pull) * (1 - 1 / (far / LIMIT + 1)) * LIMIT
}

/**
 * Turns pages by pulling a sideways scroller past its edge, as note apps do:
 * the edge melts into a soft glow while you pull, and once that is full the
 * page turns. With a finger the page turns on letting go, so you can still
 * change your mind; on a trackpad it turns as soon as the glow is full,
 * one page for each scroll. Where the pages end, a stop sign shows instead.
 * Anything inside marked `data-no-pull` keeps its own touches.
 */
export function usePullToPage({
  scroller,
  ready = true,
  canGo,
  onTurn,
}: {
  scroller: React.RefObject<HTMLElement | null>
  /** Is the scroller on the page yet? */
  ready?: boolean
  /** Is there a page that way? 1 is the next page, -1 the previous one */
  canGo: (way: 1 | -1) => boolean
  onTurn: (way: 1 | -1) => void
}) {
  const reduce = useReducedMotion()
  // Pulled distance: above 0 towards the next page, below towards the last
  const pull = useMotionValue(0)
  const [pulling, setPulling] = React.useState(false)
  // Height of the chevron in the scroller: level with the finger
  const [level, setLevel] = React.useState(0)

  // Pulled at the end, where there is no further page
  const [blocked, setBlocked] = React.useState(false)
  const atEnd = React.useRef(false)

  // "end" means there are pages, only not that way. With a single page there
  // is nothing to turn, and the swipe stays the browser's
  const ask = React.useEffectEvent((way: 1 | -1) =>
    canGo(way) ? "turn" : canGo(way > 0 ? -1 : 1) ? "end" : "nothing",
  )
  const begin = React.useEffectEvent((clientY: number, end: boolean) => {
    atEnd.current = end
    setBlocked(end)
    const area = scroller.current?.getBoundingClientRect()
    if (!area) return
    setLevel(Math.min(Math.max(clientY - area.top, 28), Math.max(28, area.height - 28)))
    setPulling(true)
  })
  const letGo = React.useEffectEvent(() => {
    const at = pull.get()
    if (Math.abs(at) >= FULL && !atEnd.current) onTurn(at > 0 ? 1 : -1)
    const done = () => {
      if (pull.get() === 0) setPulling(false)
    }
    if (reduce) {
      pull.jump(0)
      done()
    } else animate(pull, 0, { ...(atEnd.current ? SLOW : SPRING), damping: 44, onComplete: done })
  })

  React.useEffect(() => {
    const el = scroller.current
    if (!el || !ready) return

    // Whether the scroller itself still has room to scroll that way
    const hasRoom = (way: 1 | -1) =>
      way > 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 1

    // Trackpad, or a mouse wheel with Shift
    let idle: ReturnType<typeof setTimeout> | undefined
    let active = false
    // One scroll turns one page, however strong or long it is. Its momentum
    // goes on after the fingers lift, so the next scroll often begins before
    // this one is over: the speed has then sunk far below its peak, and climbs
    // again. (No events at all for a while, or the other way, is a new one too)
    let spent = false
    let turned = 0
    let heading = 0
    // Speeds (px/ms) since the turn, taken over a few events, as single ones
    // vary in size and slow frames merge them
    let recent: { at: number; size: number }[] = []
    let peak = 0
    let lowest = Infinity
    let climbing = 0
    const isNew = (event: WheelEvent, size: number, way: number) => {
      recent.push({ at: event.timeStamp, size })
      while (recent.length > 2 && event.timeStamp - recent[0].at > SPAN) recent.shift()
      const span = event.timeStamp - recent[0].at
      // Two events close together say little: one may bring what a slow frame held up
      if (span < SPAN / 2) return false
      const speed = recent.slice(1).reduce((sum, one) => sum + one.size, 0) / span
      if (speed < lowest) {
        lowest = speed
        peak = Math.max(peak, speed)
        climbing = 0
      } else if (lowest < peak * 0.4) {
        // Sunk already: from here on a climb is the next scroll, however fast
        climbing = speed > lowest * 2.2 + 0.4 ? climbing + 1 : 0
      } else if (speed > peak) peak = lowest = speed
      return climbing >= 3 || (way !== heading && size >= 4)
    }
    // A swipe is never quite level. Once it turns pages, the page around must
    // not move up or down with it. A browser that already began scrolling may
    // not let that be cancelled; then the scroller itself is held
    let held: HTMLElement | null = null
    const lock = (event: WheelEvent) => {
      if (event.cancelable) return event.preventDefault()
      if (held) return
      let around = el.parentElement
      while (around && (around.scrollHeight <= around.clientHeight || !/auto|scroll/.test(getComputedStyle(around).overflowY)))
        around = around.parentElement
      around ??= document.documentElement
      // Hiding a scrollbar that takes up room would shift the page sideways
      const bar = around === document.documentElement ? window.innerWidth - around.clientWidth : around.offsetWidth - around.clientWidth - 2
      if (bar > 0) return
      held = around
      held.style.overflowY = "hidden"
    }
    const unlock = () => {
      if (held) held.style.overflowY = ""
      held = null
    }
    const settle = () => {
      unlock()
      if (active) letGo()
      active = false
      spent = false
    }
    const wheel = (event: WheelEvent) => {
      const dx = event.deltaX * (event.deltaMode === 1 ? 16 : 1)
      const level = Math.abs(dx) > Math.abs(event.deltaY)
      const size = Math.max(Math.abs(dx), Math.abs(event.deltaY))
      if (spent && isNew(event, size, Math.sign(dx)) && performance.now() - turned > PAUSE) spent = false
      if (!spent && !active) {
        unlock()
        if (!level) return
        const way = dx > 0 ? 1 : -1
        const found = hasRoom(way) ? "nothing" : ask(way)
        if (found === "nothing") return
        active = true
        begin(event.clientY, found === "end")
        pull.stop()
      }
      lock(event)
      clearTimeout(idle)
      idle = setTimeout(settle, IDLE)
      if (spent) return
      const next = pull.get() + dx
      // Pulling back past the start ends at the start, not on the other side
      const way = pull.get() > 0 || (pull.get() === 0 && dx > 0) ? 1 : -1
      const most = atEnd.current ? STOP : FULL
      pull.set(way > 0 ? Math.min(Math.max(next, 0), most) : Math.max(Math.min(next, 0), -most))
      if (Math.abs(pull.get()) >= most) {
        letGo()
        active = false
        spent = true
        turned = performance.now()
        recent = [{ at: event.timeStamp, size }]
        peak = climbing = 0
        lowest = Infinity
        heading = way
      }
    }

    // Touch: only takes over a sideways swipe that starts at the edge
    let start: { x: number; y: number; way: 1 | -1 | 0 } | null = null
    const touchStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (start?.way) letGo()
      // Some things in the scroller are dragged themselves
      const own = (event.target as Element).closest("[data-no-pull]")
      start = event.touches.length === 1 && !own ? { x: touch.clientX, y: touch.clientY, way: 0 } : null
    }
    const touchMove = (event: TouchEvent) => {
      if (!start) return
      const { clientX, clientY } = event.touches[0]
      const dx = start.x - clientX
      if (!start.way) {
        const dy = Math.abs(start.y - clientY)
        if (Math.abs(dx) < 6 && dy < 6) return
        const way = dx > 0 ? 1 : -1
        // Up or down, or room left to scroll: the browser's own business
        const found = dy >= Math.abs(dx) || !event.cancelable || hasRoom(way) ? "nothing" : ask(way)
        if (found === "nothing") {
          start = null
          return
        }
        start.way = way
        start.x = clientX
        begin(clientY, found === "end")
        pull.stop()
        event.preventDefault()
        return
      }
      event.preventDefault()
      const far = atEnd.current ? Math.min(Math.abs(dx), STOP) : Math.abs(dx)
      pull.set(dx * start.way > 0 ? far * start.way : 0)
    }
    const touchEnd = () => {
      if (start?.way) letGo()
      start = null
    }
    const touchCancel = () => {
      if (start?.way) {
        // Taken away by the system: put the page back, however far it was pulled
        pull.set(Math.sign(pull.get()) * Math.min(Math.abs(pull.get()), FULL - 1))
        letGo()
      }
      start = null
    }

    el.addEventListener("wheel", wheel, { passive: false })
    el.addEventListener("touchstart", touchStart, { passive: true })
    el.addEventListener("touchmove", touchMove, { passive: false })
    el.addEventListener("touchend", touchEnd)
    el.addEventListener("touchcancel", touchCancel)
    return () => {
      clearTimeout(idle)
      unlock()
      el.removeEventListener("wheel", wheel)
      el.removeEventListener("touchstart", touchStart)
      el.removeEventListener("touchmove", touchMove)
      el.removeEventListener("touchend", touchEnd)
      el.removeEventListener("touchcancel", touchCancel)
    }
  }, [scroller, ready, pull])

  /** For the CSS `translate` of what follows the pull */
  const translate = useTransform(pull, (p) => `${-rubber(p)}px`)
  return { pull, pulling, blocked, level, translate }
}

// Blur (px) and where it starts and is whole, in % from the inside to the
// edge: stacked, they blur more and more towards the edge, as in iOS 26
const EDGE = [
  [1.5, 0, 45],
  [4, 25, 70],
  [9, 50, 95],
] as const

/**
 * A soft edge the page melts into while it is pulled: blur that grows towards
 * the edge, and a chevron in a glow of Amhra's colours. It lights up once
 * letting go turns the page. Its parent must be positioned and hide what
 * sticks out.
 */
export function PullEdge({
  pull,
  level,
  way,
  blocked,
}: {
  pull: MotionValue<number>
  level: number
  way: 1 | -1
  /** No page that way: a stop sign in place of the chevron */
  blocked?: boolean
}) {
  const reduce = useReducedMotion()
  const filled = useTransform(pull, (p) => Math.min(Math.max((p * way) / (blocked ? STOP : FULL), 0), 1))
  const shown = useTransform(filled, [0, 0.5], [0, 1])
  const x = useTransform(filled, (f) => `${(1 - f) * 45 * way}%`)
  const ready = useSpring(
    useTransform(filled, (f): number => (f >= 1 && !blocked ? 1 : 0)),
    reduce ? { duration: 0 } : { stiffness: 520, damping: 24 },
  )
  const colour = useTransform([filled, ready], ([f, r]: number[]) => f * 0.5 + r * 0.35)
  const scale = useTransform([filled, ready], ([f, r]: number[]) => 0.7 + f * 0.3 + r * 0.3)
  // The stop sign is drawn by the pull: the ring first, then the bar through it
  const ring = useTransform(filled, [0.1, 0.75], [0, 1])
  const bar = useTransform(filled, [0.65, 1], [0, 1])
  const barShown = useTransform(filled, [0.65, 0.7], [0, 1])
  const side = way > 0 ? "to right" : "to left"
  const mask = (from: number, to: number) => {
    const maskImage = `linear-gradient(${side}, transparent ${from}%, #000 ${to}%)`
    return { maskImage, WebkitMaskImage: maskImage }
  }
  const glow = `radial-gradient(farthest-side at ${way > 0 ? "right" : "left"}, #000 10%, rgb(0 0 0 / 0.55) 45%, rgb(0 0 0 / 0.15) 75%, transparent)`
  const Icon = way > 0 ? ChevronRight : ChevronLeft
  return (
    <motion.div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-y-0 z-10 w-36 max-w-[45%]",
        way > 0 ? "right-0" : "left-0",
      )}
      style={{ x }}
    >
      {EDGE.map(([blur, from, to]) => (
        <motion.div
          key={blur}
          className="absolute inset-0"
          style={{
            opacity: shown,
            backdropFilter: `blur(${blur}px)`,
            WebkitBackdropFilter: `blur(${blur}px)`,
            ...mask(from, to),
          }}
        />
      ))}
      {/* The colour stays around the chevron: half an oval, level with it. The
          stop sign sits on the blur alone */}
      {!blocked && (
        <motion.div
          className="absolute inset-x-0 h-48 -translate-y-1/2"
          style={{ top: level, opacity: colour, maskImage: glow, WebkitMaskImage: glow }}
        >
          <MeshCanvas />
        </motion.div>
      )}
      <motion.div
        className={cn("absolute -mt-4", way > 0 ? "right-3" : "left-3")}
        style={{ top: level, opacity: shown, scale }}
      >
        {blocked ? (
          <svg data-stop viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-8 text-ink/80">
            <motion.circle cx={12} cy={12} r={9} transform="rotate(-135 12 12)" style={{ pathLength: ring }} />
            <motion.path d="M5.64 5.64 18.36 18.36" style={{ pathLength: bar, opacity: barShown }} />
          </svg>
        ) : (
          <Icon strokeWidth={2.5} className="size-8 text-white drop-shadow-[0_1px_6px_rgb(0_0_0/0.45)]" />
        )}
      </motion.div>
    </motion.div>
  )
}
