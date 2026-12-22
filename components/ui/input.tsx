"use client"

import * as React from "react"
import { useReducedMotion } from "framer-motion"
import { ChevronDown, ChevronUp, Minus, Plus, RotateCcw, X } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { BOX, edges, FIELD, INNER, INSIDE_BUTTON, write, type Edges } from "@/components/ui/field"
import { NumberRoll, type Roll } from "@/components/ui/number-roll"
import { Numpad, type KeepPad, type NumpadMode } from "@/components/ui/numpad"
import { usePadTaps } from "@/components/ui/pad"
import { PasswordInput } from "@/components/ui/password-input"
import { useContextActions } from "@/hooks/use-context-actions"
import { useSwipeSteps } from "@/hooks/use-swipe-steps"
import { WipeOut } from "@/components/shared/wipe-out"
import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement>, Edges {
  /**
   * For `type="number"`: a pad to type it on, in place of a phone's keyboard.
   * "digits" has the number keys only, "calculator" works out sums as well.
   */
  numpad?: NumpadMode
  /** Whether the pad has a "." key. Left out, it follows `step`; without a `step`, `true` also lets the field take any decimals */
  decimal?: boolean
  /**
   * For `type="search"` with a `value`: the saved text. Its button and Escape
   * put this back instead of emptying the field, which is no search box then
   */
  resetTo?: string
}

/**
 * A text field. `number`, `password` and `search` come with their own buttons.
 * For the other kinds see checkbox, radio, slider, file-input, color-input,
 * date-time-picker and textarea.
 */
