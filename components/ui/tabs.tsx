"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"
import { SlideHighlight, SPRING, type Box } from "@/components/shared/slide-highlight"

const Tabs = TabsPrimitive.Root

// How far (px) a press moves before it becomes a drag
const DRAG_START = 5
// How far (px) the highlight can be pulled past the ends at most
const LIMIT = 18
// Livelier than the usual one: it swings a little past the tab and back
const BOUNCE = { ...SPRING, damping: 25 }

/** Follows the finger less and less the further it goes, like Apple's rubber band */
const rubber = (over: number) => Math.sign(over) * (1 - 1 / ((Math.abs(over) * 0.55) / LIMIT + 1)) * LIMIT

/**
 * Lets the highlight be dragged along the tabs, as in an iOS segmented
 * control. It takes the width of the tab it is over, stretches past the
 * ends, and picks the nearest tab when let go. A mouse can start on any tab;
 * a finger on the chosen one, so the others still scroll a long row.
 */
function useTabDrag() {
  const [held, setHeld] = React.useState<Box | null>(null)
  const drag = React.useRef<{ id: number; from: number; offset: number; moved: boolean } | null>(null)
  const under = React.useRef<HTMLElement | null>(null)

  const cover = (tab: HTMLElement | null) => {
    under.current?.removeAttribute("data-under")
    tab?.setAttribute("data-under", "")
    under.current = tab
  }
  const tabsOf = (list: HTMLElement) =>
    Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled])')).map((el) => ({
      el,
      x: el.offsetLeft,
      width: el.offsetWidth,
      middle: el.offsetLeft + el.offsetWidth / 2,
    }))
  // Where the pointer is in the list, scrolled along with it
  const place = (event: React.PointerEvent<HTMLElement>) => {
    const list = event.currentTarget
    return event.clientX - list.getBoundingClientRect().left - list.clientLeft + list.scrollLeft
  }

  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    // The focus ring is for the keyboard; some browsers also show it after a press
    event.currentTarget.setAttribute("data-pressed", "")
    const pressed = (event.target as HTMLElement).closest<HTMLElement>('[role="tab"]')
    if (event.button !== 0 || drag.current || !pressed) return
    if (event.pointerType !== "mouse" && pressed.dataset.state !== "active") return
    const at = place(event)
    drag.current = {
      id: event.pointerId,
      from: at,
      offset: at - (pressed.offsetLeft + pressed.offsetWidth / 2),
      moved: false,
    }
  }
  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const now = drag.current
    if (!now || now.id !== event.pointerId) return
    const at = place(event)
    if (!now.moved) {
      if (Math.abs(at - now.from) < DRAG_START) return
      now.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const tabs = tabsOf(event.currentTarget)
    if (tabs.length === 0) return
    const wanted = at - now.offset
    const middle = Math.min(Math.max(wanted, tabs[0].middle), tabs[tabs.length - 1].middle)
    // Between two tabs its width is between theirs
    const next = Math.max(tabs.findIndex((tab) => tab.middle >= middle), 0)
    const a = tabs[Math.max(next - 1, 0)]
    const b = tabs[next]
    const share = b.middle > a.middle ? (middle - a.middle) / (b.middle - a.middle) : 1
    const over = rubber(wanted - middle)
    const width = a.width + (b.width - a.width) * share + Math.abs(over) * 0.5
    // Pulled past an end it gets longer and thinner, as rubber does
    const thinner = Math.abs(over) * 0.22
    setHeld({
      x: middle + over - width / 2,
      y: b.el.offsetTop + thinner / 2,
      width,
      height: b.el.offsetHeight - thinner,
    })
    cover((share < 0.5 ? a : b).el)
  }
  const end = (event: React.PointerEvent<HTMLElement>, pick: boolean) => {
    const now = drag.current
    if (!now || now.id !== event.pointerId) return
    drag.current = null
    const tab = under.current
    cover(null)
    setHeld(null)
    // Radix picks a tab when it gets the focus
    if (pick && now.moved) tab?.focus({ preventScroll: true })
  }
  return {
    held,
    handlers: {
      onKeyDownCapture: (event: React.KeyboardEvent<HTMLElement>) => event.currentTarget.removeAttribute("data-pressed"),
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: React.PointerEvent<HTMLElement>) => end(event, true),
      onPointerCancel: (event: React.PointerEvent<HTMLElement>) => end(event, false),
      // A touch first belongs to the tab; losing that on the way is no end
      onLostPointerCapture: (event: React.PointerEvent<HTMLElement>) => {
        if (event.target === event.currentTarget) end(event, false)
      },
    },
  }
}

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, children, ...props }, ref) => {
  const { held, handlers } = useTabDrag()
  return (
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        "group/tabs relative inline-flex h-10 select-none items-center justify-center gap-1 rounded-xl border border-white/5 bg-white/[0.03] p-1 text-zinc-400",
        className
      )}
      {...props}
      {...handlers}
    >
      {/* The chosen tab's background glides to the next one, rainbow edge and all */}
      <SlideHighlight
        selector='[role="tab"][data-state="active"]'
        className="amhra-ring bg-zinc-950 shadow-[0_0_18px_-8px_rgba(92,225,255,0.6)] [--amhra-ring-opacity:0.9]"
        held={held}
        spring={BOUNCE}
      />
      {children}
    </TabsPrimitive.List>
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "relative z-10 inline-flex items-center justify-center whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors hover:text-zinc-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:touch-pan-y data-[state=active]:text-white data-[under]:text-white group-data-pressed/tabs:focus-visible:ring-0",
      className
    )}
    {...props}
  />
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/50",
      className
    )}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
