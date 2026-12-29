"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { flushSync } from "react-dom"

import { SOFT_SPRING } from "@/components/shared/slide-highlight"
import { cn } from "@/lib/utils"

/** The words of a section's heading, in the table and on the bar */
export const SECTION = "truncate text-left text-xs font-medium text-zinc-400"
/** The space around them, as high in both */
export const SECTION_PAD = "pt-3 pb-1.5"

interface Heading {
  key: string
  title: string
  /** How far (px) below the first row's top it is */
  top: number
}

const title = {
  enter: (way: number) => (way ? { x: way * 24, opacity: 0 } : { x: 0, opacity: 1 }),
  center: { x: 0, opacity: 1 },
  exit: (way: number) => (way ? { x: way * -24, opacity: 0 } : { opacity: 0, transition: { duration: 0 } }),
}

/**
 * Keeps the heading of the section you are reading in view. It lies over the
 * table: on the first heading at first, then at the top of what scrolls, until
 * the next heading pushes it away. Pages slide past below it, so where a
 * section goes on, its heading stays put.
 *
 * It lies next to the table, in the same `relative` frame, as what scrolls
 * sideways keeps `sticky` from working inside of it. For screen readers the
 * headings in the table are enough.
 */
export function SectionBar({
  table,
  rows,
  way,
  className,
}: {
  /** What the table is in */
  table: React.RefObject<HTMLElement | null>
  /** The rows of this page: other ones, and the headings are looked for again */
  rows: unknown
  /** Which way a page is being turned: 1 to a later one, -1 to an earlier one, 0 for none */
  way: number
  className?: string
}) {
  const reduce = useReducedMotion()
  const frame = React.useRef<HTMLDivElement>(null)
  const bar = React.useRef<HTMLDivElement>(null)
  const headings = React.useRef<Heading[]>([])
  const [now, setNow] = React.useState<Heading>()
  const [stuck, setStuck] = React.useState(false)

  const place = React.useEffectEvent((commit: (change: () => void) => void) => {
    if (!frame.current || !bar.current) return
    const high = bar.current.offsetHeight
    const far = bar.current.getBoundingClientRect().top - frame.current.getBoundingClientRect().top
    const at = headings.current.findLastIndex((one) => one.top <= far + 0.5)
    const next = headings.current.at(at + 1)
    const [heading, above] = [headings.current[at], at >= 0 && far > headings.current[at].top + 0.5]
    if (heading?.key !== now?.key || heading?.title !== now?.title || above !== stuck)
      commit(() => {
        setNow(heading)
        setStuck(above)
      })
    // Pushed away by the next one
    const push = at >= 0 && at + 1 < headings.current.length && next ? Math.min(next.top - far - high, 0) : 0
    bar.current.style.setProperty("--push", `${push}px`)
    // The one it stands for would show through it
    table.current?.querySelectorAll<HTMLElement>("tbody:not([inert]) > tr[data-section]").forEach((row) => row.toggleAttribute("data-under", row.dataset.section === heading?.key))
  })
  const measure = React.useEffectEvent(() => {
    const body = table.current?.querySelector<HTMLElement>("tbody:not([inert])")
    if (!body || !frame.current) return
    frame.current.style.top = `${table.current!.querySelector("thead")?.getBoundingClientRect().height ?? 0}px`
    // Added up, as a row may still be on its way to its place
    let top = 0
    headings.current = []
    for (const row of body.children as HTMLCollectionOf<HTMLElement>) {
      if (row.dataset.section !== undefined) headings.current.push({ key: row.dataset.section, title: row.textContent, top })
      top += row.getBoundingClientRect().height
    }
    place((change) => change())
  })

  React.useLayoutEffect(() => measure(), [rows, way])
  React.useEffect(() => {
    const sizes = new ResizeObserver(() => measure())
    sizes.observe(table.current!.querySelector("table")!)
    // Whatever scrolls around it. Before the next frame, or the words would change too late
    const scrolled = () => place((change) => flushSync(change))
    document.addEventListener("scroll", scrolled, { capture: true, passive: true })
    return () => {
      sizes.disconnect()
      document.removeEventListener("scroll", scrolled, { capture: true })
    }
  }, [table])

  const turned = reduce ? 0 : way
  return (
    <div ref={frame} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
      <div ref={bar} className="sticky top-[var(--sticky-top,0px)]">
        <div
          className={cn(
            "grid translate-y-(--push) border-b",
            stuck ? "pointer-events-auto border-ink/10 bg-page/85 backdrop-blur-md" : "border-transparent",
            SECTION_PAD,
            className,
          )}
        >
          {/* As high without a heading */}
          <span className="invisible text-xs [grid-area:1/1]">&nbsp;</span>
          <AnimatePresence initial={false} custom={turned}>
            {now && (
              <motion.span
                key={now.key}
                custom={turned}
                variants={title}
                initial="enter"
                animate="center"
                exit="exit"
                transition={SOFT_SPRING}
                className={cn(SECTION, "[grid-area:1/1]")}
              >
                {now.title}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
