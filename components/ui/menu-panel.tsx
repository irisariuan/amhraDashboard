"use client"

import * as React from "react"
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion"

import { SlideHighlight, SPRING } from "@/components/shared/slide-highlight"
import { useOnScreen } from "@/hooks/use-on-screen"
import { useNoScroll } from "@/hooks/use-slide-pick"
import { cn } from "@/lib/utils"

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

  // Keeps the option the keys are on in view, without moving the page
  React.useLayoutEffect(() => {
    const box = scroller.current
    if (!open || !activeId || !box) return
    const option = box.querySelector<HTMLElement>(`[id="${CSS.escape(activeId)}"]`)
    if (!option) return
    const top = option.offsetTop - 4
    const bottom = option.offsetTop + option.offsetHeight + 4
    if (top < box.scrollTop) box.scrollTop = top
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight
  }, [open, activeId])

  // A press anywhere else closes it, and still does what it does there
  const close = React.useEffectEvent(onClose)
  React.useEffect(() => {
    if (!open) return
    const press = (event: PointerEvent) => {
      const on = event.target as Node
      if (!panel.current?.contains(on) && !anchor.current?.contains(on)) close()
    }
    document.addEventListener("pointerdown", press, true)
    return () => document.removeEventListener("pointerdown", press, true)
  }, [open, panel, anchor])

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
        "fixed inset-auto z-50 m-0 min-w-[8rem] flex-col overflow-hidden rounded-xl amhra-ring bg-zinc-950/95 p-0 text-zinc-100 shadow-[0_12px_40px_-12px_var(--amhra-shade),0_0_40px_-18px_rgba(92,225,255,0.4)] outline-hidden backdrop-blur-md [--amhra-ring-opacity:0.5]",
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
    </motion.div>
  )
}

/** One line in a menu; its `value` goes in `data-value` */
export const MENU_LINE =
  "relative z-10 flex w-full cursor-default select-none items-center rounded-lg py-2 pl-8 pr-2 text-sm text-zinc-300 transition-colors data-highlighted:text-ink aria-selected:text-ink aria-disabled:pointer-events-none aria-disabled:opacity-50"
