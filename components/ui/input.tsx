"use client"

import * as React from "react"
import { ChevronDown, ChevronUp, Eye, EyeOff, X } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

// Dark field; on focus its edge turns into the icon's rainbow with a soft glow.
// Phones get 16px text: iOS zooms the whole page into any smaller field on focus
export const FIELD =
  "amhra-edge-focus w-full rounded-lg border border-ink/10 bg-field px-3 py-2 text-base text-zinc-100 transition-[border-color,box-shadow] duration-150 [--amhra-fill:var(--color-field)] sm:text-sm placeholder:text-zinc-400 hover:border-ink/20 focus-visible:border-transparent focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50"

// The same look on a box with the input and its buttons inside
const BOX = "flex h-10 items-center has-[>input:focus-visible]:border-transparent has-[>input:disabled]:cursor-not-allowed has-[>input:disabled]:opacity-50"
const INNER =
  "h-full min-w-0 flex-1 bg-transparent outline-hidden [text-align:inherit] placeholder:text-zinc-400 disabled:cursor-not-allowed"
const INSIDE_BUTTON =
  "grid shrink-0 place-items-center rounded-md text-zinc-400 transition-colors duration-150 hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:pointer-events-none"

/** Writes into a field the way typing does, so `onChange` hears of it */
function write(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
}

/**
 * A text field. `number`, `password` and `search` come with their own buttons.
 * For the other kinds see checkbox, radio, slider, file-input, color-input,
 * date-time-picker and textarea.
 */
const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, ...props }, ref) => {
  if (type === "number") return <NumberInput ref={ref} className={className} {...props} />
  if (type === "password") return <PasswordInput ref={ref} className={className} {...props} />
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

function NumberInput({ className, ref, ...props }: Inner) {
  const input = useInner(ref)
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
      />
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

function PasswordInput({ className, ref, ...props }: Inner) {
  const t = useT()
  const input = useInner(ref)
  const [shown, setShown] = React.useState(false)
  const Icon = shown ? EyeOff : Eye
  return (
    <div className={cn(FIELD, BOX, "py-0 pr-1", className)}>
      <input ref={input} type={shown ? "text" : "password"} className={INNER} {...props} />
      <button
        type="button"
        aria-label={t(shown ? "field.hidePassword" : "field.showPassword")}
        disabled={props.disabled}
        onClick={() => setShown(!shown)}
        className={cn(INSIDE_BUTTON, "ml-1 size-8")}
      >
        <Icon className="size-4" aria-hidden />
      </button>
    </div>
  )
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

export { Input }
