"use client"

import * as React from "react"
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion"
import { Check, ChevronRight, LockOpen } from "lucide-react"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Moving } from "@/components/shared/motion-blur"
import { FINE, SPRING } from "@/components/shared/slide-highlight"
import { Sparks } from "@/components/shared/sparks"
import { useT } from "@/components/i18n/i18n-provider"
import { BOUNCE } from "@/hooks/use-tab-drag"
import { useContextActions } from "@/hooks/use-context-actions"
import { cn } from "@/lib/utils"

/** Let go this far along (0 to 1), it counts */
const DONE_AT = 0.9
// A throw counts for where it would get to in this long (s)
const THROW = 0.12
// Locked, the knob is rubber as well: where it can't follow the pointer, it gets
// this much longer (px) at most, and this closely at first
const LONGER = 6
const GRIP = 0.2
// A hand is never quite still (px)
const SLIP = 4
/** Follows less and less, the further (px) it is pulled */
const longer = (by: number) => Math.sign(by) * LONGER * (1 - 1 / ((Math.max(Math.abs(by) - SLIP, 0) * GRIP) / LONGER + 1))
// Locked, it gives at most this far (px) to the right, and less and less on the way there
const STRETCH = 22
const SNAP_BACK = { type: "spring", visualDuration: 0.3, bounce: 0.4 } as const
const rubber = (to: number) => (to < 0 ? 0 : STRETCH * (1 - 1 / ((to * 0.55) / STRETCH + 1)))
/** How far a pull has to go to get there */
const pulled = (x: number) => (x < 0 ? x : x / 0.55 / (1 - Math.min(x / STRETCH, 0.98)))
/** The space around the knob (px), and its size */
const EDGE = 4
const KNOB = 48
/** How wide the outline is (px) */
const STROKE = 2

/**
 * The outline of a pill as one path from the bottom middle round the left
 * side, and the point a share of the way along it.
 */
function outline(width: number, height: number) {
  const inset = STROKE / 2
  const r = (height - STROKE) / 2
  const left = inset + r
  const right = width - inset - r
  const bottom = height - inset
  const middle = width / 2
  const d = `M ${middle} ${bottom} H ${left} A ${r} ${r} 0 0 1 ${left} ${inset} H ${right} A ${r} ${r} 0 0 1 ${right} ${bottom} Z`
  const half = middle - left
  const round = Math.PI * r
  const total = (half + round) * 2 + (right - left)
  const at = (share: number): [number, number] => {
    let rest = Math.min(Math.max(share, 0), 1) * total
    if (rest <= half) return [middle - rest, bottom]
    rest -= half
    if (rest <= round) return [left - r * Math.sin(rest / r), inset + r + r * Math.cos(rest / r)]
    rest -= round
    if (rest <= right - left) return [left + rest, inset]
    rest -= right - left
    if (rest <= round) return [right + r * Math.sin(rest / r), inset + r - r * Math.cos(rest / r)]
    return [right - (rest - round), bottom]
  }
  return { d, at }
}

/** How far the words and pictures blur as they come and go */
const SOFT = { opacity: 0, filter: "blur(5px)" }
// Safari may leave out words coloured by a background while a filter lies on them, even one that does nothing
const CLEAR = { opacity: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } }

