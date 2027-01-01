"use client"

import * as React from "react"
import { animate, motion, useReducedMotion, type HTMLMotionProps } from "framer-motion"
import { ChevronDown, ChevronUp } from "lucide-react"

import { SlideHighlight, SPRING } from "@/components/shared/slide-highlight"
import { useOnScreen } from "@/hooks/use-on-screen"
import { useNoScroll } from "@/hooks/use-slide-pick"
import { cn } from "@/lib/utils"

// Height (px) of the arrows at the ends of a menu that scrolls
const ARROW = 28
// How fast (px/s) an arrow scrolls while the pointer rests on it: at first, and after a moment
const SLOW = 160
const QUICK = 560
// This near the end (px), a menu asks for more options
const NEAR_END = 96

/**
 * An arrow over the top or bottom of a menu, there while more options are that
 * way. Resting on it or holding it scrolls on; a click goes on by a page.
 */
function ScrollArrow({
  way,
  scroller,
  shown,
  onEnter,
}: {
  way: 1 | -1
  scroller: React.RefObject<HTMLElement | null>
  shown: boolean
  /** The mouse came onto it, and so left the options */
  onEnter: (event: React.PointerEvent<HTMLDivElement>) => void
}) {
  const reduce = useReducedMotion()
  const moving = React.useRef<{ stop: () => void }>(undefined)
  const stop = () => moving.current?.stop()
  React.useEffect(() => () => moving.current?.stop(), [])

  function run() {
    stop()
    const el = scroller.current
    if (!el) return
    let last = performance.now()
    const begun = last
    // Kept here, as `scrollTop` may round
    let at = el.scrollTop
    let frame = 0
    const step = (now: number) => {
      // The first frame may have begun before the pointer came
      const passed = Math.min(Math.max(now - last, 0), 50) / 1000
      last = now
      at += way * (SLOW + (QUICK - SLOW) * Math.min(Math.max(now - begun, 0) / 900, 1)) * passed
      el.scrollTo(0, at)
      if (way > 0 ? at < el.scrollHeight - el.clientHeight : at > 0) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    moving.current = { stop: () => cancelAnimationFrame(frame) }
  }
  function page() {
    stop()
    const el = scroller.current
    if (!el) return
    const most = el.scrollHeight - el.clientHeight
    const to = Math.min(Math.max(el.scrollTop + way * (el.clientHeight - ARROW * 2), 0), most)
    if (reduce) el.scrollTo(0, to)
    else moving.current = animate(el.scrollTop, to, { type: "spring", visualDuration: 0.25, bounce: 0, onUpdate: (at) => el.scrollTo(0, at) })
  }

  const pressed = React.useRef(0)
  const Icon = way > 0 ? ChevronDown : ChevronUp
  return (
    <div
      // The keys reach every option without it
      aria-hidden
      data-menu-arrow={way > 0 ? "down" : "up"}
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return
        onEnter(event)
        run()
      }}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onPointerDown={(event) => {
        // Not a slide over the options
        event.stopPropagation()
        pressed.current = performance.now()
        if (event.pointerType !== "mouse") run()
      }}
      onPointerUp={(event) => event.pointerType !== "mouse" && stop()}
      onClick={(event) => {
        event.stopPropagation()
        // A finger that held it has scrolled already
        if (performance.now() - pressed.current < 300) page()
      }}
      onContextMenu={(event) => event.preventDefault()}
      style={{ height: ARROW }}
      className={cn(
        "group/arrow absolute inset-x-px z-20 flex touch-none select-none items-center justify-center text-zinc-400 transition-[opacity,color] duration-150 hover:text-ink",
        way > 0
          ? "bottom-px rounded-b-[calc(var(--radius-xl)-1px)] bg-linear-to-t from-zinc-950 from-45% to-transparent"
          : "top-px rounded-t-[calc(var(--radius-xl)-1px)] bg-linear-to-b from-zinc-950 from-45% to-transparent",
        !shown && "pointer-events-none opacity-0"
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 transition-[translate] duration-200 motion-reduce:transition-none",
          way > 0 ? "group-hover/arrow:translate-y-0.5" : "group-hover/arrow:-translate-y-0.5"
        )}
      />
    </div>
  )
}

/** The click that comes from the press going on now does nothing */
function holdBackClick() {
  const stop = new AbortController()
  const { signal } = stop
  const click = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    stop.abort()
  }
  window.addEventListener("click", click, { capture: true, signal })
  // Scrolled or held, there is none; one that comes does so right after
  window.addEventListener("pointercancel", () => stop.abort(), { signal })
  window.addEventListener("pointerup", () => setTimeout(() => stop.abort(), 60), { signal })
}

/**
 * The popup of a menu, with the lighter background that glides to the option
 * marked `data-highlighted`. The page behind keeps scrolling and working.
 */
