"use client"

import * as React from "react"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { useSmallScreen } from "@/hooks/use-small-screen"
import { cn } from "@/lib/utils"

/**
 * A dialog in the middle of the screen, or on a phone a sheet at the bottom,
 * near the thumb. Its content scrolls under the title.
 */
export function Popup({
  open: openProp,
  onOpenChange,
  trigger,
  title,
  description,
  className,
  children,
}: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** The button that opens it, unless `open` is given */
  trigger?: React.ReactElement
  title: React.ReactNode
  description?: React.ReactNode
  /** For the dialog, such as another width */
  className?: string
  children: React.ReactNode
}) {
  const small = useSmallScreen()
  const [inner, setInner] = React.useState(false)
  const state = {
    open: openProp ?? inner,
    onOpenChange: (next: boolean) => {
      if (openProp === undefined) setInner(next)
      onOpenChange?.(next)
    },
  }
  // A phone turned while it is open keeps the sheet, with what was typed in it
  const [sheet, setSheet] = React.useState(small)
  if (!state.open && sheet !== small) setSheet(small)
  const from = React.useRef<Element | null>(null)
  // Not in the first field, which would bring up a keyboard
  const onOpenAutoFocus = (event: Event) => {
    from.current = document.activeElement
    event.preventDefault()
    ;(event.target as HTMLElement).focus({ preventScroll: true })
  }

  // Radix gives the focus back to the trigger, and without one to nothing
  const onCloseAutoFocus = trigger
    ? undefined
    : (event: Event) => {
        event.preventDefault()
        if (from.current instanceof HTMLElement) from.current.focus({ preventScroll: true })
      }

  if (sheet) {
    return (
      <Sheet {...state}>
        {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
        <SheetContent title={title} description={description} onOpenAutoFocus={onOpenAutoFocus} onCloseAutoFocus={onCloseAutoFocus}>
          {children}
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Dialog {...state}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      {/* Only the content scrolls, so the edge, the title and the close button stay put */}
      <DialogContent
        scrolls={false}
        className={cn("grid-rows-[auto_minmax(0,1fr)] pb-0", className)}
        onOpenAutoFocus={onOpenAutoFocus}
        onCloseAutoFocus={onCloseAutoFocus}
        {...(!description && { "aria-describedby": undefined })}
      >
        <DialogHeader>
          <DialogTitle className="pr-8">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {/* With room above for the edge around what comes first, which is drawn outside it and would be cut off */}
        <div className="-mx-6 -mt-1 min-w-0 pt-1 overflow-x-hidden overflow-y-auto overscroll-contain px-6 pb-6">{children}</div>
      </DialogContent>
    </Dialog>
  )
}
