"use client"

import * as React from "react"
import { animate, motion, useMotionValue, useTransform } from "framer-motion"

import { smear } from "@/components/shared/motion-blur"

const ROLL = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 } as const
// After the last change (ms) the digits rest, and the field shows its own text again
const REST = 600
// Blur per px moved in a frame
const SHUTTER = 0.3
// A digit with more than this (lines) still to go is not waited for
const LATE = 0.15

export interface Roll {
  from: string
  to: string
  /** 1 when the number went up */
  way: 1 | -1
}

/**
 * The digits of a number field rolling to a new number: up when it rises,
 * down when it falls. Lies over the field, whose own text is unseen meanwhile.
 */
export function NumberRoll({ roll, left, width, done }: { roll: Roll; left: number; width: number; done: () => void }) {
  const [most, setMost] = React.useState(0)
  const count = Math.max(roll.from.length, roll.to.length, most)
  // Places a longer number had stay until the roll is over
  if (count > most) setMost(count)
  const finish = React.useEffectEvent(done)
  React.useEffect(() => {
    const timer = setTimeout(() => finish(), REST)
    return () => clearTimeout(timer)
  }, [roll])
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-y-0 flex items-center overflow-hidden mask-[linear-gradient(transparent_6%,#000_30%,#000_70%,transparent_94%)]"
      style={{ left, width }}
    >
      <span className="block w-full whitespace-pre tabular-nums [text-align:inherit]">
        {Array.from({ length: count }, (_, i) => (
          <Digit key={i} now={roll.to[i] ?? ""} first={roll.from[i] ?? ""} way={roll.way} />
        ))}
      </span>
    </span>
  )
}

/** One place of the number, or with `still` one that only changes. A change mid-way goes on from where the digit is, as fast as it was */
export function Digit({ now, first, way, still }: { now: string; first: string; way: 1 | -1; still?: boolean }) {
  const [shown, setShown] = React.useState({ now, before: first, way, late: false })
  const cell = React.useRef<HTMLSpanElement>(null)
  // How far the new digit still has to go, in lines
  const y = useMotionValue(0)
  if (shown.now !== now) {
    // Changing faster than it can roll, the digit on its way in becomes the new
    // one. Starting over each time would flicker, with none ever arriving
    const late = shown.way === way && y.get() * way > LATE && shown.before !== now
    setShown({ now, before: late ? shown.before : shown.now, way, late })
  }
  const newY = useTransform(y, (v) => `${v * 100}%`)
  const oldY = useTransform(y, (v) => `${(v - shown.way) * 100}%`)

  React.useLayoutEffect(() => {
    const el = cell.current
    if (!el || still || shown.before === shown.now) return
    const line = el.offsetHeight
    const speed = y.getVelocity()
    if (!shown.late) y.jump(Math.min(Math.max(y.get() + shown.way, -1.2), 1.2))
    const blur = () => el.style.setProperty("filter", smear(0, (Math.abs(y.getVelocity()) * line * SHUTTER) / 60, false) || "none")
    const stop = y.on("change", blur)
    const run = animate(y, 0, { ...ROLL, velocity: speed, onComplete: () => el.style.setProperty("filter", "none") })
    return () => {
      stop()
      run.stop()
    }
  }, [shown, y, still])

  return (
    <span ref={cell} className="relative inline-block">
      <motion.span className="inline-block" style={{ y: newY }}>
        {/* An empty place keeps its height */}
        {shown.now || "\u200b"}
      </motion.span>
      {shown.before !== shown.now && !still && (
        <motion.span className="absolute left-0 top-0 inline-block" style={{ y: oldY }}>
          {shown.before}
        </motion.span>
      )}
    </span>
  )
}