/** The picture on the knob. A lock springs open before it makes way for the arrow */
function Face({ kind, reduce }: { kind: "lock" | "go" | "done"; reduce: boolean | null }) {
  const spring = reduce ? { duration: 0 } : SPRING
  return (
    <AnimatePresence initial={false}>
      <motion.span
        key={kind}
        aria-hidden
        className={cn("pointer-events-none absolute inset-0 grid place-items-center", kind === "lock" ? "text-zinc-400" : "text-page")}
        initial="away"
        animate="here"
        exit="gone"
        variants={{
          away: { ...SOFT, scale: 0.4, x: kind === "go" ? -12 : 0 },
          here: { ...CLEAR, scale: 1, x: 0, transition: { default: { ...spring, delay: kind === "go" && !reduce ? 0.2 : 0 } } },
          gone: { ...SOFT, scale: 0.6, transition: { duration: reduce ? 0 : 0.16, delay: kind === "lock" && !reduce ? 0.18 : 0 } },
        }}
      >
        {kind === "lock" ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="size-5 overflow-visible">
            <rect x={3} y={11} width={18} height={11} rx={2} />
            <motion.path
              d="M7 11V7a5 5 0 0 1 10 0v4"
              // Swings up around its right leg
              style={{ originX: 1, originY: 1 }}
              variants={{ away: { rotate: 0, y: 0 }, here: { rotate: 0, y: 0 }, gone: { rotate: 24, y: -2.5, transition: reduce ? { duration: 0 } : { type: "spring", visualDuration: 0.16, bounce: 0.5 } } }}
            />
          </svg>
        ) : kind === "done" ? (
          <Check strokeWidth={2.5} className="size-6" />
        ) : (
          <ChevronRight strokeWidth={2.5} className="size-6" />
        )}
      </motion.span>
    </AnimatePresence>
  )
}

export interface SlideToUnlockProps {
  /** What sliding it does, such as "slide to agree" */
  label: string
  /** Said over the colours once it is open, such as "Agreed" */
  doneLabel?: string
  /** Runs once the knob is at the end, where it stays. Return `false`, also from a promise, to send it back */
  onUnlock: () => unknown
  /** Not yet: says why, and the knob does not move */
  locked?: string
  /** How near it is to opening (0 to 1), drawn around it while `locked` */
  progress?: number
  /** Sparks fly off the knob, and off the end of `progress` */
  sparks?: boolean
  className?: string
}

/**
 * A bar to slide open, for a step that should not happen by accident. Let go
 * early, the knob springs back. While `locked` it only gives a little, and
 * stretches like rubber where it can't follow. It is a button too: Enter, Space
 * or the right arrow open it without sliding.
 */
