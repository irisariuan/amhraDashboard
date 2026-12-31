"use client"

import * as React from "react"
import * as HoverCardPrimitive from "@radix-ui/react-hover-card"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"

import { Moving } from "@/components/shared/motion-blur"
import { SCREEN_GAP } from "@/hooks/use-on-screen"
import { screenInsets } from "@/lib/visible-screen"
import { cn } from "@/lib/utils"
import { SPRING } from "@/components/shared/slide-highlight"

// Whether the card is open, so it can stay on screen while it animates out.
// Pointing back at it mid-way turns the same spring around.
const OpenContext = React.createContext(false)
// For a finger, which cannot hover: a tap opens the card, or closes it
const TapContext = React.createContext<{ touched: () => void; set: (open: boolean) => void; click: boolean } | null>(null)
/** For a card that ignores hover and focus */
const ignore = (event: React.SyntheticEvent) => event.preventDefault()
// Phones report a tap as hover and focus too, for a moment (ms)
const ECHO = 1000

function HoverCard({
  open: openProp,
  defaultOpen,
  onOpenChange,
  click = false,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Root> & {
  /** Opened by a click, not by hover, and there until a press elsewhere or Escape */
  click?: boolean
}) {
  const [inner, setInner] = React.useState(defaultOpen ?? false)
  const open = openProp ?? inner
  const change = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) setInner(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange]
  )
  const touchedRef = React.useRef(-Infinity)
  const tap = React.useMemo(() => ({ touched: () => void (touchedRef.current = performance.now()), set: change, click }), [change, click])
  return (
    <OpenContext.Provider value={open}>
      <TapContext.Provider value={tap}>
        <HoverCardPrimitive.Root
          open={open}
          onOpenChange={(next) => {
            if (!next || performance.now() - touchedRef.current > ECHO) change(next)
          }}
          {...props}
        />
      </TapContext.Provider>
    </OpenContext.Provider>
  )
}

/** On a phone a tap shows the card instead of following a link, so give the card that link too */
function HoverCardTrigger({
  onPointerDown,
  onClick,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Trigger>) {
  const open = React.useContext(OpenContext)
  const tap = React.useContext(TapContext)
  // Whether the card was open as the finger came down, which itself may close it
  const before = React.useRef<boolean | null>(null)
  return (
    <HoverCardPrimitive.Trigger
      onPointerDown={(event) => {
        onPointerDown?.(event)
        const touch = event.pointerType === "touch"
        before.current = touch || tap?.click ? open : null
        if (touch) tap?.touched()
      }}
      onClick={(event) => {
        onClick?.(event)
        // A click without a press comes from the keyboard
        const was = tap?.click && event.detail === 0 ? open : before.current
        before.current = null
        if (was === null || event.defaultPrevented) return
        event.preventDefault()
        tap?.touched()
        tap?.set(!was)
      }}
      {...(tap?.click && { "aria-expanded": open, onPointerEnter: ignore, onPointerLeave: ignore, onFocus: ignore, onBlur: ignore })}
      {...props}
    />
  )
}

/** What a card keeps free on each side of the window */
function cardRoom() {
  const { top, right, bottom, left } = screenInsets()
  return { top: top + SCREEN_GAP, right: right + SCREEN_GAP, bottom: bottom + SCREEN_GAP, left: left + SCREEN_GAP }
}

const HoverCardContent = React.forwardRef<
  React.ElementRef<typeof HoverCardPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof HoverCardPrimitive.Content>
>(({ className, align = "center", sideOffset = 6, collisionPadding, children, ...props }, ref) => {
  const open = React.useContext(OpenContext)
  const click = React.useContext(TapContext)?.click
  const reduce = useReducedMotion()
  const room = React.useMemo(() => (open ? cardRoom() : undefined), [open])
  return (
    <AnimatePresence>
      {open && (
        <HoverCardPrimitive.Portal forceMount>
          <HoverCardPrimitive.Content
            ref={ref}
            align={align}
            sideOffset={sideOffset}
            collisionPadding={collisionPadding ?? room}
            forceMount
            asChild
            {...(click && { onPointerEnter: ignore, onPointerLeave: ignore })}
            {...props}
          >
            <Moving
              className={cn(
                "z-50 flex max-h-(--radix-hover-card-content-available-height) w-64 max-w-(--radix-hover-card-content-available-width) flex-col origin-(--radix-hover-card-content-transform-origin) rounded-xl amhra-ring bg-zinc-950/95 p-4 text-zinc-100 shadow-[0_12px_40px_-12px_var(--amhra-shade),0_0_40px_-18px_rgba(163,92,255,0.45)] backdrop-blur-md outline-hidden [--amhra-ring-opacity:0.5]",
                className
              )}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={reduce ? { duration: 0 } : { default: SPRING, opacity: { duration: 0.12 } }}
            >
              {/* Scrolls inside, so the edge around the card stays put. With room for the edges of what is in it, which are drawn outside them */}
              <div className="-m-1 min-h-0 p-1 overflow-y-auto overscroll-contain">{children}</div>
            </Moving>
          </HoverCardPrimitive.Content>
        </HoverCardPrimitive.Portal>
      )}
    </AnimatePresence>
  )
})
HoverCardContent.displayName = HoverCardPrimitive.Content.displayName

export { HoverCard, HoverCardTrigger, HoverCardContent }
