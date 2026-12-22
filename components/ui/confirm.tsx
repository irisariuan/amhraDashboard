"use client"

import * as React from "react"

import { useT } from "@/components/i18n/i18n-provider"
import { cn } from "@/lib/utils"
import { Button, SHORT_BUTTON, ShortLabel, type ButtonProps } from "@/components/ui/button"
import { SlideToUnlock } from "@/components/ui/slide-to-unlock"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

/** So long (ms) an opened bar is seen before the question goes */
const SEEN = 600

interface Question {
  title: React.ReactNode
  body?: React.ReactNode
  /** What the button that goes ahead says */
  label: string
  /** Red, for what cannot be taken back */
  danger?: boolean
  /** For the worst of them: slid open instead of pressed. What the bar says, and then says is done */
  slide?: { label: string; done: string }
}

function Ask({ title, body, label, danger, slide, onYes, close, asked }: Question & { onYes: () => void; close: () => void; asked?: boolean }) {
  const t = useT()
  const from = React.useRef<Element | null>(null)
  return (
    <DialogContent
      {...(!body && { "aria-describedby": undefined })}
      // Radix gives the focus back to the button that opens a dialog, and here there is none
      {...(asked && {
        onOpenAutoFocus: () => {
          from.current = document.activeElement
        },
        onCloseAutoFocus: (event: Event) => {
          event.preventDefault()
          if (from.current instanceof HTMLElement) from.current.focus({ preventScroll: true })
        },
      })}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {body && <DialogDescription>{body}</DialogDescription>}
      </DialogHeader>
      {slide && (
        <SlideToUnlock
          label={slide.label}
          doneLabel={slide.done}
          onUnlock={() => {
            onYes()
            setTimeout(close, SEEN)
          }}
        />
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{t("common.cancel")}</Button>
        </DialogClose>
        {!slide && (
          <DialogClose asChild>
            <Button variant={danger ? "destructive" : "default"} onClick={onYes}>
              {label}
            </Button>
          </DialogClose>
        )}
      </DialogFooter>
    </DialogContent>
  )
}

/** A button that asks first */
export function ConfirmButton({
  label,
  title,
  body,
  slide,
  variant = "default",
  onConfirm,
  icon,
  className,
  ...props
}: Omit<ButtonProps, "title" | "children"> & { label: string; title: string; body: string; slide?: Question["slide"]; onConfirm: () => void; /** Stands alone on small screens, with the label as its tooltip */ icon?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size="sm" aria-label={icon ? label : undefined} className={cn(icon && SHORT_BUTTON, className)} {...props}>
          {icon ? <ShortLabel icon={icon}>{label}</ShortLabel> : label}
        </Button>
      </DialogTrigger>
      <Ask title={title} body={body} label={label} danger={variant === "destructive"} slide={slide} onYes={onConfirm} close={() => setOpen(false)} />
    </Dialog>
  )
}

/**
 * For asking in the middle of something else, in place of the browser's own
 * box: put `box` on the page and call `ask`, whose `yes` runs on going ahead.
 */
export function useConfirm() {
  const [open, setOpen] = React.useState(false)
  const [question, setQuestion] = React.useState<(Question & { yes: () => void }) | null>(null)
  const ask = React.useCallback((next: Question & { yes: () => void }) => {
    setQuestion(next)
    setOpen(true)
  }, [])
  const box = (
    <Dialog open={open} onOpenChange={setOpen}>
      {question && <Ask {...question} asked onYes={question.yes} close={() => setOpen(false)} />}
    </Dialog>
  )
  return { ask, box }
}
