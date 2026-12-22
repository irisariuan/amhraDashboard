"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Calculator, Check, Delete, Grip } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { Moving } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"
import { INSIDE_BUTTON } from "@/components/ui/field"
import { useOnScreen } from "@/hooks/use-on-screen"
import { calculate, fit } from "@/lib/calculate"
import { cn } from "@/lib/utils"

const KEYS = ["(", ")", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "back", "="] as const
type Key = (typeof KEYS)[number] | "clear" | "sign"
const DIGITS: readonly Key[] = ["7", "8", "9", "4", "5", "6", "1", "2", "3", ".", "0", "back", "="]

/** "calculator" works out sums, "digits" has the number keys only */
export type NumpadMode = "calculator" | "digits"
const SIGNS = "+−×÷"

// Keys of a keyboard that say the same
const TYPED: Record<string, Key> = {
  "*": "×",
  x: "×",
  "/": "÷",
  "-": "−",
  ",": ".",
  Backspace: "back",
  Delete: "clear",
  Enter: "=",
}

const show = (n: number) => String(n).replace("-", "−")

/** The sum with one more key pressed. `whole` is a number just shown, which a digit replaces */
function add(sum: string, key: string, whole: boolean): string {
  const last = sum.at(-1) ?? ""
  if (SIGNS.includes(key)) {
    // A sum starts with a minus only; a second sign takes the place of the first
    const kept = SIGNS.includes(last) ? sum.replace(/[+−×÷]+$/, "") : sum
    // Except a minus after × or ÷, as in 3 × −2
    if (key === "−" && (last === "×" || last === "÷")) return sum + key
    if ((!kept || kept.endsWith("(")) && key !== "−") return sum
    return kept + key
  }
  if (key === "%") return /[\d.)%]$/.test(last) ? sum + key : sum
  if (key === ")") return /[\d.)%]$/.test(last) && sum.split("(").length > sum.split(")").length ? sum + key : sum
  const from = whole ? "" : sum
  // Right after a bracket or a percentage, a number means times that number
  const joint = /[)%]$/.test(from) || (key === "(" && /[\d.]$/.test(from)) ? "×" : ""
  if (key === ".") {
    const number = from.match(/[\d.]*$/)![0]
    if (number.includes(".")) return from
    return from + joint + (number ? "." : "0.")
  }
  return key === "(" ? from + joint + key : (from + joint).replace(/(^|[^\d.])0$/, "$1") + key
}

/**
 * The pad of a number field and the button that opens it. The number, or the
 * answer to a sum, goes into the field when the pad closes.
 */
export function Numpad({
  mode,
  decimal,
  input,
  put,
  open,
  setOpen,
  disabled,
}: {
  mode: NumpadMode
  /** Whether there is a "." key; left out, "digits" has it where the field takes parts of a number */
  decimal?: boolean
  input: React.RefObject<HTMLInputElement | null>
  /** Writes a number into the field */
  put: (value: string) => void
  open: boolean
  setOpen: (open: boolean) => void
  disabled?: boolean
}) {
  const t = useT()
  const button = React.useRef<HTMLButtonElement>(null)
  const Icon = mode === "digits" ? Grip : Calculator
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={t(mode === "digits" ? "numpad.openDigits" : "numpad.open")}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        data-numpad-button
        onClick={() => setOpen(!open)}
        className={cn(INSIDE_BUTTON, "ml-1 size-8 aria-expanded:bg-ink/[0.08] aria-expanded:text-ink")}
      >
        <Icon className="size-4" aria-hidden />
      </button>
      <AnimatePresence>{open && <Pad mode={mode} decimal={decimal} input={input} put={put} button={button} close={() => setOpen(false)} />}</AnimatePresence>
    </>
  )
}

