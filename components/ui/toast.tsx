"use client"

import * as React from "react"
import { toast } from "sonner"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { cn } from "@/lib/utils"

export interface ToastAction {
  /** Said on the toast while it is swiped, and to screen readers */
  label: string
  icon?: React.ReactNode
  /** Red instead of the colours, for what cannot be taken back */
  danger?: boolean
  run: () => void
}

export interface ToastOptions {
  description?: React.ReactNode
  /** How long it stays, in ms */
  duration?: number
  /** What swiping it to the left or the right does. A side without one just swipes it away */
  onLeft?: ToastAction
  onRight?: ToastAction
  /** What a click or tap on it does */
  onPress?: ToastAction
}

type Kind = "message" | "success" | "error" | "info" | "warning"

let made = 0

function show(kind: Kind, message: React.ReactNode, { onLeft, onRight, onPress, ...options }: ToastOptions = {}) {
  const id = `amhra-${++made}`
  // Whatever it does, it has been dealt with then
  const run = (action: ToastAction) => () => {
    toast.dismiss(id)
    action.run()
  }
  toast[kind](
    <>
      {onPress && (
        <button
          type="button"
          data-press
          aria-label={onPress.label}
          onClick={run(onPress)}
          // Not inherited: it lies in the title, which has no round corners
          className="absolute inset-0 cursor-pointer rounded-xl outline-hidden transition-colors duration-150 hover:bg-ink/[0.05] focus-visible:ring-2 focus-visible:ring-sky-300/60 active:bg-ink/[0.09]"
        />
      )}
      {onLeft && <Side way="left" action={onLeft} run={run(onLeft)} />}
      {onRight && <Side way="right" action={onRight} run={run(onRight)} />}
      {message}
    </>,
    { id, ...options },
  )
  return id
}

/**
 * Lies beside the toast and is as wide as the way it was swiped, so the action
 * comes out from under it. `useToastSwipe` presses it. With the keyboard, the
 * focus moves the toast aside to show it.
 */
function Side({ way, action, run }: { way: "left" | "right"; action: ToastAction; run: () => void }) {
  return (
    <button
      type="button"
      data-swipe={way}
      onClick={run}
      className={cn(
        "group/side absolute inset-y-0 w-[max(var(--amhra-swipe,0px)-0.5rem,0px)] overflow-hidden rounded-xl text-white outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
        way === "left" ? "left-[calc(100%+0.5rem)]" : "right-[calc(100%+0.5rem)]",
        action.danger && "bg-rose-700",
      )}
    >
      {!action.danger && <MeshCanvas />}
      <span
        className={cn(
          // Far enough to count, it jumps up
          "absolute inset-y-0 flex w-24 flex-col items-center justify-center gap-1 text-xs font-semibold opacity-(--amhra-shown,0) transition-[scale] duration-300 ease-[cubic-bezier(0.3,1.8,0.5,1)] scale-75 [text-shadow:0_1px_3px_rgb(0_0_0/0.5)] group-data-[ready]/side:scale-100 motion-reduce:transition-none [&_svg]:size-5 [&_svg]:drop-shadow-[0_1px_2px_rgb(0_0_0/0.45)]",
          way === "left" ? "left-0" : "right-0",
        )}
      >
        {action.icon}
        <span className="max-w-full truncate px-1">{action.label}</span>
      </span>
    </button>
  )
}

/** Shows a toast. Plain ones can be swiped away; see `ToastOptions` for what else they can do */
export const notify = {
  message: (message: React.ReactNode, options?: ToastOptions) => show("message", message, options),
  success: (message: React.ReactNode, options?: ToastOptions) => show("success", message, options),
  error: (message: React.ReactNode, options?: ToastOptions) => show("error", message, options),
  info: (message: React.ReactNode, options?: ToastOptions) => show("info", message, options),
  warning: (message: React.ReactNode, options?: ToastOptions) => show("warning", message, options),
  dismiss: (id?: string) => toast.dismiss(id),
}
