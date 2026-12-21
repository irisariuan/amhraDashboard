"use client"

import * as React from "react"
import * as HoverCardPrimitive from "@radix-ui/react-hover-card"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"

import { Moving } from "@/components/shared/motion-blur"
import { cn } from "@/lib/utils"
import { SPRING } from "@/components/shared/slide-highlight"

// Whether the card is open, so it can stay on screen while it animates out.
// Pointing back at it mid-way turns the same spring around.
const OpenContext = React.createContext(false)

function HoverCard({
  open: openProp,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Root>) {
  const [inner, setInner] = React.useState(defaultOpen ?? false)
  const open = openProp ?? inner
  const change = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) setInner(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange]
  )
  return (
    <OpenContext.Provider value={open}>
      <HoverCardPrimitive.Root open={open} onOpenChange={change} {...props} />
    </OpenContext.Provider>
  )
}

const HoverCardTrigger = HoverCardPrimitive.Trigger

const HoverCardContent = React.forwardRef<
  React.ElementRef<typeof HoverCardPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof HoverCardPrimitive.Content>
>(({ className, align = "center", sideOffset = 6, children, ...props }, ref) => {
  const open = React.useContext(OpenContext)
  const reduce = useReducedMotion()
  return (
    <AnimatePresence>
      {open && (
        <HoverCardPrimitive.Portal forceMount>
          <HoverCardPrimitive.Content
            ref={ref}
            align={align}
            sideOffset={sideOffset}
            forceMount
            asChild
            {...props}
          >
            <Moving
              className={cn(
                "z-50 w-64 origin-(--radix-hover-card-content-transform-origin) rounded-xl amhra-ring bg-zinc-950/95 p-4 text-zinc-100 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.8),0_0_40px_-18px_rgba(163,92,255,0.45)] backdrop-blur-md outline-hidden [--amhra-ring-opacity:0.5]",
                className
              )}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={reduce ? { duration: 0 } : { default: SPRING, opacity: { duration: 0.12 } }}
            >
              {children}
            </Moving>
          </HoverCardPrimitive.Content>
        </HoverCardPrimitive.Portal>
      )}
    </AnimatePresence>
  )
})
HoverCardContent.displayName = HoverCardPrimitive.Content.displayName

export { HoverCard, HoverCardTrigger, HoverCardContent }
