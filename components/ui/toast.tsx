"use client"

import * as React from "react"
import { CircleCheck, CircleX, Info, Redo2, TriangleAlert, Undo2 } from "lucide-react"
import { toast } from "sonner"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Button } from "@/components/ui/button"
import { Picture } from "@/components/ui/picture"
import type { T } from "@/lib/i18n/translate"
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
  /** What exactly it is about, or why it went wrong */
  description?: React.ReactNode
  /** Instead of the sign of its kind */
  icon?: React.ReactNode
  /** A picture behind the icon, such as a song's cover */
  cover?: string | null
  /** A button on it, such as `undo` or `retry`. Swiping the toast to the left does the same */
  action?: ToastAction
  /** How long it stays, in ms */
  duration?: number
  /**
   * What swiping it to the left or the right does, the left one in place of
   * `action`. A side without one just swipes it away: keep the right one for
   * that where you can, so that nobody does more than they meant to
   */
  onLeft?: ToastAction
  onRight?: ToastAction
  /** What a click or tap on it does */
  onPress?: ToastAction
}

type Kind = "message" | "success" | "error" | "info" | "warning"

const SIGNS: Record<Kind, React.ReactNode> = {
  message: <Info />,
  success: <CircleCheck />,
  error: <CircleX />,
  info: <Info />,
  warning: <TriangleAlert />,
}
const TINTS: Record<Kind, string> = {
  message: "bg-ink/10 text-zinc-200",
  success: "bg-emerald-400/15 text-emerald-300",
  error: "bg-red-400/15 text-red-300",
  info: "bg-sky-400/15 text-sky-300",
  warning: "bg-amber-400/15 text-amber-300",
}

// Long enough (ms) to read it, and to reach for its button
const READ = 5000
const REACH = 8000

let made = 0

function show(
  kind: Kind,
  message: React.ReactNode,
  { onLeft, onRight, onPress, description, icon, cover, action, duration }: ToastOptions = {},
) {
  const id = `amhra-${++made}`
  let used = false
  // Whatever it does, it has been dealt with then. Still there while it
  // leaves, so a double click would do it twice
  const run = (action: ToastAction) => () => {
    if (used) return
    used = true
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
      {onLeft ? (
        <Side way="left" action={onLeft} run={run(onLeft)} />
      ) : (
        action && <Side way="left" action={action} run={run(action)} twice />
      )}
      {onRight && <Side way="right" action={onRight} run={run(onRight)} />}
      <span className="line-clamp-2 font-semibold wrap-anywhere">{message}</span>
    </>,
    {
      id,
      description: description && <span className="line-clamp-3 wrap-anywhere">{description}</span>,
      duration: duration ?? (action ? REACH : READ),
      icon: <Sign kind={kind} icon={icon} cover={cover} />,
      action: action && (
        <Button type="button" size="sm" variant="secondary" className="relative ml-auto h-8 max-w-32 shrink-0 gap-1.5 px-2.5 [&_svg]:m-0! [&_svg]:size-3.5" onClick={run(action)}>
          {action.icon}
          <span className="truncate">{action.label}</span>
        </Button>
      ),
    },
  )
  return id
}

/** The icon in the colour of its kind, on the corner of the cover if there is one */
function Sign({ kind, icon, cover }: { kind: Kind; icon?: React.ReactNode; cover?: string | null }) {
  const sign = icon ?? SIGNS[kind]
  if (!cover) {
    return <span className={cn("flex size-9 items-center justify-center rounded-lg [&_svg]:size-[1.125rem]", TINTS[kind])}>{sign}</span>
  }
  return (
    <span className="relative">
      <span className="block aspect-video w-14 overflow-hidden rounded-lg bg-ink/5 ring-1 ring-ink/10">
        <Picture src={cover}>
          <MeshCanvas />
        </Picture>
      </span>
      <span className="absolute -right-1.5 -bottom-1.5 rounded-full bg-zinc-950">
        <span className={cn("flex size-5 items-center justify-center rounded-full [&_svg]:size-3", TINTS[kind])}>{sign}</span>
      </span>
    </span>
  )
}

/**
 * Lies beside the toast and is as wide as the way it was swiped, so the action
 * comes out from under it. `useToastSwipe` presses it. With the keyboard, the
 * focus moves the toast aside to show it.
 */
function Side({
  way,
  action,
  run,
  twice,
}: {
  way: "left" | "right"
  action: ToastAction
  run: () => void
  /** The toast has a button for it too, which is the one for the keyboard and screen readers */
  twice?: boolean
}) {
  return (
    <button
      type="button"
      data-swipe={way}
      tabIndex={twice ? -1 : undefined}
      aria-hidden={twice}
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

/** A toast's button that takes back what was just done */
export const undo = (t: T, run: () => void): ToastAction => ({ label: t("toast.undo"), icon: <Undo2 />, run })
/** A toast's button that does what failed once more */
export const retry = (t: T, run: () => void): ToastAction => ({ label: t("toast.retry"), icon: <Redo2 />, run })
