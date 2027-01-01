"use client"

import * as React from "react"
import { motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion"

import { smear } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"
import { cn } from "@/lib/utils"

// Distances between marks, in ms
const STEPS = [
  1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 900_000,
  1_800_000, 3_600_000, 7_200_000, 14_400_000, 21_600_000, 43_200_000, 86_400_000, 172_800_000, 432_000_000, 604_800_000, 864_000_000,
  2_592_000_000, 5_184_000_000, 7_776_000_000,
]
// The least room (px) between two labels, and between two marks
const LABEL_ROOM = 74
const MARK_ROOM = 7
// The least room between two times that a marker lands on
const LAND_ROOM = 4

const clamp = (n: number, least: number, most: number) => Math.min(Math.max(n, least), Math.max(most, least))

/** How far apart (ms) the labels and the marks of a ruler are with `per` ms for each px, on whole `one`s */
export function rulerSteps(per: number, one: number) {
  const step = STEPS.find((s) => s >= one && s / per >= LABEL_ROOM) ?? STEPS[STEPS.length - 1]
  return { step, small: STEPS.find((s) => s >= one && s / per >= MARK_ROOM && step % s === 0) ?? step }
}

/** The nearest round time (ms) to `ms` where a marker can rest with `per` ms for each px, or `max` itself */
export function landOn(ms: number, per: number, one: number, max: number) {
  // A hair less, as `per` comes out of a logarithm
  const grain = STEPS.find((s) => s >= one && s / per >= LAND_ROOM * 0.98) ?? STEPS[STEPS.length - 1]
  const near = Math.round(ms / grain) * grain
  return Math.abs(max - ms) < Math.abs(near - ms) ? max : near
}

/** The mark nearest to `ms`, or `most` itself. It stays on `now`, if given, until another is clearly nearer */
export function landOnMark(ms: number, per: number, one: number, most: number, now?: number) {
  const { small } = rulerSteps(per, one)
  if (now !== undefined && ms > 0 && ms < most && Math.abs(ms - now) <= small * 0.6) return now
  const near = Math.round(ms / small) * small
  return Math.abs(most - ms) < Math.abs(near - ms) ? most : near
}

// Also for labels on their way out, which get no new props any more
export const RulerView = React.createContext({ from: 0, per: 1, width: 0 })

/** The time at a mark: it rises into its place and on out of it, blurred along the way */
export function RulerLabel({ ms, inside, children }: { ms: number; inside: boolean; children: React.ReactNode }) {
  const { from, per, width } = React.useContext(RulerView)
  const reduce = useReducedMotion()
  const y = useMotionValue(0)
  const filter = useTransform(y, (now) => (reduce ? "none" : smear(0, Math.abs(now) * 0.4, false) || "none"))
  const away = reduce ? 0 : 12
  const half = typeof children === "string" && children.length > 5 ? 28 : 18
  return (
    // The first and last stay inside
    <span className="absolute bottom-6 left-0" style={{ transform: `translateX(${clamp((ms - from) / per, half, width - half)}px) translateX(-50%)` }}>
      <motion.span
        className={cn("block whitespace-nowrap text-[11px] tabular-nums transition-colors duration-200", inside ? "text-ink" : "text-zinc-400")}
        style={{ y, filter }}
        initial={{ y: away, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -away, opacity: 0 }}
        transition={SPRING}
      >
        {children}
      </motion.span>
    </span>
  )
}

/** A line down from a mark. It fades in and out, as zooming changes which marks have one */
export function RulerLine({ ms, className, style }: { ms: number; className?: string; style?: React.CSSProperties }) {
  const { from, per } = React.useContext(RulerView)
  const reduce = useReducedMotion()
  return (
    <motion.span
      className={cn("absolute left-0 w-px", className)}
      style={{ ...style, x: (ms - from) / per }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduce ? 0 : 0.25 }}
    />
  )
}
