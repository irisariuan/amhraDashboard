"use client"

import * as React from "react"
import { RotateCcw, UnfoldVertical, X } from "lucide-react"
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion"

import { useT } from "@/components/i18n/i18n-provider"
import { DAMPED_SPRING } from "@/components/shared/slide-highlight"
import { WipeOut } from "@/components/shared/wipe-out"
import { edges, FIELD, INSIDE_BUTTON, write, type Edges } from "@/components/ui/field"
import { useContextActions } from "@/hooks/use-context-actions"
import { useWiped, WIPING } from "@/hooks/use-wiped"
import { cn } from "@/lib/utils"

// As high as it gets, as a share of the screen: by itself, and by hand
const MOST = 0.5
const MOST_BY_HAND = 0.85
// The border above and below the text (px)
const EDGE = 2
// The strip with the grip, below the text (px)
const GRIP = 16
// How much of a pull beyond its ends it follows
const GIVE = 0.12
// What an arrow key adds (px)
const KEY = 24

/**
 * A field for longer text, which grows and shrinks with it: from `rows` lines
 * up to about half the screen. With `resizable`, a grip at its bottom sets the
 * height by hand, also with the arrow keys. It then still grows once the text
 * needs more, unless it was made smaller than the text. A double click on the
 * grip, or Enter, gives the height back to the text. With `resetTo`, the saved
 * text, a button in its corner and Escape put that back, as in a search field;
 * it needs a `value`.
 */
