"use client"

import * as React from "react"
import {
  animate,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useSpring,
  useVelocity,
} from "framer-motion"

import { cn } from "@/lib/utils"

const pad = (n: number) => String(n).padStart(2, "0")

// Height of one number (px) and how far it turns the drum (degrees)
const ROW = 32
const TURN = 21
// Radius at which the numbers sit edge to edge around the drum
const RADIUS = ROW / 2 / Math.tan((TURN * Math.PI) / 360)
// Numbers further than this from the middle are round the back
const REACH = 3.4
// Without a scroll for this long (ms), the wheel settles on a number
const IDLE = 110

const mod = (n: number, count: number) => ((n % count) + count) % count

// A first digit waits this long (ms) for a second one
const TYPING = 1200

/** The digit a key types, also through a Chinese or Japanese input method */
export function typedDigit(event: React.KeyboardEvent): number | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null
  if (/^[0-9]$/.test(event.key)) return Number(event.key)
  const code = event.key === "Process" ? /^(?:Digit|Numpad)([0-9])$/.exec(event.code) : null
  return code ? Number(code[1]) : null
}

export interface TimeWheelHandle {
  focus: () => void
  /** Types a digit as if the wheel had the focus */
  type: (digit: number) => void
}

/** The place nearest to `from` where the wheel shows `value` */
function nearest(from: number, value: number, count: number) {
  return Math.round((from - value) / count) * count + value
}

/**
 * A number wheel as on iOS: drag, flick, scroll or tap, or use the arrow
 * keys or type the number. It rolls on with the speed you gave it, lands on a number with a
 * spring, and blurs along the way it turns. The numbers go round without end.
 */