function Pad({
  mode,
  decimal,
  input,
  put,
  button,
  close,
}: {
  mode: NumpadMode
  /** Whether there is a "." key; left out, "digits" has it where the field takes parts of a number */
  decimal?: boolean
  input: React.RefObject<HTMLInputElement | null>
  /** Writes a number into the field */
  put: (value: string) => void
  button: React.RefObject<HTMLButtonElement | null>
  close: () => void
}) {
  const t = useT()
  const reduce = useReducedMotion()
  const panel = React.useRef<HTMLDivElement>(null)
  const line = React.useRef<HTMLDivElement>(null)
  const [limits] = React.useState(() => ({
    min: input.current?.min ?? "",
    max: input.current?.max ?? "",
    step: input.current?.step ?? "",
  }))
  const [sum, setSum] = React.useState(() => (input.current?.value ?? "").replace("-", "−"))
  // The number shown is a finished one, so typing starts a new sum
  const [whole, setWhole] = React.useState(true)
  // The key lit up by the keyboard
  const [lit, setLit] = React.useState<Key | null>(null)

  const digits = mode === "digits"
  // Only the keys that this field has a use for
  const negative = digits && (limits.min === "" || Number(limits.min) < 0)
  const point = decimal ?? (!digits || limits.step === "any" || !Number.isInteger(Number(limits.step)))
  const keys = (digits ? DIGITS : KEYS).filter((key) => key !== "." || point)

  const result = calculate(sum)
  const fitted = result === null ? null : fit(result, limits)
  const plain = /^−?[\d.]*$/.test(sum)
  // A lone number has nothing to work out
  const ready = digits || sum === "" || (plain && fitted !== null && fitted === result)

  useOnScreen({ open: true, anchor: button, popup: panel, end: true })

  /** Puts the answer in the field, if there is one */
  function save() {
    const el = input.current
    if (!el || (sum !== "" && fitted === null)) return
    const value = fitted === null || sum === "" ? "" : String(fitted)
    if (value === el.value) return
    put(value)
    // Fields that save when they are left are not focused here. After the
    // caller has heard of the new value
    setTimeout(() => {
      if (document.activeElement !== el) el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })
  }

  const leave = React.useEffectEvent(() => {
    save()
    close()
  })
  React.useEffect(() => {
    panel.current?.focus({ preventScroll: true })
    const press = (event: PointerEvent) => {
      const at = event.target as Node
      // The field's own box is not outside: a press there would open it again
      if (!panel.current?.contains(at) && !button.current?.parentElement?.contains(at)) leave()
    }
    document.addEventListener("pointerdown", press)
    return () => document.removeEventListener("pointerdown", press)
  }, [button])

  // The end of a long sum stays in view
  React.useLayoutEffect(() => {
    if (line.current) line.current.scrollLeft = line.current.scrollWidth
  }, [sum])

  function press(key: Key) {
    if (key === "=") {
      if (ready) {
        save()
        close()
        button.current?.focus()
      } else if (fitted !== null) {
        setSum(show(fitted))
        setWhole(true)
      }
      return
    }
    setWhole(false)
    if (key === "clear") setSum("")
    else if (key === "sign") setSum(sum.startsWith("−") ? sum.slice(1) : `−${sum}`)
    else if (key === "back") setSum(sum.slice(0, -1))
    else setSum(add(sum, key, whole))
  }

  const face = (key: Key, label: React.ReactNode, className?: string) => (
    <motion.button
      key={key}
      type="button"
      aria-label={
        key === "back" ? t("numpad.back") : key === "clear" ? t("numpad.clear") : key === "sign" ? t("numpad.sign") : key === "=" ? t(ready ? "numpad.done" : "numpad.equals") : undefined
      }
      // The pad keeps the focus, so the keyboard goes on working
      onPointerDown={(event) => event.pointerType === "mouse" && event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => press(key)}
      animate={{ scale: lit === key && !reduce ? 0.88 : 1 }}
      whileTap={reduce ? undefined : { scale: 0.88 }}
      transition={SPRING}
      className={cn(
        "grid h-11 touch-manipulation select-none place-items-center rounded-xl text-lg font-medium tabular-nums transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
        /[\d.]/.test(key) ? "bg-ink/[0.07] text-zinc-100 hover:bg-ink/[0.13]" : "bg-ink/[0.03] text-sky-300 hover:bg-ink/[0.1]",
        className,
      )}
    >
      {label}
    </motion.button>
  )

  return (
    <Moving
      ref={panel}
      popover="manual"
      role="dialog"
      aria-label={t(digits ? "numpad.dialogDigits" : "numpad.dialog")}
      tabIndex={-1}
      // A label around the field must not pass presses here on to it
      onClick={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault()
          event.stopPropagation()
          close()
          button.current?.focus()
          return
        }
        if (event.metaKey || event.ctrlKey || event.altKey) return
        // A key reached with Tab is pressed as any button is
        if (event.target !== event.currentTarget && event.key === "Enter") return
        const typed = TYPED[event.key] ?? event.key
        const key = negative && typed === "−" ? "sign" : ["clear", ...keys].find((k) => k === typed)
        if (!key) return
        event.preventDefault()
        setLit(key as Key)
        press(key as Key)
      }}
      onKeyUp={() => setLit(null)}
      onBlur={(event) => {
        const to = event.relatedTarget as Node | null
        if (to && !event.currentTarget.contains(to) && !button.current?.parentElement?.contains(to)) {
          save()
          close()
        }
      }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
      transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: 0.12 } }}
      className={cn(
        "fixed inset-auto z-50 m-0 cursor-default overflow-y-auto overscroll-contain rounded-2xl border border-ink/10 bg-zinc-950/95 p-3 text-left text-zinc-100 shadow-[0_18px_48px_-12px_var(--amhra-shade),0_0_30px_-12px_rgba(92,225,255,0.35)] outline-hidden backdrop-blur-md",
        digits ? "w-56" : "w-64",
      )}
    >
      <div className="mb-3 flex items-end gap-2">
        {face("clear", "AC", "h-9 w-11 shrink-0 text-sm")}
        {negative && face("sign", "±", "h-9 w-11 shrink-0")}
        <div className="min-w-0 flex-1 text-right tabular-nums">
          <div ref={line} className="overflow-x-auto whitespace-nowrap text-2xl font-semibold leading-8 [scrollbar-width:none]">
            {sum || <span className="text-zinc-500">0</span>}
          </div>
          <div aria-live="polite" className="h-5 truncate text-sm text-zinc-400">
            {(!ready || fitted !== result) && result !== null && (
              <>
                {!digits && `= ${show(result)}`}
                {/* Out of the field's limits: what it takes instead */}
                {fitted !== result && <span className="text-amber-300"> → {show(fitted!)}</span>}
              </>
            )}
          </div>
        </div>
      </div>
      <div className={cn("grid gap-2", digits ? "grid-cols-3" : "grid-cols-4")}>
        {keys.map((key) =>
          key === "back"
            ? face(key, <Delete className="size-5" aria-hidden />)
            : key === "="
              ? face(
                  key,
                  <AnimatePresence initial={false} mode="popLayout">
                    <motion.span
                      key={String(ready)}
                      initial={{ scale: 0.3, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.3, opacity: 0 }}
                      transition={reduce ? { duration: 0 } : SPRING}
                      className="drop-shadow-[0_1px_2px_rgb(0_0_0/0.45)]"
                    >
                      {ready ? <Check className="size-5" strokeWidth={3} aria-hidden /> : "="}
                    </motion.span>
                  </AnimatePresence>,
                  cn("amhra-static-mesh text-white hover:brightness-110", digits && "col-span-3"),
                )
              : face(key, key, key === "0" && !point ? "col-span-2" : undefined),
        )}
      </div>
    </Moving>
  )
}