export function SlideToUnlock({ label, doneLabel, onUnlock, locked, progress, sparks = true, className }: SlideToUnlockProps) {
  const t = useT()
  const reduce = useReducedMotion()
  const id = React.useId()
  const frame = React.useRef<HTMLDivElement>(null)
  const [size, setSize] = React.useState({ width: 0, height: 0 })
  const [held, setHeld] = React.useState(false)
  const [done, setDone] = React.useState(false)
  const hold = React.useRef<{ id: number; from: number; x: number; y: number; stuck: boolean; moved: boolean } | null>(null)
  const x = useMotionValue(0)
  const room = Math.max(size.width - KNOB - (EDGE + STROKE) * 2, 1)
  // Open, it stops dead at both ends, however fast it was thrown
  const place = useTransform(x, (now) => (locked ? now : Math.min(Math.max(now, 0), room)))
  const along = useTransform(x, (now) => Math.min(Math.max(now / room, 0), 1))
  const clipPath = useTransform(x, (now) => `inset(0 ${Math.max(room - now, 0)}px 0 0 round 9999px)`)
  const opacity = useTransform(along, (share) => Math.max(1 - share * 1.5, 0))
  // How far the knob is pulled out of shape: longer that way, thinner across, its other side where it was
  const pullX = useMotionValue(0)
  const pullY = useMotionValue(0)
  const shape = useTransform([pullX, pullY], ([px, py]: number[]) => {
    const far = Math.hypot(px, py)
    if (far < 0.05) return "none"
    const turn = Math.atan2(py, px)
    return `translate(${px / 2}px, ${py / 2}px) rotate(${turn}rad) scale(${1 + far / KNOB}, ${1 - (far / KNOB) * 0.45}) rotate(${-turn}rad)`
  })
  const pull = (byX: number, byY: number) => {
    if (reduce) return
    const spring = { type: "spring", stiffness: 1400, damping: 70 } as const
    animate(pullX, longer(byX), spring)
    animate(pullY, longer(byY), spring)
  }
  const go = (to: number, velocity = x.getVelocity(), spring: typeof SPRING | typeof SNAP_BACK = SPRING) => {
    if (reduce) x.jump(to)
    else animate(x, to, { ...spring, velocity })
  }

  const resized = React.useEffectEvent((width: number, height: number) => {
    setSize({ width, height })
    if (done) x.jump(Math.max(width - KNOB - (EDGE + STROKE) * 2, 1))
  })
  React.useEffect(() => {
    const el = frame.current!
    const sizes = new ResizeObserver(() => resized(el.offsetWidth, el.offsetHeight))
    sizes.observe(el)
    return () => sizes.disconnect()
  }, [])

  // How far the outline is drawn
  const drawn = useMotionValue(0)
  const goal = locked ? Math.min(Math.max(progress ?? 0, 0), 1) : progress === undefined ? 0 : 1
  React.useEffect(() => {
    if (reduce) drawn.jump(goal)
    else animate(drawn, goal, { type: "spring", visualDuration: 0.2, bounce: 0, ...FINE })
  }, [goal, drawn, reduce])
  const dash = useTransform(drawn, (share) => `${share * 100} 100`)
  const seen = useTransform(drawn, (share) => (share > 0.002 ? 1 : 0))
  const path = size.width > 0 ? outline(size.width, size.height) : null

  async function finish() {
    if (locked || done) return
    setDone(true)
    go(room)
    let kept: unknown
    try {
      kept = await onUnlock()
    } catch {
      kept = false
    }
    if (kept !== false) return
    setDone(false)
    go(0, 0)
  }
  function letGo(event: React.PointerEvent, counts: boolean) {
    const { id, stuck, moved } = hold.current ?? {}
    if (event.pointerId !== id) return
    hold.current = null
    setHeld(false)
    animate(pullX, 0, BOUNCE)
    animate(pullY, 0, BOUNCE)
    // Only pressed while locked, it shakes its head
    if (stuck) go(0, moved || !counts ? undefined : 420, SNAP_BACK)
    else if (counts && x.get() + x.getVelocity() * THROW >= room * DONE_AT) void finish()
    else go(0)
  }

  useContextActions(frame, () => [{ label, icon: <LockOpen />, disabled: !!locked || done, run: () => void finish() }])

  return (
    <div ref={frame} role="group" aria-label={locked ?? label} data-held={held || undefined} className={cn("relative rounded-full p-[2px]", className)}>
      {path && progress !== undefined && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 overflow-visible" width={size.width} height={size.height}>
          <defs>
            <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={size.width} y2={0}>
              {["a", "c", "d", "b"].map((light, i) => (
                <stop key={light} offset={i / 3} stopColor={`rgb(var(--amhra-glow-${light}))`} />
              ))}
              {!reduce && (
                <animateTransform
                  attributeName="gradientTransform"
                  type="rotate"
                  from={`0 ${size.width / 2} ${size.height / 2}`}
                  to={`360 ${size.width / 2} ${size.height / 2}`}
                  dur="6s"
                  repeatCount="indefinite"
                />
              )}
            </linearGradient>
          </defs>
          <path d={path.d} fill="none" className="stroke-ink/10" strokeWidth={STROKE} />
          <motion.path
            d={path.d}
            fill="none"
            stroke={`url(#${id})`}
            strokeWidth={STROKE}
            strokeLinecap="round"
            pathLength={100}
            style={{ strokeDasharray: dash, opacity: seen }}
          />
        </svg>
      )}
      {path && progress !== undefined && sparks && <Sparks moves={drawn} place={() => path.at(drawn.get())} />}
      <div className="relative h-14 w-full rounded-full bg-zinc-900 select-none" style={{ padding: EDGE }}>
        <motion.div
          aria-hidden
          className={cn("absolute overflow-hidden rounded-full transition-opacity duration-300", done ? "opacity-100" : "opacity-45", locked && "opacity-0")}
          style={{ inset: EDGE, clipPath }}
        >
          <MeshCanvas seed={0.4} />
        </motion.div>
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden rounded-full pr-4 pl-14 text-center text-sm font-semibold sm:text-base"
          style={{ opacity }}
        >
          <AnimatePresence initial={false}>
            <motion.span
              key={locked ? "locked" : "open"}
              className="absolute inset-0 flex items-center justify-center pr-4 pl-14"
              initial={SOFT}
              animate={CLEAR}
              exit={SOFT}
              transition={{ duration: reduce ? 0 : 0.25 }}
            >
              {locked ? (
                <span className="text-zinc-500">{locked}</span>
              ) : (
                <span className="animate-slide-shimmer bg-[linear-gradient(110deg,var(--color-zinc-500)_35%,var(--color-zinc-50)_50%,var(--color-zinc-500)_65%)] bg-[length:200%_100%] bg-clip-text text-transparent motion-reduce:animate-none">
                  {label}
                </span>
              )}
            </motion.span>
          </AnimatePresence>
        </motion.span>
        {/* Where the knob was, as that is at the other end now */}
        <span role="status" className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
          <AnimatePresence>
            {done && (
              <motion.span
                className="absolute inset-0 flex items-center justify-center pr-14 pl-4 text-center text-sm font-semibold text-white [text-shadow:0_1px_4px_rgb(0_0_0/0.55)] sm:text-base"
                initial={{ ...SOFT, x: -14 }}
                animate={{ ...CLEAR, x: 0 }}
                exit={SOFT}
                transition={reduce ? { duration: 0 } : { ...SPRING, opacity: { duration: 0.2 }, filter: { duration: 0.2 } }}
              >
                {doneLabel ?? t("slide.unlocked")}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <Moving className="relative z-10 w-fit" style={{ x: place }}>
          <motion.div style={{ transform: shape }}>
            <button
              data-no-rubber=""
              data-no-hold=""
              type="button"
              aria-label={label}
              // Still hears a press or a drag while locked, to answer it
              aria-disabled={!!locked || done || undefined}
              className={cn(
                "relative block touch-none rounded-full bg-zinc-800 outline-hidden transition-[scale,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-sky-300/60",
                locked
                  ? "cursor-not-allowed"
                  : "shadow-[0_2px_10px_rgb(0_0_0/0.4)]",
                !locked && !done && "cursor-grab active:cursor-grabbing motion-safe:active:scale-[1.04]",
              )}
              style={{ width: KNOB, height: KNOB }}
              onPointerDown={(event) => {
                if (event.button !== 0 || done || hold.current) return
                event.currentTarget.setPointerCapture(event.pointerId)
                hold.current = { id: event.pointerId, from: event.clientX - (locked ? pulled(x.get()) : x.get()), x: event.clientX, y: event.clientY, stuck: !!locked, moved: false }
                x.stop()
                setHeld(true)
              }}
              onPointerMove={(event) => {
                const drag = hold.current
                if (event.pointerId !== drag?.id) return
                const to = event.clientX - drag.from
                if (Math.abs(event.clientX - drag.x) > 2) drag.moved = true
                const at = drag.stuck ? rubber(to) : Math.min(Math.max(to, 0), room)
                x.set(at)
                // Open, it only slides
                if (drag.stuck) pull(to - at, event.clientY - drag.y)
              }}
              onPointerUp={(event) => letGo(event, true)}
              onPointerCancel={(event) => letGo(event, false)}
              onLostPointerCapture={(event) => letGo(event, false)}
              onKeyDown={(event) => {
                // A key held down since before is no answer
                if (event.repeat && event.key !== "Tab") return event.preventDefault()
                if (event.key !== "ArrowRight") return
                event.preventDefault()
                void finish()
              }}
              // Enter and Space click a button; a slide does not count as one
              onClick={(event) => event.detail === 0 && void finish()}
            >
              {/* White, or dark in the light theme, floods it from the middle as it opens */}
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full bg-ink"
                initial={false}
                animate={{ clipPath: locked ? "circle(0% at 50% 50%)" : "circle(72% at 50% 50%)" }}
                transition={reduce ? { duration: 0 } : { type: "spring", visualDuration: 0.4, bounce: 0, delay: locked ? 0 : 0.1 }}
              />
              <Face kind={locked ? "lock" : done ? "done" : "go"} reduce={reduce} />
            </button>
          </motion.div>
        </Moving>
      </div>
      {sparks && !locked && (
        <Sparks
          moves={x}
          // Off the side it moves away from
          place={() => [x.get() + EDGE + STROKE + (x.getVelocity() < 0 ? KNOB : 0), size.height / 2]}
          share={() => along.get()}
        />
      )}
    </div>
  )
}