export function TimeWheel({
  label,
  value,
  count,
  empty,
  onChange,
  onTyped,
  ref,
}: {
  label: string
  value: number
  /** Numbers on the wheel: 0 up to count - 1 */
  count: number
  /** Nothing picked yet: the numbers are only a suggestion */
  empty?: boolean
  onChange: (value: number) => void
  /** A whole number was typed, so the focus can move on */
  onTyped?: () => void
  ref?: React.Ref<TimeWheelHandle>
}) {
  const reduce = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const drum = React.useRef<HTMLDivElement>(null)
  const smear = React.useRef<SVGFEGaussianBlurElement>(null)
  const filter = `wheel-blur-${React.useId().replace(/\W/g, "")}`

  // Where the wheel is, in numbers; 24 on an hour wheel is 0 one turn later
  const position = useMotionValue(value)
  const target = React.useRef(value)
  const busy = React.useRef(false)
  // Asks for another look at `value` after a pick the parent did not take
  const [picks, setPicks] = React.useState(0)

  const paint = React.useCallback(
    (at: number) => {
      const rows = drum.current?.children
      if (!rows) return
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i] as HTMLElement
        const away = mod(i - at + count / 2, count) - count / 2
        const far = Math.abs(away)
        row.style.visibility = far > REACH ? "hidden" : "visible"
        if (far > REACH) continue
        row.style.transform = `translateZ(${-RADIUS}px) rotateX(${-away * TURN}deg) translateZ(${RADIUS}px)`
        row.style.opacity = String(Math.max(0.08, 1 - Math.min(far, 1) * 0.5 - Math.max(far - 1, 0) * 0.2))
      }
    },
    [count],
  )
  React.useLayoutEffect(() => paint(position.get()), [paint, position])
  useMotionValueEvent(position, "change", paint)

  // Motion blur: only up and down, as strong as the wheel is fast
  const speed = useSpring(useVelocity(position), { stiffness: 900, damping: 60 })
  useMotionValueEvent(speed, "change", (perSecond) => {
    if (!drum.current || !smear.current) return
    const blur = reduce ? 0 : Math.min(Math.abs(perSecond * ROW) / 60 / 2.6, 9)
    smear.current.setAttribute("stdDeviation", `0 ${blur.toFixed(2)}`)
    drum.current.parentElement!.style.filter = blur < 0.35 ? "" : `url(#${filter})`
  })

  const rollTo = React.useCallback(
    (to: number, velocity = position.getVelocity()) => {
      target.current = to
      if (reduce) {
        position.jump(to)
        return
      }
      // A long roll slows down gently, a short one snaps; both overshoot a hair
      const stiffness = Math.abs(to - position.get()) > 3 ? 60 : 240
      animate(position, to, {
        type: "spring",
        stiffness,
        damping: 1.5 * Math.sqrt(stiffness),
        velocity,
        restDelta: 0.002,
        restSpeed: 0.02,
      })
    },
    [position, reduce],
  )

  function pickNow(to: number, velocity?: number) {
    busy.current = false
    rollTo(to, velocity)
    const next = mod(to, count)
    if (next !== value || empty) onChange(next)
    setPicks((n) => n + 1)
  }
  const pick = React.useEffectEvent(pickNow)

  // The first digit rolls the wheel at once but only counts when the number is
  // whole, so "2" on the way to "23" is not taken for two o'clock
  const typing = React.useRef<{ digit: number; timer: ReturnType<typeof setTimeout> } | null>(null)
  function finishTyping() {
    if (!typing.current) return
    clearTimeout(typing.current.timer)
    typing.current = null
    pickNow(Math.round(target.current))
  }
  function type(digit: number) {
    const first = typing.current
    if (first) clearTimeout(first.timer)
    typing.current = null
    const both = first ? first.digit * 10 + digit : digit
    const whole = first && both < count ? both : digit
    const to = nearest(Math.round(target.current), whole, count)
    if ((first && both < count) || digit * 10 >= count) {
      pickNow(to)
      onTyped?.()
      return
    }
    busy.current = true
    rollTo(to)
    typing.current = { digit, timer: setTimeout(settleTyping, TYPING) }
  }
  const settleTyping = React.useEffectEvent(finishTyping)
  React.useEffect(
    () => () => {
      if (typing.current) clearTimeout(typing.current.timer)
    },
    [],
  )
  React.useImperativeHandle(ref, () => ({ focus: () => root.current?.focus(), type }))

  // Follows the value when it changes elsewhere, such as a quick button or a
  // time pulled back inside the allowed range
  React.useEffect(() => {
    if (busy.current || mod(target.current, count) === value) return
    rollTo(nearest(target.current, value, count))
  }, [value, count, picks, rollTo])

  React.useEffect(() => {
    const el = root.current
    if (!el) return

    // Scrolling turns the wheel and must not move the page, which only a
    // listener that is not passive can prevent
    let idle: ReturnType<typeof setTimeout> | undefined
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey) return
      event.preventDefault()
      if (drag) return
      clearTimeout(idle)
      // One notch of a mouse wheel is one number
      const notch =
        event.deltaMode === 1 ||
        (Math.abs(event.deltaY) >= 100 && (event as { wheelDeltaY?: number }).wheelDeltaY! % 120 === 0)
      if (notch) {
        rollTo(Math.round(target.current) + Math.sign(event.deltaY))
      } else {
        position.stop()
        position.set(position.get() + event.deltaY / ROW)
        target.current = position.get()
      }
      busy.current = true
      idle = setTimeout(() => pick(Math.round(target.current)), IDLE)
    }

    let drag: { id: number; y: number; from: number; moved: boolean; trail: [number, number][] } | null = null
    const down = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return
      clearTimeout(idle)
      // Catches the wheel as it rolls
      position.stop()
      busy.current = true
      drag = { id: event.pointerId, y: event.clientY, from: position.get(), moved: false, trail: [] }
      el.setPointerCapture(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return
      if (Math.abs(event.clientY - drag.y) > 3) drag.moved = true
      if (!drag.moved) return
      position.set(drag.from - (event.clientY - drag.y) / ROW)
      drag.trail.push([event.timeStamp, position.get()])
      while (drag.trail.length > 2 && event.timeStamp - drag.trail[0][0] > 80) drag.trail.shift()
    }
    const up = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return
      const { moved, trail } = drag
      drag = null
      const at = position.get()
      if (!moved) {
        // A tap picks the number under it; the drum squeezes the outer ones
        const area = el.getBoundingClientRect()
        const off = (event.clientY - area.top - area.height / 2) / RADIUS
        const rows = (Math.asin(Math.min(Math.max(off, -1), 1)) * 180) / Math.PI / TURN
        pick(Math.round(at + rows))
        return
      }
      const [t0, p0] = trail[0]
      // A finger that rested before letting go does not flick
      const still = event.timeStamp - trail[trail.length - 1][0] > 60
      const span = event.timeStamp - t0
      const velocity = still || span <= 0 ? 0 : ((at - p0) / span) * 1000
      pick(Math.round(at + velocity * 0.28), velocity)
    }
    const cancel = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return
      drag = null
      pick(Math.round(position.get()))
    }

    el.addEventListener("wheel", wheel, { passive: false })
    el.addEventListener("pointerdown", down)
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", up)
    el.addEventListener("pointercancel", cancel)
    return () => {
      clearTimeout(idle)
      el.removeEventListener("wheel", wheel)
      el.removeEventListener("pointerdown", down)
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerup", up)
      el.removeEventListener("pointercancel", cancel)
    }
  }, [position, rollTo])

  return (
    <div
      ref={root}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={count - 1}
      aria-valuenow={empty ? undefined : value}
      aria-valuetext={empty ? "--" : pad(value)}
      onBlur={finishTyping}
      onKeyDown={(event) => {
        const digit = typedDigit(event)
        if (digit !== null) {
          event.preventDefault()
          type(digit)
          return
        }
        if (event.key === ":" && onTyped) {
          event.preventDefault()
          onTyped()
          return
        }
        const from = Math.round(target.current)
        const map: Record<string, number> = {
          ArrowUp: from + 1,
          ArrowDown: from - 1,
          PageUp: from + 10,
          PageDown: from - 10,
          Home: nearest(from, 0, count),
          End: nearest(from, count - 1, count),
        }
        if (!(event.key in map)) return
        event.preventDefault()
        if (typing.current) clearTimeout(typing.current.timer)
        typing.current = null
        pickNow(map[event.key])
      }}
      className="relative h-36 w-16 cursor-grab touch-none select-none overflow-hidden rounded-lg [mask-image:linear-gradient(transparent,#000_30%,#000_70%,transparent)] active:cursor-grabbing focus-visible:bg-white/[0.06] focus-visible:outline-hidden"
    >
      <svg aria-hidden className="absolute size-0">
        <filter id={filter} x="0" y="-10%" width="100%" height="120%">
          <feGaussianBlur ref={smear} stdDeviation="0 0" />
        </filter>
      </svg>
      <div className="absolute inset-0 [perspective:480px]">
        <div
          ref={drum}
          aria-hidden
          className={cn("absolute inset-0 [transform-style:preserve-3d]", empty && "text-zinc-400")}
        >
          {Array.from({ length: count }, (_, i) => (
            <span
              key={i}
              className="absolute inset-x-0 top-1/2 -mt-4 grid h-8 place-items-center text-xl font-medium tabular-nums [backface-visibility:hidden]"
            >
              {pad(i)}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
