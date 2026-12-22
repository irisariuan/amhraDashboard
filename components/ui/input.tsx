"use client"

import * as React from "react"
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion"
import { ChevronDown, ChevronUp, X } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { BOX, FIELD, INNER, INSIDE_BUTTON, write } from "@/components/ui/field"
import { NumberRoll, type Roll } from "@/components/ui/number-roll"
import { Numpad, type NumpadMode } from "@/components/ui/numpad"
import { PasswordInput } from "@/components/ui/password-input"
import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  /**
   * For `type="number"`: a pad to type it on, in place of a phone's keyboard.
   * "digits" has the number keys only, "calculator" works out sums as well.
   */
  numpad?: NumpadMode
  /** Whether the pad has a "." key. Left out, it follows `step`; without a `step`, `true` also lets the field take any decimals */
  decimal?: boolean
}

/**
 * A text field. `number`, `password` and `search` come with their own buttons.
 * For the other kinds see checkbox, radio, slider, file-input, color-input,
 * date-time-picker and textarea.
 */
const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, numpad, decimal, ...props }, ref) => {
  if (type === "number") return <NumberInput ref={ref} className={className} numpad={numpad} decimal={decimal} {...props} />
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
// Swiped: px for one step, and px before it counts as a swipe
const SWIPE_STEP = 14
const SWIPE_START = 6

function NumberInput({ className, ref, numpad, decimal, ...props }: Inner) {
  const input = useInner(ref)
  const [pad, setPad] = React.useState(false)
  const touched = React.useRef(false)
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  const glide = React.useRef<{ stop: () => void }>(undefined)
  React.useEffect(
    () => () => {
      clearTimeout(timer.current)
      glide.current?.stop()
    },
    [],
  )
  const reduce = useReducedMotion()
  // The number rolling to a new one; not while it is typed
  const [roll, setRoll] = React.useState<(Roll & { left: number; width: number }) | null>(null)
  const writing = React.useRef(false)
  // A finger or mouse on the field: a swipe once it went up or down enough
  const swipe = React.useRef<{ id: number; x: number; y: number; at: number; going: boolean; speed: number; left: number } | null>(null)
  const swiped = React.useRef(false)
  const [swiping, setSwiping] = React.useState(false)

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

  /** Turns a way in px into whole steps, and keeps the rest for later */
  function travel(state: { left: number }, px: number) {
    state.left += px / SWIPE_STEP
    const whole = Math.trunc(state.left)
    state.left -= whole
    step(whole)
  }

  function swipeDown(event: React.PointerEvent<HTMLInputElement>) {
    glide.current?.stop()
    swiped.current = false
    if (!event.isPrimary || event.button !== 0 || props.disabled || props.readOnly) return
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, going: false, speed: 0, left: 0 }
  }

  function swipeMove(event: React.PointerEvent<HTMLInputElement>) {
    const now = swipe.current
    if (!now || now.id !== event.pointerId) return
    const up = now.y - event.clientY
    if (!now.going) {
      if (Math.abs(up) < SWIPE_START && Math.abs(event.clientX - now.x) < SWIPE_START) return
      // Sideways is marking text
      if (Math.abs(up) <= Math.abs(event.clientX - now.x)) {
        swipe.current = null
        return
      }
      now.going = true
      swiped.current = true
      setSwiping(true)
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const time = Math.max(event.timeStamp - now.at, 1)
    now.speed = now.speed * 0.6 + (up / time) * 0.4
    now.y = event.clientY
    now.at = event.timeStamp
    // A quick swipe goes further than a slow one
    travel(now, up * (1 + Math.min(Math.abs(now.speed), 3)))
  }

  function swipeEnd(event: React.PointerEvent) {
    const now = swipe.current
    if (!now || now.id !== event.pointerId) return
    swipe.current = null
    if (!now.going) return
    setSwiping(false)
    const speed = event.timeStamp - now.at > 60 ? 0 : now.speed
    if (Math.abs(speed) < 0.4 || reduce) return release()
    // Thrown, it runs on for a moment and slows down
    let last = 0
    glide.current = animate(0, Math.sign(speed) * Math.min(Math.abs(speed), 4) * 110, {
      duration: 0.7,
      ease: [0.1, 0.7, 0.3, 1],
      onUpdate: (at) => {
        travel(now, at - last)
        last = at
      },
      onComplete: release,
    })
  }

  // Two fingers on a touchpad, or a wheel, once the field is in use
  const wheel = React.useEffectEvent((event: WheelEvent) => {
    if (document.activeElement !== input.current || event.ctrlKey || props.disabled || props.readOnly) return
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
    event.preventDefault()
    rolled.current ??= { left: 0 }
    travel(rolled.current, event.deltaMode === 1 ? -Math.sign(event.deltaY) * SWIPE_STEP : -event.deltaY * 0.5)
  })
  const rolled = React.useRef<{ left: number } | null>(null)
  React.useEffect(() => {
    const el = input.current
    // React's own wheel listener cannot hold the page still
    const listen = (event: WheelEvent) => wheel(event)
    el?.addEventListener("wheel", listen, { passive: false })
    return () => el?.removeEventListener("wheel", listen)
  }, [input])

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
    <div
      className={cn(FIELD, BOX, "py-0 pr-1", className)}
      // Typed numbers just appear
      onInput={() => !writing.current && roll && setRoll(null)}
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
        onPointerDown={(event) => {
          props.onPointerDown?.(event)
          swipeDown(event)
          if (!numpad) return
          // A finger gets the pad, and not the phone's keyboard as well
          const touch = event.pointerType !== "mouse"
          touched.current = touch
          event.currentTarget.inputMode = touch ? "none" : (props.inputMode ?? "decimal")
        }}
        onPointerMove={(event) => {
          props.onPointerMove?.(event)
          swipeMove(event)
        }}
        onPointerUp={(event) => {
          props.onPointerUp?.(event)
          swipeEnd(event)
        }}
        onPointerCancel={(event) => {
          props.onPointerCancel?.(event)
          swipeEnd(event)
        }}
        onClick={(event) => {
          props.onClick?.(event)
          if (swiped.current) return
          if (numpad && touched.current && !props.readOnly) setPad(true)
        }}
      />
      {roll && <NumberRoll roll={roll} left={roll.left} width={roll.width} done={() => setRoll(null)} />}
      {numpad && <Numpad mode={numpad} decimal={decimal} input={input} put={put} open={pad} setOpen={setPad} disabled={props.disabled || props.readOnly} />}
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
  const reduce = useReducedMotion()
  // What was just cleared, while it is wiped away
  const [gone, setGone] = React.useState<{ text: string; scroll: number; key: number } | null>(null)

  function clear() {
    const el = input.current
    if (!el?.value) return
    if (!reduce) setGone({ text: el.value, scroll: el.scrollLeft, key: performance.now() })
    write(el, "")
  }

  return (
    <div
      className={cn(FIELD, BOX, "py-0 pr-1", className)}
      // New words end the wipe of the old ones
      onInput={() => gone && input.current?.value && setGone(null)}
    >
      <input
        ref={input}
        type="search"
        // An empty field shows its placeholder, which CSS can tell
        placeholder=" "
        {...props}
        className={cn(
          INNER,
          "peer placeholder:transition-colors placeholder:duration-200 [&::-webkit-search-cancel-button]:appearance-none",
          gone && "placeholder:text-transparent placeholder:duration-0",
        )}
        onKeyDown={(event) => {
          props.onKeyDown?.(event)
          // Some browsers clear it by themselves here, without the wipe
          if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.value) return
          event.preventDefault()
          clear()
        }}
      />
      {gone && <WipeOut key={gone.key} text={gone.text} scroll={gone.scroll} done={() => setGone(null)} />}
      <button
        type="button"
        aria-label={t("field.clear")}
        disabled={props.disabled}
        onClick={() => {
          clear()
          input.current?.focus()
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

/** The cleared words, wiped off from their end to their start by a streak of colour. Lies over the field, which is empty already */
function WipeOut({ text, scroll, done }: { text: string; scroll: number; done: () => void }) {
  const box = React.useRef<HTMLSpanElement>(null)
  const words = React.useRef<HTMLSpanElement>(null)
  // Where the wipe is, in px from the start, and how much of it is done
  const at = useMotionValue(9999)
  const share = useMotionValue(0)
  const mask = useTransform(at, (x) => `linear-gradient(to right, #000 ${x - 18}px, transparent ${x + 4}px)`)
  const streak = useTransform(at, (x) => x - 16)
  const opacity = useTransform(share, [0, 0.12, 0.75, 1], [0, 1, 1, 0])
  const finish = React.useEffectEvent(done)

  React.useLayoutEffect(() => {
    if (!box.current || !words.current) return
    const end = Math.min(words.current.offsetWidth - scroll, box.current.offsetWidth) + 6
    const run = animate(0, 1, {
      // Longer words take a little longer
      duration: 0.28 + Math.min(end / 1000, 0.2),
      ease: [0.45, 0, 0.3, 1],
      onUpdate: (now) => {
        share.set(now)
        at.set(end - now * (end + 8))
      },
      onComplete: () => finish(),
    })
    return () => run.stop()
  }, [at, share, scroll])

  return (
    <span ref={box} aria-hidden className="pointer-events-none absolute inset-y-0 left-3 right-10 flex items-center">
      <motion.span className="flex h-full w-full items-center overflow-hidden" style={{ maskImage: mask, WebkitMaskImage: mask }}>
        <span ref={words} className="shrink-0 whitespace-pre" style={{ marginLeft: -scroll }}>
          {text}
        </span>
      </motion.span>
      <motion.span className="amhra-static-mesh absolute left-0 h-5 w-6 rounded-full blur-[5px]" style={{ x: streak, opacity }} />
    </span>
  )
}

export { FIELD, Input }
