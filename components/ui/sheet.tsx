"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { AnimatePresence, animate, motion, useMotionValue, usePresence, useReducedMotion, useTransform } from "framer-motion"

import { useT } from "@/components/i18n/i18n-provider"
import { SOFT_SPRING } from "@/components/shared/slide-highlight"
import { fitIphone } from "@/lib/iphone"
import { cn } from "@/lib/utils"
import { watchScreen } from "@/lib/visible-screen"

/*
  A sheet that comes up from the bottom of the screen. Pull it down by its top,
  or by its content when that is scrolled to the start, to put it away. On an
  iPhone that can draw the curve of its screen's corners it floats inside them
  (app/amhra-ui.css); elsewhere it stands at the bottom.
*/

// Let go this fast (px/s) downwards, or pulled past this share of its height, it closes
const FLING = 400
const FAR = 0.3
// Pulled up it gives way a little, never more than this (px)
const STRETCH = 60

const OpenContext = React.createContext(false)

export function Sheet({
  open: openProp,
  defaultOpen,
  onOpenChange,
  children,
}: {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  children: React.ReactNode
}) {
  const [inner, setInner] = React.useState(defaultOpen ?? false)
  const open = openProp ?? inner
  return (
    <OpenContext.Provider value={open}>
      <DialogPrimitive.Root
        open={open}
        onOpenChange={(next) => {
          if (openProp === undefined) setInner(next)
          onOpenChange?.(next)
        }}
      >
        {children}
      </DialogPrimitive.Root>
    </OpenContext.Provider>
  )
}

export const SheetTrigger = DialogPrimitive.Trigger
export const SheetClose = DialogPrimitive.Close

export function SheetContent({
  title,
  description,
  onOpenAutoFocus,
  onCloseAutoFocus,
  className,
  children,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  onOpenAutoFocus?: (event: Event) => void
  onCloseAutoFocus?: (event: Event) => void
  className?: string
  children: React.ReactNode
}) {
  const open = React.useContext(OpenContext)
  return (
    <AnimatePresence>
      {open && (
        <DialogPrimitive.Portal forceMount>
          <Panel title={title} description={description} onOpenAutoFocus={onOpenAutoFocus} onCloseAutoFocus={onCloseAutoFocus} className={className}>
            {children}
          </Panel>
        </DialogPrimitive.Portal>
      )}
    </AnimatePresence>
  )
}

