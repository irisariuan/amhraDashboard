"use client"

import * as React from "react"
import { animate, motion, useMotionValue, usePresence, useReducedMotion, useTransform } from "framer-motion"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Moving } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"
import { cn } from "@/lib/utils"

/*
  The one way things are cleared: a streak of colour wipes them off from their
  end to their start. `WipeOut` lies over a field that is empty already, and
  brings its placeholder back behind the streak. `WipeAway` is a tag or a row
  that goes.
*/

/** Where the wipe is, in px from the start, as a mask for the words and a place for the streak */
function useWipe() {
  const at = useMotionValue(9999)
  // How much of it is done
  const share = useMotionValue(0)
  const mask = useTransform(at, (x) => `linear-gradient(to right, #000 ${x - 18}px, transparent ${x + 4}px)`)
  // What comes in behind it
  const behind = useTransform(at, (x) => `linear-gradient(to right, transparent ${x - 14}px, #000 ${x + 8}px)`)
  const x = useTransform(at, (x) => x - 16)
  const opacity = useTransform(share, [0, 0.12, 0.75, 1], [0, 1, 1, 0])
  const run = React.useCallback(
    (end: number, done: () => void) =>
      animate(0, 1, {
        // Longer words take a little longer
        duration: 0.28 + Math.min(end / 1000, 0.2),
        ease: [0.45, 0, 0.3, 1],
        onUpdate: (now) => {
          share.set(now)
          at.set(end - now * (end + 8))
        },
        onComplete: done,
      }),
    [at, share]
  )
  return { run, mask: { maskImage: mask, WebkitMaskImage: mask }, behind: { maskImage: behind, WebkitMaskImage: behind }, streak: { x, opacity } }
}

function Streak({ style, className }: { style: ReturnType<typeof useWipe>["streak"]; className?: string }) {
  return <motion.span aria-hidden className={cn("pointer-events-none absolute left-0 h-5 w-6 overflow-hidden rounded-full blur-[5px]", className)} style={style}>
      <MeshCanvas />
    </motion.span>
}

/**
 * What was just cleared, wiped off. `className` puts it over the field's own
 * text. The field hides its own placeholder until `done`
 */
export function WipeOut({
  scroll = 0,
  placeholder,
  lines,
  place,
  done,
  className,
  children,
}: {
  /** How far the field was scrolled */
  scroll?: number
  /** Comes back behind the streak */
  placeholder?: string
  /** Text of several lines, from the top; `scroll` is then how far down it was */
  lines?: boolean
  /** Where the words are in the box, instead of by `className` */
  place?: { left: number; width: number }
  done: () => void
  className?: string
  children: React.ReactNode
}) {
  const box = React.useRef<HTMLSpanElement>(null)
  const words = React.useRef<HTMLSpanElement>(null)
  const back = React.useRef<HTMLSpanElement>(null)
  const { run, mask, behind, streak } = useWipe()
  const finish = React.useEffectEvent(done)

  React.useLayoutEffect(() => {
    if (!box.current || !words.current) return
    // Too long for the field, it looks as it does there (placeholder-slide.tsx)
    const hint = back.current
    if (hint && !lines) hint.toggleAttribute("data-placeholder-slides", hint.scrollWidth > hint.clientWidth)
    const end = Math.max(words.current.offsetWidth - (lines ? 0 : scroll), hint?.offsetWidth ?? 0)
    const moving = run(Math.min(end, box.current.offsetWidth) + 6, () => finish())
    return () => moving.stop()
  }, [run, scroll, lines])

  return (
    <span ref={box} aria-hidden className={cn("pointer-events-none absolute inset-y-0 flex items-center", className)} style={place}>
      <motion.span className={cn("flex h-full w-full overflow-hidden", !lines && "items-center")} style={mask}>
        <span
          ref={words}
          className={lines ? "h-fit max-w-full whitespace-pre-wrap wrap-break-word" : "flex shrink-0 items-center gap-1.5 whitespace-pre"}
          style={lines ? { marginTop: -scroll } : { marginLeft: -scroll }}
        >
          {children}
        </span>
      </motion.span>
      {placeholder?.trim() && (
        <motion.span className={cn("absolute inset-0 flex overflow-hidden text-zinc-400", !lines && "items-center")} style={behind}>
          <span ref={back} className={lines ? "h-fit max-w-full whitespace-pre-wrap wrap-break-word" : "max-w-full truncate"}>
            {placeholder}
          </span>
        </motion.span>
      )}
      <Streak style={streak} className={lines ? "h-full" : undefined} />
    </span>
  )
}

/** Inside `AnimatePresence`: springs in, and is wiped off when it goes. The others close up after that */
export function WipeAway({
  as = "span",
  className,
  inner,
  tag,
  still,
  children,
}: {
  as?: "span" | "li"
  className?: string
  /** The look of it, which is wiped with the rest */
  inner?: string
  /** Tells its menu which one it is */
  tag?: string
  /** Something else moves it to its place */
  still?: boolean
  children: React.ReactNode
}) {
  const reduce = useReducedMotion()
  const [here, gone] = usePresence()
  const box = React.useRef<HTMLElement>(null)
  const { run, mask, streak } = useWipe()

  React.useLayoutEffect(() => {
    if (here) return
    // Not at once: AnimatePresence only hears of it after its own layout effect
    if (reduce || !box.current) return queueMicrotask(() => gone?.())
    const moving = run(box.current.offsetWidth, () => gone?.())
    return () => moving.stop()
  }, [here, gone, reduce, run])

  return (
    <Moving
      as={as}
      ref={box}
      data-tag={tag}
      layout={reduce || still ? false : "position"}
      initial={{ opacity: 0, scale: reduce ? 1 : 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={reduce ? { duration: 0 } : { ...SPRING, opacity: { duration: 0.12 } }}
      // On its way out it is only a picture
      inert={!here}
      className={cn("relative flex min-w-0 max-w-full items-center", className)}
    >
      <motion.span className={cn("flex min-w-0 max-w-full items-center", inner)} style={here ? undefined : mask}>
        {children}
      </motion.span>
      {!here && <Streak style={streak} className="h-full max-h-8" />}
    </Moving>
  )
}
