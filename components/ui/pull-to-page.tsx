"use client"

import * as React from "react"
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { SPRING } from "@/components/shared/slide-highlight"

// How far (px) to pull past the edge before the page turns
const FULL = 110
// How far the page can follow the pull at most
const LIMIT = 140
// A trackpad says nothing when the fingers lift; this long (ms) without
// movement counts as letting go
const IDLE = 140

/** Follows the pull less and less the further it goes, like Apple's rubber band */
const rubber = (pull: number) => {
  const far = Math.abs(pull) * 0.75
  return Math.sign(pull) * (1 - 1 / (far / LIMIT + 1)) * LIMIT
}

/**
 * Turns pages by pulling a sideways scroller past its edge, as note apps do:
 * a circle fills while you pull, and once it is full the page turns. With a
 * finger the page turns on letting go, so you can still change your mind; on
 * a trackpad it turns as soon as the circle is full.
 */
export function usePullToPage({
  scroller,
  canGo,
  onTurn,
}: {
  scroller: React.RefObject<HTMLElement | null>
  /** Is there a page that way? 1 is the next page, -1 the previous one */
  canGo: (way: 1 | -1) => boolean
  onTurn: (way: 1 | -1) => void
}) {
  const reduce = useReducedMotion()
  // Pulled distance: above 0 towards the next page, below towards the last
  const pull = useMotionValue(0)
  const [pulling, setPulling] = React.useState(false)
  // Height of the circle in the scroller: level with the finger
  const [level, setLevel] = React.useState(0)

  const allowed = React.useEffectEvent(canGo)
  const begin = React.useEffectEvent((clientY: number) => {
    const area = scroller.current?.getBoundingClientRect()
    if (!area) return
    setLevel(Math.min(Math.max(clientY - area.top, 28), Math.max(28, area.height - 28)))
    setPulling(true)
  })
  const letGo = React.useEffectEvent(() => {
    const at = pull.get()
    if (Math.abs(at) >= FULL) onTurn(at > 0 ? 1 : -1)
    const done = () => {
      if (pull.get() === 0) setPulling(false)
    }
    if (reduce) {
      pull.jump(0)
      done()
    } else animate(pull, 0, { ...SPRING, damping: 44, onComplete: done })
  })

  React.useEffect(() => {
    const el = scroller.current
    if (!el) return

    // Whether the scroller itself still has room to scroll that way
    const hasRoom = (way: 1 | -1) =>
      way > 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 1

    // Trackpad, or a mouse wheel with Shift
    let idle: ReturnType<typeof setTimeout> | undefined
    let active = false
    // After a turn, the rest of the same swipe (its momentum) is ignored
    let spent = false
    let before = 0
    const settle = () => {
      if (active) letGo()
      active = false
      spent = false
      before = 0
    }
    const wheel = (event: WheelEvent) => {
      const dx = event.deltaX * (event.deltaMode === 1 ? 16 : 1)
      if (Math.abs(dx) <= Math.abs(event.deltaY)) return
      const size = Math.abs(dx)
      // Momentum only fades, so a clear speed-up is a new swipe
      if (spent && size > before * 1.5 + 8) spent = false
      before = size
      if (!spent && !active) {
        const way = dx > 0 ? 1 : -1
        if (hasRoom(way) || !allowed(way)) return
        active = true
        begin(event.clientY)
        pull.stop()
      }
      event.preventDefault()
      clearTimeout(idle)
      idle = setTimeout(settle, IDLE)
      if (spent) return
      const next = pull.get() + dx
      // Pulling back past the start ends at the start, not on the other side
      const way = pull.get() > 0 || (pull.get() === 0 && dx > 0) ? 1 : -1
      pull.set(way > 0 ? Math.min(Math.max(next, 0), FULL) : Math.max(Math.min(next, 0), -FULL))
      if (Math.abs(pull.get()) >= FULL) {
        letGo()
        active = false
        spent = true
      }
    }

    // Touch: only takes over a sideways swipe that starts at the edge
    let start: { x: number; y: number; way: 1 | -1 | 0 } | null = null
    const touchStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (start?.way) letGo()
      start = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY, way: 0 } : null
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
        if (dy >= Math.abs(dx) || !event.cancelable || hasRoom(way) || !allowed(way)) {
          start = null
          return
        }
        start.way = way
        start.x = clientX
        begin(clientY)
        pull.stop()
        event.preventDefault()
        return
      }
      event.preventDefault()
      pull.set(start.way > 0 ? Math.max(dx, 0) : Math.min(dx, 0))
    }
    const touchEnd = () => {
      if (start?.way) letGo()
      start = null
    }
    const touchCancel = () => {
      if (start?.way) {
        // Taken away by the system: put the page back, whatever the circle says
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
      el.removeEventListener("wheel", wheel)
      el.removeEventListener("touchstart", touchStart)
      el.removeEventListener("touchmove", touchMove)
      el.removeEventListener("touchend", touchEnd)
      el.removeEventListener("touchcancel", touchCancel)
    }
  }, [scroller, pull])

  /** For the CSS `translate` of what follows the pull */
  const translate = useTransform(pull, (p) => `${-rubber(p)}px`)
  return { pull, pulling, level, translate }
}

/** The circle in the gap the pull opens. Its parent must be positioned. */
export function PullCircle({ pull, level, way }: { pull: MotionValue<number>; level: number; way: 1 | -1 }) {
  const gap = useTransform(pull, (p) => Math.max(rubber(p) * way, 0))
  const filled = useTransform(pull, (p) => Math.min(Math.max((p * way) / FULL, 0), 1))
  const opacity = useTransform(filled, [0, 0.25], [0, 1])
  // Swells a little at the moment it is full
  const scale = useTransform(filled, [0, 0.97, 1], [0.7, 1, 1.15])
  const Icon = way > 0 ? ChevronRight : ChevronLeft
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute z-10 grid place-items-center"
      style={{ width: gap, opacity, top: level, [way > 0 ? "right" : "left"]: 0 }}
    >
      <motion.div
        className="absolute grid size-9 place-items-center overflow-hidden rounded-full bg-zinc-900 ring-1 ring-white/25"
        style={{ scale }}
      >
        <motion.span className="absolute inset-0 overflow-hidden rounded-full" style={{ scale: filled }}>
          <MeshCanvas />
        </motion.span>
        <Icon className="relative h-4 w-4 text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.6)]" />
      </motion.div>
    </motion.div>
  )
}
