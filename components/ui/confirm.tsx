"use client"

import * as React from "react"

import { useT } from "@/components/i18n/i18n-provider"
import { Button, type ButtonProps } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

interface Question {
  title: React.ReactNode
  body?: React.ReactNode
  /** What the button that goes ahead says */
  label: string
  /** Red, for what cannot be taken back */
  danger?: boolean
}

function Ask({ title, body, label, danger, onYes, asked }: Question & { onYes: () => void; asked?: boolean }) {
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
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{t("common.cancel")}</Button>
        </DialogClose>
        <DialogClose asChild>
          <Button variant={danger ? "destructive" : "default"} onClick={onYes}>
            {label}
          </Button>
        </DialogClose>
      </DialogFooter>
    </DialogContent>
  )
}

/** A button that asks first */
export function ConfirmButton({
  label,
  title,
  body,
  variant = "default",
  onConfirm,
  ...props
}: Omit<ButtonProps, "title" | "children"> & { label: string; title: string; body: string; onConfirm: () => void }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant={variant} size="sm" {...props}>
          {label}
        </Button>
      </DialogTrigger>
      <Ask title={title} body={body} label={label} danger={variant === "destructive"} onYes={onConfirm} />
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
      {question && <Ask {...question} asked onYes={question.yes} />}
    </Dialog>
  )
  return { ask, box }
}