function Panel({ title, description, onOpenAutoFocus, onCloseAutoFocus, className, children }: React.ComponentProps<typeof SheetContent>) {
  const t = useT()
  const reduce = useReducedMotion()
  const [here, gone] = usePresence()
  const panel = React.useRef<HTMLDivElement>(null)
  const body = React.useRef<HTMLDivElement>(null)
  const closer = React.useRef<HTMLButtonElement>(null)
  // How far below its place it is. Out of sight until it has been measured
  const y = useMotionValue(5000)
  const height = React.useRef(0)
  const dim = useTransform(y, (at) => 1 - Math.min(Math.max(at / (height.current || 1), 0), 1))
  const speed = React.useRef(0)

  React.useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    fitIphone()
    // With the gap below it, if it floats
    height.current = el.offsetHeight + Math.max(parseFloat(getComputedStyle(el).getPropertyValue("--screen-gap")) || 0, 0)
    if (y.get() > height.current) y.set(height.current)
    const to = here ? 0 : height.current
    if (reduce) {
      y.set(to)
      // Not at once: AnimatePresence only hears of it after its own layout effect
      if (!here) queueMicrotask(() => gone?.())
      return
    }
    // Goes on at the pace it was let go at
    const moving = animate(y, to, { ...SOFT_SPRING, velocity: speed.current, restDelta: 0.5 })
    speed.current = 0
    if (!here) void moving.then(() => gone?.())
    return () => moving.stop()
  }, [here, gone, reduce, y])

  React.useEffect(() => watchScreen(() => {}), [])

  // Pulling. Told apart from scrolling by hand, as only the content's start pulls
  React.useEffect(() => {
    const el = panel.current
    // On its way out it can no longer be caught: the dialog counts as closed already
    if (!el || !here) return
    let start: { x: number; y: number; from: number; free: boolean } | null = null
    let pulling = false
    let last = { y: 0, at: 0 }

    const begin = (x: number, at: number, target: EventTarget | null) => {
      const inside = body.current?.contains(target as Node)
      // A slider or a field in the sheet is not to be pulled by
      if ((target as Element | null)?.closest?.("input, textarea, [role=slider], [data-no-pull]")) return
      start = { x, y: at, from: y.get(), free: !inside }
      pulling = false
      last = { y: at, at: performance.now() }
      speed.current = 0
    }
    /** True once it pulls the sheet */
    const move = (x: number, at: number) => {
      if (!start) return false
      const down = at - start.y
      if (!pulling) {
        if (Math.hypot(x - start.x, down) < 6) return false
        const ok = Math.abs(down) > Math.abs(x - start.x) && (start.free || (down > 0 && (body.current?.scrollTop ?? 0) <= 0))
        if (!ok) {
          start = null
          return false
        }
        pulling = true
        y.stop()
        start.y = at
        start.from = y.get()
      }
      const to = start.from + at - start.y
      y.set(to < 0 ? -STRETCH * (1 - 1 / ((-to * 0.55) / STRETCH + 1)) : to)
      const now = performance.now()
      if (now > last.at) speed.current = speed.current * 0.3 + (((at - last.y) * 1000) / (now - last.at)) * 0.7
      last = { y: at, at: now }
      return true
    }
    const end = () => {
      if (!pulling) return (start = null)
      start = null
      pulling = false
      if (performance.now() - last.at > 80) speed.current = 0
      const closes = speed.current > FLING || (speed.current > -FLING && y.get() > height.current * FAR)
      if (closes) return closer.current?.click()
      if (reduce) return y.set(0)
      animate(y, 0, { ...SOFT_SPRING, velocity: speed.current })
      speed.current = 0
    }

    const touchStart = (event: TouchEvent) =>
      event.touches.length === 1 ? begin(event.touches[0].clientX, event.touches[0].clientY, event.target) : end()
    const touchMove = (event: TouchEvent) => {
      if (move(event.touches[0].clientX, event.touches[0].clientY) && event.cancelable) event.preventDefault()
    }
    // A mouse pulls by the top only; in the content it selects text
    const press = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0 || body.current?.contains(event.target as Node)) return
      begin(event.clientX, event.clientY, event.target)
      const drag = (next: PointerEvent) => void move(next.clientX, next.clientY)
      const up = () => {
        window.removeEventListener("pointermove", drag)
        window.removeEventListener("pointerup", up)
        end()
      }
      window.addEventListener("pointermove", drag)
      window.addEventListener("pointerup", up)
    }
    el.addEventListener("touchstart", touchStart, { passive: true })
    el.addEventListener("touchmove", touchMove, { passive: false })
    el.addEventListener("touchend", end)
    el.addEventListener("touchcancel", end)
    el.addEventListener("pointerdown", press)
    return () => {
      el.removeEventListener("touchstart", touchStart)
      el.removeEventListener("touchmove", touchMove)
      el.removeEventListener("touchend", end)
      el.removeEventListener("touchcancel", end)
      el.removeEventListener("pointerdown", press)
    }
  }, [here, reduce, y])

  return (
    <>
      <DialogPrimitive.Overlay forceMount asChild>
        <motion.div style={{ opacity: dim }} className="fixed inset-0 z-50 bg-scrim backdrop-blur-sm" />
      </DialogPrimitive.Overlay>
      <DialogPrimitive.Content
        forceMount
        asChild
        onOpenAutoFocus={onOpenAutoFocus}
        onCloseAutoFocus={onCloseAutoFocus}
        // Without a description Radix would point at one that is not there
        {...(!description && { "aria-describedby": undefined })}
        onPointerDownOutside={(event) => {
          // The menu of a right-click in here is not outside, nor is a toast, with its Retry
          if ((event.detail.originalEvent.target as Element).closest("[data-page-menu], [data-sonner-toast]")) event.preventDefault()
        }}
        onEscapeKeyDown={(event) => {
          // Escape first closes a menu or date picker inside
          if ((event.target as Element).closest?.('[data-own-escape], [popover], [aria-haspopup][aria-expanded="true"], [role="combobox"][aria-expanded="true"]')) event.preventDefault()
        }}
      >
        <motion.div
          ref={panel}
          style={{ y }}
          className={cn(
            "amhra-sheet amhra-ring fixed inset-x-0 bottom-[calc(var(--keyboard,0px)-1px)] z-50 mx-auto flex max-h-[calc(100dvh-var(--keyboard,0px)-var(--keyboard-top,0px)-3rem)] transition-[bottom,max-height] duration-300 ease-out motion-reduce:transition-none w-full max-w-lg flex-col rounded-t-3xl bg-zinc-950 text-zinc-100 shadow-[0_-12px_60px_-20px_rgba(92,225,255,0.35)] outline-hidden [--amhra-ring-opacity:0.45]",
            // More of it below, for when it is pulled up
            "after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[calc(var(--keyboard,0px)+5rem)] after:bg-zinc-950",
            className
          )}
        >
          <div className="shrink-0 cursor-grab touch-none select-none px-5 pb-3 pt-3 active:cursor-grabbing">
            <span aria-hidden className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-ink/20" />
            <DialogPrimitive.Title className="text-base font-semibold">{title}</DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-1 text-sm text-zinc-400">{description}</DialogPrimitive.Description>
            )}
          </div>
          {/* With room above for the edge around what comes first, which is drawn outside it and would be cut off */}
          <div
            ref={body}
            className="amhra-sheet-body -mt-1 min-h-0 pt-1 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)-var(--screen-gap,0px)))]"
          >
            {children}
          </div>
          {/* For screen readers and keyboards, which cannot pull */}
          <DialogPrimitive.Close
            ref={closer}
            data-dialog-close=""
            className="absolute right-3 top-3 rounded-lg px-3 py-1.5 text-sm text-sky-300 opacity-0 focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"
          >
            {t("common.close")}
          </DialogPrimitive.Close>
        </motion.div>
      </DialogPrimitive.Content>
    </>
  )
}
