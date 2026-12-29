"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { useT } from "@/components/i18n/i18n-provider"

import { Moving } from "@/components/shared/motion-blur"
import { cn } from "@/lib/utils"
import { watchScreen } from "@/lib/visible-screen"
import { SPRING } from "@/components/shared/slide-highlight"

// Whether the dialog is open, so its content can stay on screen while it
// animates out. Opening again mid-way turns the same spring around.
const OpenContext = React.createContext(false)

function Dialog({
  open: openProp,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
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
      <DialogPrimitive.Root open={open} onOpenChange={change} {...props} />
    </OpenContext.Provider>
  )
}

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

function CloseLabel() {
  return <span className="sr-only">{useT()("common.close")}</span>
}

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-scrim backdrop-blur-sm",
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    /** Whether all of it scrolls as one. Not for content with a part of its own that does */
    scrolls?: boolean
  }
>(({ className, children, scrolls = true, onEscapeKeyDown, ...props }, ref) => {
  const open = React.useContext(OpenContext)
  const reduce = useReducedMotion()
  React.useEffect(() => watchScreen(() => {}), [])
  const spring = reduce ? { duration: 0 } : SPRING
  return (
    <AnimatePresence>
      {open && (
        <DialogPortal forceMount>
          <DialogPrimitive.Overlay forceMount asChild>
            <motion.div
              className="fixed inset-0 z-50 bg-scrim backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={reduce ? { duration: 0 } : { duration: 0.18 }}
            />
          </DialogPrimitive.Overlay>
          <DialogPrimitive.Content
            forceMount
            asChild
            ref={ref}
            onPointerDownOutside={(event) => {
              // The menu of a right-click in here is not outside, nor is a toast, with its Retry
              if ((event.detail.originalEvent.target as Element).closest("[data-page-menu], [data-sonner-toast]")) event.preventDefault()
            }}
            onEscapeKeyDown={(event) => {
              // Escape first closes a menu or date picker inside
              const from = event.target as Element
              if (from.closest?.('[data-own-escape], [popover], [aria-haspopup][aria-expanded="true"], [role="combobox"][aria-expanded="true"]')) event.preventDefault()
              onEscapeKeyDown?.(event)
            }}
            {...props}
          >
            <Moving
              className={cn(
                "fixed left-[50%] top-[calc((100%+var(--keyboard-top,0px)-var(--keyboard,0px))/2)] z-50 grid transition-[top,max-height] duration-300 ease-out motion-reduce:transition-none max-h-[calc(100dvh-var(--keyboard,0px)-var(--keyboard-top,0px)-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-clip rounded-2xl translate-x-[-50%] translate-y-[-50%] amhra-ring bg-zinc-950/95 text-zinc-100 shadow-[0_0_60px_-20px_rgba(92,225,255,0.35),0_0_80px_-30px_rgba(163,92,255,0.45)] [--amhra-ring-opacity:0.55]",
                scrolls ? "grid-rows-[minmax(0,1fr)]" : "gap-4 p-6",
                className
              )}
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 4 }}
              transition={{ default: spring, opacity: reduce ? { duration: 0 } : { duration: 0.15 } }}
            >
              {/* The box itself never scrolls: its ring reaches 1px past it, which would count as more to scroll to */}
              {scrolls ? (
                <div className="grid min-w-0 gap-4 overflow-x-hidden overflow-y-auto overscroll-contain p-6">{children}</div>
              ) : (
                children
              )}
              <DialogPrimitive.Close data-dialog-close="" className="amhra-icon-button absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-lg text-zinc-400 transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:pointer-events-none">
                <X className="h-4 w-4" />
                <CloseLabel />
              </DialogPrimitive.Close>
            </Moving>
          </DialogPrimitive.Content>
        </DialogPortal>
      )}
    </AnimatePresence>
  )
})
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 text-center sm:text-left",
      className
    )}
    {...props}
  />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
      className
    )}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold leading-none tracking-tight",
      className
    )}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-zinc-400", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