const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, numpad, decimal, resetTo, showInvalid, showValid, ...rest }, ref) => {
  // The placeholder is how CSS tells an empty field
  const props = { ...edges({ showInvalid, showValid }), ...rest, placeholder: rest.placeholder ?? " " }
  if (type === "number") return <NumberInput ref={ref} className={className} numpad={numpad} decimal={decimal} {...props} />
  if (type === "password") return <PasswordField ref={ref} className={className} {...props} />
  if (type === "search") return <SearchInput ref={ref} className={className} resetTo={resetTo} {...props} />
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

function NumberInput({ className, ref, numpad, decimal, ...props }: Inner) {
  const t = useT()
  const input = useInner(ref)
  const [pad, setPad] = React.useState(false)
  const keepPad = React.useRef<KeepPad>(null)
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  React.useEffect(() => () => clearTimeout(timer.current), [])
  const reduce = useReducedMotion()
  // The number rolling to a new one; not while it is typed
  const [roll, setRoll] = React.useState<(Roll & { left: number; width: number }) | null>(null)
  const writing = React.useRef(false)

  /** Puts a new number in, and rolls the digits to it */
  function put(value: string) {
    const el = input.current
    if (!el || el.value === value) return
    const from = el.value
    writing.current = true
    write(el, value)
    writing.current = false
    if (reduce) return
    const way = Number(value) >= Number(from) ? 1 : -1
    setRoll({ from, to: value, way, left: el.offsetLeft, width: el.offsetWidth })
  }

  function step(times: number) {
    const el = input.current
    if (!el || !times) return
    const by = Number(el.step) || 1
    const min = el.min === "" ? -Infinity : Number(el.min)
    const max = el.max === "" ? Infinity : Number(el.max)
    // An empty field starts at 0, or at its lowest number itself
    const from = el.value === "" ? Math.min(Math.max(0, min), max) - (Math.max(0, min) > 0 ? Math.sign(times) * by : 0) : Number(el.value)
    // Without the noise of adding decimals: 0.1 + 0.2 is 0.3
    put(String(Number(Math.min(Math.max(from + times * by, min), max).toFixed(10))))
  }

  const { on, swiping, wasSwipe } = useSwipeSteps({ input, off: props.disabled || props.readOnly, step, begin: leavePad, end: release })
  const taps = usePadTaps({ input, open: pad, setOpen: setPad, keyboard: props.inputMode ?? "decimal", off: props.readOnly })

  /** Steps go on from the number on the pad, which closes: it would write its own over theirs */
  function leavePad() {
    if (pad) keepPad.current?.(true)
    setPad(false)
  }

  const box = React.useRef<HTMLDivElement>(null)
  useContextActions(box, () => {
    if (props.disabled || props.readOnly) return []
    const by = (way: 1 | -1) => () => {
      leavePad()
      step(way)
      release()
    }
    return [
      { label: t("menu.more"), icon: <Plus />, run: by(1) },
      { label: t("menu.less"), icon: <Minus />, run: by(-1) },
    ]
  })

  function press(event: React.PointerEvent, way: 1 | -1) {
    if (event.button !== 0) return
    leavePad()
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
    <div
      ref={box}
      className={cn(FIELD, BOX, "py-0 pr-1", className)}
      onInput={() => {
        // Typed numbers just appear, and count over what is on the pad
        if (!writing.current) {
          if (roll) setRoll(null)
          setPad(false)
        }
        const el = input.current
        // Emptied: the placeholder comes into focus at once, also under digits that still roll away
        if (el && !reduce && !el.value && !el.validity.badInput)
          el.animate({ "--amhra-unsharp": [1, 0] }, { duration: 260, easing: "ease-out" })
      }}
    >
      <input
        ref={input}
        type="number"
        step={decimal ? "any" : undefined}
        className={cn(
          INNER,
          // Up and down is a swipe here, not the page scrolling
          "touch-pan-x tabular-nums",
          swiping && "cursor-ns-resize selection:bg-transparent",
          roll && "[-webkit-text-fill-color:transparent]",
          "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        )}
        {...props}
        // So an empty field does not look broken
        placeholder={props.placeholder?.trim() ? props.placeholder : "–"}
        onKeyDown={(event) => {
          props.onKeyDown?.(event)
          // Where the browser's language writes a point, it would drop the comma: "1,5" became 15
          if (event.key !== "," || event.defaultPrevented) return
          event.preventDefault()
          document.execCommand("insertText", false, ".")
        }}
        onPointerDown={(event) => {
          props.onPointerDown?.(event)
          on.onPointerDown(event)
          if (numpad) taps.down(event)
        }}
        onPointerMove={(event) => {
          props.onPointerMove?.(event)
          on.onPointerMove(event)
        }}
        onPointerUp={(event) => {
          props.onPointerUp?.(event)
          on.onPointerUp(event)
        }}
        onPointerCancel={(event) => {
          props.onPointerCancel?.(event)
          on.onPointerUp(event)
        }}
        onClick={(event) => {
          props.onClick?.(event)
          if (numpad) taps.click(event, wasSwipe())
        }}
      />
      {roll && <NumberRoll roll={roll} left={roll.left} width={roll.width} done={() => setRoll(null)} />}
      {numpad && <Numpad mode={numpad} decimal={decimal} input={input} put={put} keep={keepPad} open={pad} setOpen={setPad} disabled={props.disabled || props.readOnly} />}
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

function SearchInput({ className, ref, resetTo, ...props }: Inner) {
  const t = useT()
  const input = useInner(ref)
  const reduce = useReducedMotion()
  // What was just cleared, while it is wiped away
  const [gone, setGone] = React.useState<{ text: string; scroll: number; key: number } | null>(null)
  // Emptied by the page, as after adding a song, it is wiped too
  const [last, setLast] = React.useState("")
  const value = props.value
  if (typeof value === "string" && value !== last) {
    setLast(value)
    if (!value && !reduce) setGone({ text: last, scroll: 0, key: (gone?.key ?? 0) + 1 })
  }

  const target = resetTo ?? ""

  /** Empties it, or puts the saved text back */
  function clear() {
    const el = input.current
    if (!el || el.value === target) return
    if (!reduce && el.value) setGone({ text: el.value, scroll: el.scrollLeft, key: (gone?.key ?? 0) + 1 })
    write(el, target)
  }

  return (
    <div
      className={cn(FIELD, BOX, "py-0 pr-1", className)}
      // New words end the wipe of the old ones
      onInput={() => {
        const now = input.current?.value ?? ""
        if (value !== undefined) setLast(now)
        if (gone && now) setGone(null)
      }}
    >
      <input
        ref={input}
        type={resetTo === undefined ? "search" : "text"}
        // An empty field shows its placeholder, which CSS can tell
        placeholder=" "
        {...props}
        className={cn(
          INNER,
          "peer placeholder:transition-colors placeholder:duration-200 [&::-webkit-search-cancel-button]:appearance-none",
          gone && "placeholder:text-transparent placeholder:duration-0",
          // The saved text comes in once the other is wiped away
          resetTo !== undefined && "transition-[-webkit-text-fill-color] duration-200",
          resetTo !== undefined && gone && "duration-0 [-webkit-text-fill-color:transparent]",
        )}
        onKeyDown={(event) => {
          props.onKeyDown?.(event)
          // Some browsers clear it by themselves here, without the wipe. While a
          // word is being composed, Escape only drops that word
          if (event.key !== "Escape" || event.defaultPrevented || event.currentTarget.value === target) return
          event.preventDefault()
          // Safari marks it 229 instead
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          clear()
        }}
      />
      {gone && (
        <WipeOut key={gone.key} scroll={gone.scroll} done={() => setGone(null)} className="left-3 right-10">
          {gone.text}
        </WipeOut>
      )}
      <button
        type="button"
        aria-label={t(target ? "field.reset" : "field.clear")}
        disabled={props.disabled}
        onClick={() => {
          clear()
          input.current?.focus()
        }}
        className={cn(
          INSIDE_BUTTON,
          "ml-1 size-8 transition-[scale,opacity,color,background-color] motion-reduce:transition-none",
          resetTo === undefined
            ? "peer-placeholder-shown:invisible peer-placeholder-shown:scale-50 peer-placeholder-shown:opacity-0"
            : value === resetTo && "invisible scale-50 opacity-0",
        )}
      >
        {target ? <RotateCcw className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
      </button>
    </div>
  )
}

export { FIELD, Input }