export function Textarea({
  className,
  rows = 3,
  resizable,
  resetTo,
  style,
  showInvalid,
  showValid,
  onInput,
  onKeyDown,
  ...props
}: Omit<React.ComponentProps<"textarea">, "ref"> & Edges & { resizable?: boolean; resetTo?: string }) {
  const t = useT()
  const reduce = useReducedMotion()
  const boxRef = React.useRef<HTMLDivElement>(null)
  const gripRef = React.useRef<HTMLDivElement>(null)
  const extra = EDGE + (resizable ? GRIP : 0)
  const fieldRef = React.useRef<HTMLTextAreaElement>(null)
  const { gone, done, look } = useWiped(fieldRef)
  const height = useMotionValue<number | "auto">("auto")
  // Set by hand: at least this high, or (`cut`) exactly
  const ownRef = React.useRef<{ height: number; cut: boolean } | null>(null)
  const goalRef = React.useRef(0)
  const dragRef = React.useRef<{ id: number; y: number; from: number; moved: boolean } | null>(null)
  const [dragged, setDragged] = React.useState(false)

  /** What all of the text needs, also without the lines of `rows`, and what one line does */
  const measure = () => {
    const field = fieldRef.current!
    const { scrollTop } = field
    const before = field.style.height
    field.style.height = "auto"
    const text = field.scrollHeight + extra
    field.rows = 1
    const bare = field.scrollHeight + extra
    field.rows = rows
    field.style.height = before
    field.scrollTop = scrollTop
    const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(field)
    return { text, bare, line: parseFloat(lineHeight) + parseFloat(paddingTop) + parseFloat(paddingBottom) + extra }
  }
  const go = (to: number, at: "once" | "glide") => {
    goalRef.current = to
    // The text has its room at once, and the box around it glides after
    fieldRef.current!.style.height = `${Math.max(to - extra, 0)}px`
    // A screen reader hears the height
    gripRef.current?.setAttribute("aria-valuemax", String(Math.round(Math.max(window.innerHeight * MOST_BY_HAND, to))))
    gripRef.current?.setAttribute("aria-valuenow", String(Math.round(to)))
    if (at === "once" || reduce || height.get() === "auto") height.jump(to)
    else animate(height as ReturnType<typeof useMotionValue<number>>, to, DAMPED_SPRING)
  }
  const fit = (at: "once" | "glide" = "glide") => {
    if (dragRef.current || !fieldRef.current?.offsetWidth) return
    const own = ownRef.current
    const { text, bare } = measure()
    const auto = Math.min(own ? bare : text, Math.max(window.innerHeight * MOST, own?.height ?? 0))
    const to = own ? (own.cut ? own.height : Math.max(own.height, auto)) : auto
    if (Math.abs(to - goalRef.current) > 0.5) go(to, at)
  }
  const onFit = React.useEffectEvent(fit)
  React.useLayoutEffect(() => onFit(), [props.value, rows])
  // Its grip goes away, also from under a drag
  const off = !!props.disabled
  if (off && dragged) setDragged(false)
  React.useLayoutEffect(() => {
    if (!off) return
    dragRef.current = null
    onFit()
  }, [off])
  React.useEffect(() => {
    let width = 0
    const sized = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width === width) return
      width = contentRect.width
      onFit("once")
    })
    sized.observe(boxRef.current!)
    const form = fieldRef.current!.form
    // The text goes back only after this event
    const reset = () => setTimeout(() => onFit())
    form?.addEventListener("reset", reset)
    void document.fonts?.ready.then(() => onFit("once"))
    return () => {
      sized.disconnect()
      form?.removeEventListener("reset", reset)
    }
  }, [])

  const ends = () => {
    const { bare, line } = measure()
    return { bare, least: line, most: Math.max(window.innerHeight * MOST_BY_HAND, line) }
  }
  const setOwn = (to: number, at: "once" | "glide") => {
    const { bare, least, most } = ends()
    const next = Math.min(Math.max(to, least), most)
    ownRef.current = { height: next, cut: next < bare - 1 }
    go(next, at)
  }
  const letGo = () => {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    setDragged(false)
    // A plain click sets nothing
    if (drag.moved) setOwn(goalRef.current, "glide")
    else fit()
  }
  const giveBack = () => {
    ownRef.current = null
    fit()
  }

  const reset = () => {
    const field = fieldRef.current
    if (resetTo === undefined || !field || field.readOnly || field.value === resetTo) return
    write(field, resetTo)
    // Emptied, it is wiped instead
    if (!reduce && resetTo) field.animate({ opacity: [0, 1] }, { duration: 200, easing: "ease-out" })
  }

  useContextActions(boxRef, () => (resizable && ownRef.current ? [{ label: t("menu.autoHeight"), icon: <UnfoldVertical />, run: giveBack }] : []))

  return (
    <motion.div
      ref={boxRef}
      className={cn(
        FIELD,
        "relative overflow-clip p-0 forced-colors:has-[>textarea:focus-visible]:outline-2 has-[>textarea:focus-visible]:border-transparent has-[>textarea:disabled]:cursor-not-allowed has-[>textarea:disabled]:opacity-50",
        className,
      )}
      style={{ height, ...(style as object) }}
      onInput={look}
    >
      <textarea
        {...edges({ showInvalid, showValid })}
        {...props}
        ref={fieldRef}
        rows={rows}
        onInput={(event) => {
          onInput?.(event)
          fit()
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          if (event.key !== "Escape" || event.defaultPrevented || resetTo === undefined || event.currentTarget.value === resetTo) return
          event.preventDefault()
          // While a word is being composed, Escape only drops that word. Safari marks it 229 instead
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          reset()
        }}
        className={cn(
          "block w-full resize-none bg-transparent px-3 py-2 outline-hidden placeholder:text-zinc-400 disabled:cursor-not-allowed",
          resizable && "pb-1",
          resetTo !== undefined && "pr-11",
          gone && WIPING,
        )}
        placeholder={props.placeholder ?? " "}
      />
      {gone && (
        <WipeOut key={gone.key} lines scroll={gone.scroll} placeholder={props.placeholder} done={done} className={cn("left-3 right-3 top-2", resetTo !== undefined && "right-11")}>
          {gone.text}
        </WipeOut>
      )}
      {resetTo !== undefined && (
        <button
          type="button"
          aria-label={t(resetTo ? "field.reset" : "field.clear")}
          disabled={props.disabled}
          onClick={() => {
            reset()
            fieldRef.current?.focus()
          }}
          className={cn(
            INSIDE_BUTTON,
            "absolute right-1 top-[3px] size-8 transition-[scale,opacity,color,background-color] motion-reduce:transition-none",
            props.value === resetTo && "invisible scale-50 opacity-0",
          )}
        >
          {resetTo ? <RotateCcw className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
        </button>
      )}
      {resizable && !props.disabled && (
        <div
          ref={gripRef}
          role="separator"
          data-no-hold=""
          aria-valuemin={0}
          aria-orientation="horizontal"
          aria-label={t("common.resize")}
          tabIndex={0}
          data-dragged={dragged || undefined}
          // In a label, a click must not go on to the field
          onClick={(event) => event.preventDefault()}
          onDoubleClick={giveBack}
          onPointerDown={(event) => {
            if (event.button !== 0 || dragRef.current) return
            event.currentTarget.setPointerCapture(event.pointerId)
            const now = height.get()
            dragRef.current = { id: event.pointerId, y: event.clientY, from: now === "auto" ? goalRef.current : now, moved: false }
            setDragged(true)
          }}
          onPointerMove={(event) => {
            const drag = dragRef.current
            if (event.pointerId !== drag?.id) return
            if (event.clientY !== drag.y) drag.moved = true
            if (!drag.moved) return
            const to = drag.from + event.clientY - drag.y
            const { least, most } = ends()
            go(to < least ? least + (to - least) * GIVE : to > most ? most + (to - most) * GIVE : to, "once")
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onLostPointerCapture={letGo}
          onKeyDown={(event) => {
            const by = { ArrowDown: KEY, ArrowUp: -KEY, PageDown: KEY * 5, PageUp: -KEY * 5 }[event.key]
            if (by) setOwn(goalRef.current + by, "glide")
            else if (event.key === "Enter") giveBack()
            else return
            event.preventDefault()
          }}
          className="group/grip absolute inset-x-0 bottom-0 flex h-4 touch-none cursor-ns-resize items-center justify-center outline-hidden select-none"
        >
          <span
            aria-hidden
            className="h-1 w-9 rounded-full bg-ink/20 transition-[width,background-color] duration-200 ease-out group-hover/grip:w-12 group-hover/grip:bg-ink/40 group-focus-visible/grip:w-12 group-focus-visible/grip:bg-sky-300 group-data-dragged/grip:w-14 group-data-dragged/grip:bg-ink/60 motion-reduce:transition-none"
          />
        </div>
      )}
    </motion.div>
  )
}