export function MenuPanel({
  open,
  anchor,
  panel,
  onClose,
  slidingRef,
  activeId,
  wide = "least",
  end,
  alone,
  onNearEnd,
  className,
  children,
  ...props
}: Omit<HTMLMotionProps<"div">, "ref" | "children"> & {
  open: boolean
  anchor: React.RefObject<HTMLElement | null>
  panel: React.RefObject<HTMLDivElement | null>
  /** A press outside of it and its anchor */
  onClose: () => void
  /** From `useSlidePick` */
  slidingRef: React.RefObject<boolean>
  /** The id of the option the keys are on, which is kept in view */
  activeId?: string
  wide?: "same" | "least"
  /** Line up with the right edge of the anchor */
  end?: boolean
  /** A tap that closes it does nothing else; there is little room beside it on a phone */
  alone?: boolean
  /** Scrolled near its end, or too short to scroll, and again on each change there: time to load more */
  onNearEnd?: () => void
  children: React.ReactNode
}) {
  const scroller = React.useRef<HTMLDivElement>(null)
  useOnScreen({ open, anchor, popup: panel, clear: true, wide, end, tallest: 384 })
  useNoScroll(panel, slidingRef)

  // On the page from opening until it has shrunk away again. Left to CSS,
  // Safari takes a closing popover away at once
  const reduce = useReducedMotion()
  const [shown, setShown] = React.useState(false)
  if (open && !shown) setShown(true)
  function rest() {
    if (open) return
    if (panel.current?.matches(":popover-open")) panel.current.hidePopover()
    setShown(false)
  }

  // Which ways there is more to scroll to
  const [more, setMore] = React.useState({ up: false, down: false })
  const nearEnd = React.useEffectEvent(() => onNearEnd?.())
  React.useEffect(() => {
    const box = scroller.current
    if (!open || !box) return
    const look = () => {
      const up = box.scrollTop > 1
      const down = box.scrollTop + box.clientHeight < box.scrollHeight - 1
      setMore((now) => (now.up === up && now.down === down ? now : { up, down }))
      // Without a height it is not on the page yet
      if (box.clientHeight > 0 && box.scrollTop + box.clientHeight > box.scrollHeight - NEAR_END) nearEnd()
    }
    const sizes = new ResizeObserver(look)
    sizes.observe(box)
    // A search changes the options but maybe not the size
    const changes = new MutationObserver(look)
    changes.observe(box, { childList: true, subtree: true })
    box.addEventListener("scroll", look, { passive: true })
    return () => {
      sizes.disconnect()
      changes.disconnect()
      box.removeEventListener("scroll", look)
    }
  }, [open])

  // Whether the pointer chose the option last. That one is already seen; bringing
  // it further into view would move the menu away under the pointer
  const pointed = React.useRef(false)
  React.useEffect(() => {
    if (!open) return
    const point = () => {
      pointed.current = true
    }
    const key = () => {
      pointed.current = false
    }
    document.addEventListener("pointermove", point, true)
    document.addEventListener("keydown", key, true)
    return () => {
      key()
      document.removeEventListener("pointermove", point, true)
      document.removeEventListener("keydown", key, true)
    }
  }, [open])

  // Keeps the option the keys are on in view, clear of the arrows, without moving the page
  React.useLayoutEffect(() => {
    const box = scroller.current
    if (!open || !activeId || !box || pointed.current) return
    const option = box.querySelector<HTMLElement>(`[id="${CSS.escape(activeId)}"]`)
    if (!option) return
    const top = option.offsetTop - 4 - ARROW
    const bottom = option.offsetTop + option.offsetHeight + 4 + ARROW
    if (top < box.scrollTop) box.scrollTop = top
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight
  }, [open, activeId])

  // A press anywhere else closes it, and still does what it does there, unless `alone`
  const close = React.useEffectEvent(onClose)
  React.useEffect(() => {
    if (!open) return
    const press = (event: PointerEvent) => {
      const on = event.target as Node
      if (panel.current?.contains(on) || anchor.current?.contains(on)) return
      close()
      if (!alone || event.pointerType !== "touch") return
      // Sliders, + and - act on the press itself, and held it would open a menu there
      event.stopPropagation()
      event.preventDefault()
      holdBackClick()
    }
    document.addEventListener("pointerdown", press, true)
    return () => document.removeEventListener("pointerdown", press, true)
  }, [open, panel, anchor, alone])

  return (
    <motion.div
      // Keeps the focus where it is
      onMouseDown={(event) => event.preventDefault()}
      {...props}
      ref={panel}
      popover="manual"
      initial={false}
      // Out of its button and back into it. As one `transform`, it runs on the graphics chip
      animate={{ opacity: open ? 1 : 0, transform: open || reduce ? "scale(1, 1)" : "scale(0.92, 0.7)" }}
      transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: open ? 0.12 : 0.16 } }}
      onAnimationComplete={rest}
      className={cn(
        "fixed inset-auto z-50 m-0 min-w-[8rem] flex-col overflow-clip rounded-xl amhra-ring bg-zinc-950/95 p-0 text-zinc-100 shadow-[0_12px_40px_-12px_var(--amhra-shade),0_0_40px_-18px_rgba(92,225,255,0.4)] outline-hidden backdrop-blur-md [--amhra-ring-opacity:0.5]",
        "will-change-transform open:flex",
        !open && "pointer-events-none",
        className
      )}
    >
      <div ref={scroller} role="presentation" className="relative min-h-0 overflow-y-auto overscroll-contain p-1">
        {/* The lighter background glides to the option under the pointer or keys */}
        {shown && <SlideHighlight selector="[data-highlighted]" />}
        {children}
      </div>
      {([-1, 1] as const).map((way) => (
        <ScrollArrow key={way} way={way} scroller={scroller} shown={open && (way > 0 ? more.down : more.up)} onEnter={(event) => props.onPointerLeave?.(event)} />
      ))}
    </motion.div>
  )
}

/** One line in a menu; its `value` goes in `data-value` */
export const MENU_LINE =
  "relative z-10 flex w-full cursor-default select-none items-center rounded-lg py-2 pl-8 pr-2 text-sm text-zinc-300 transition-colors data-highlighted:text-ink aria-selected:text-ink aria-disabled:pointer-events-none aria-disabled:opacity-50"
