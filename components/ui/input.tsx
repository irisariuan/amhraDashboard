"use client"

import * as React from "react"
import { ChevronDown, ChevronUp, X } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { BOX, FIELD, INNER, INSIDE_BUTTON, write } from "@/components/ui/field"
import { Numpad } from "@/components/ui/numpad"
import { PasswordInput } from "@/components/ui/password-input"
import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  /** For `type="number"`: a calculator pad to type it on, in place of a phone's keyboard */
  numpad?: boolean
}

/**
 * A text field. `number`, `password` and `search` come with their own buttons.
 * For the other kinds see checkbox, radio, slider, file-input, color-input,
 * date-time-picker and textarea.
 */
const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, numpad, ...props }, ref) => {
  if (type === "number") return <NumberInput ref={ref} className={className} numpad={numpad} {...props} />
  if (type === "password") return <PasswordField ref={ref} className={className} {...props} />
  if (type === "search") return <SearchInput ref={ref} className={className} {...props} />
  return <input type={type} className={cn(FIELD, "flex h-10", className)} ref={ref} {...props} />
})
Input.displayName = "Input"

type Inner = InputProps & { ref: React.ForwardedRef<HTMLInputElement> }

/** Its own ref to the field, next to the one the caller may pass */
function useInner(ref: React.ForwardedRef<HTMLInputElement>) {
  const inner = React.useRef<HTMLInputElement>(null)
  React.useImperativeHandle(ref, () => inner.current!)
  return inner
}

// Held down, a step repeats: after a pause (ms), then faster and faster
const PAUSE = 380
const FASTEST = 40

function NumberInput({ className, ref, numpad, ...props }: Inner) {
  const input = useInner(ref)
  const [pad, setPad] = React.useState(false)
  const touched = React.useRef(false)
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  React.useEffect(() => () => clearTimeout(timer.current), [])

  function step(way: 1 | -1) {
    const el = input.current
    if (!el) return
    const by = Number(el.step) || 1
    const min = el.min === "" ? -Infinity : Number(el.min)
    const max = el.max === "" ? Infinity : Number(el.max)
    const from = el.value === "" ? Math.min(Math.max(0, min), max) - (Math.max(0, min) > 0 ? way * by : 0) : Number(el.value)
    // Without the noise of adding decimals: 0.1 + 0.2 is 0.3
    const next = Number(Math.min(Math.max(from + way * by, min), max).toFixed(10))
    if (String(next) !== el.value) write(el, String(next))
  }

  function press(event: React.PointerEvent, way: 1 | -1) {
    if (event.button !== 0) return
    // The field keeps the focus; a finger does not open the keyboard for it
    event.preventDefault()
    if (event.pointerType === "mouse") input.current?.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    let wait = PAUSE
    const again = () => {
      step(way)
      timer.current = setTimeout(again, wait)
      wait = wait === PAUSE ? 130 : Math.max(wait * 0.88, FASTEST)
    }
    again()
  }

  function release() {
    clearTimeout(timer.current)
    const el = input.current
    // Fields that save when they are left never had the focus here
    if (el && document.activeElement !== el) el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
  }

  return (
    <div className={cn(FIELD, BOX, "py-0 pr-1", className)}>
      <input
        ref={input}
        type="number"
        className={cn(INNER, "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none")}
        {...props}
        onPointerDown={(event) => {
          props.onPointerDown?.(event)
          if (!numpad) return
          // A finger gets the pad, and not the phone's keyboard as well
          const touch = event.pointerType !== "mouse"
          touched.current = touch
          event.currentTarget.inputMode = touch ? "none" : (props.inputMode ?? "decimal")
        }}
        onClick={(event) => {
          props.onClick?.(event)
          if (numpad && touched.current && !props.readOnly) setPad(true)
        }}
      />
      {numpad && <Numpad input={input} open={pad} setOpen={setPad} disabled={props.disabled || props.readOnly} />}
      {/* The arrow keys do the same, so screen readers can leave these out */}
      <span aria-hidden className="ml-1 flex h-full shrink-0 flex-col py-1">
        {([1, -1] as const).map((way) => (
          <button
            key={way}
            type="button"
            tabIndex={-1}
            disabled={props.disabled || props.readOnly}
            onPointerDown={(event) => press(event, way)}
            onLostPointerCapture={release}
            className={cn(INSIDE_BUTTON, "min-h-0 w-6 flex-1 touch-none active:bg-ink/[0.12] pointer-coarse:w-9")}
          >
            {way > 0 ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
          </button>
        ))}
      </span>
    </div>
  )
}

function PasswordField({ ref, ...props }: Inner) {
  return <PasswordInput inputRef={useInner(ref)} {...props} />
}

function SearchInput({ className, ref, ...props }: Inner) {
  const t = useT()
  const input = useInner(ref)
  return (
    <div className={cn(FIELD, BOX, "py-0 pr-1", className)}>
      <input
        ref={input}
        type="search"
        // An empty field shows its placeholder, which CSS can tell
        placeholder=" "
        className={cn(INNER, "peer [&::-webkit-search-cancel-button]:appearance-none")}
        {...props}
      />
      <button
        type="button"
        aria-label={t("field.clear")}
        disabled={props.disabled}
        onClick={() => {
          if (!input.current) return
          write(input.current, "")
          input.current.focus()
        }}
        className={cn(
          INSIDE_BUTTON,
          "ml-1 size-8 transition-[scale,opacity,color,background-color] peer-placeholder-shown:invisible peer-placeholder-shown:scale-50 peer-placeholder-shown:opacity-0 motion-reduce:transition-none",
        )}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  )
}

export { FIELD, Input }
