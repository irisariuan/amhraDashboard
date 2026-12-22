"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Calculator, Check, Delete, Grip } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { SPRING } from "@/components/shared/slide-highlight"
import { INSIDE_BUTTON } from "@/components/ui/field"
import { PadKey, PadPanel, useOpened } from "@/components/ui/pad"
import { calculate, fit } from "@/lib/calculate"
import { WipeOut } from "@/components/shared/wipe-out"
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

// In full, as `calculate` cannot read the "e" of 3.3e-7
const digitsOf = (n: number) => n.toLocaleString("en", { useGrouping: false, maximumFractionDigits: 10 })
const show = (n: number) => digitsOf(n).replace("-", "−")

/** Puts the number of an open pad in the field. `more` if the caller changes the field further, and tells it when done */
export type KeepPad = (more?: boolean) => void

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
  keep,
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
  /** For the field, to save what is on the pad before it closes it */
  keep: React.RefObject<KeepPad | null>
  open: boolean
  setOpen: (open: boolean) => void
  disabled?: boolean
}) {
  const t = useT()
  const button = React.useRef<HTMLButtonElement>(null)
  const opened = useOpened(open)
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
        onClick={() => {
          if (open) keep.current?.()
          setOpen(!open)
        }}
        className={cn(INSIDE_BUTTON, "ml-1 size-8 aria-expanded:bg-ink/[0.08] aria-expanded:text-ink")}
      >
        <Icon className="size-4" aria-hidden />
      </button>
      <AnimatePresence>{open && <NumpadPanel key={opened} mode={mode} decimal={decimal} input={input} put={put} keep={keep} button={button} close={() => setOpen(false)} />}</AnimatePresence>
    </>
  )
}

/** The pad itself, for a place that opens it some other way than with a button */
export function NumpadPanel({
  mode,
  decimal,
  input,
  put,
  keep,
  button,
  close,
}: {
  mode: NumpadMode
  /** Whether there is a "." key; left out, "digits" has it where the field takes parts of a number */
  decimal?: boolean
  input: React.RefObject<HTMLInputElement | null>
  /** Writes a number into the field */
  put: (value: string) => void
  keep: React.RefObject<KeepPad | null>
  /** What it sits at, and what gets the focus back */
  button: React.RefObject<HTMLElement | null>
  close: () => void
}) {
  const t = useT()
  const reduce = useReducedMotion()
  const line = React.useRef<HTMLDivElement>(null)
  const [limits] = React.useState(() => ({
    min: input.current?.min ?? "",
    max: input.current?.max ?? "",
    step: input.current?.step ?? "",
  }))
  const [sum, setSum] = React.useState(() => (input.current?.value ?? "").replace("-", "−"))
  // The number shown is a finished one, so typing starts a new sum
  // What AC just cleared, while it is wiped away
  const [gone, setGone] = React.useState<{ text: string; key: number } | null>(null)
  const [whole, setWhole] = React.useState(true)
  // Untouched, the pad must not write back the number it opened with
  const touched = React.useRef(false)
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

  /** Puts the answer in the field, if there is one */
  function save(more?: boolean) {
    const el = input.current
    if (!el || !touched.current || (sum !== "" && fitted === null)) return
    touched.current = false
    const value = fitted === null || sum === "" ? "" : digitsOf(fitted)
    if (value === el.value) return
    put(value)
    if (more) return
    // Fields that save when they are left are not focused here. After the
    // caller has heard of the new value
    setTimeout(() => {
      if (document.activeElement !== el) el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })
  }

  React.useImperativeHandle(keep, () => save)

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
        touched.current = true
        setSum(show(fitted))
        setWhole(true)
      }
      return
    }
    touched.current = true
    setWhole(false)
    if (key === "clear") {
      if (sum && !reduce) setGone({ text: sum, key: (gone?.key ?? 0) + 1 })
      setSum("")
      return
    }
    setGone(null)
    if (key === "sign") setSum(sum.startsWith("−") ? sum.slice(1) : `−${sum}`)
    else if (key === "back") setSum(sum.slice(0, -1))
    else setSum(add(sum, key, whole))
  }

  const face = (key: Key, label: React.ReactNode, className?: string, colourful?: boolean) => (
    <PadKey
      key={key}
      label={
        key === "back" ? t("numpad.back") : key === "clear" ? t("numpad.clear") : key === "sign" ? t("numpad.sign") : key === "=" ? t(ready ? "numpad.done" : "numpad.equals") : undefined
      }
      strong={/[\d.]/.test(key)}
      lit={lit === key}
      colourful={colourful}
      onPress={() => press(key)}
      className={className}
    >
      {label}
    </PadKey>
  )

  return (
    <PadPanel
      label={t(digits ? "numpad.dialogDigits" : "numpad.dialog")}
      anchor={button}
      back={button}
      field={input}
      save={save}
      close={close}
      onType={(pressed) => {
        const typed = TYPED[pressed] ?? pressed
        const key = negative && typed === "−" ? "sign" : ["clear", ...keys].find((k) => k === typed)
        if (!key) return false
        setLit(key as Key)
        press(key as Key)
        return true
      }}
      onTyped={() => setLit(null)}
      className={digits ? "w-56" : "w-64"}
    >
      <div className="mb-3 flex items-end gap-2">
        {face("clear", "AC", "h-9 w-11 shrink-0 text-sm")}
        {negative && face("sign", "±", "h-9 w-11 shrink-0")}
        <div className="relative min-w-0 flex-1 text-right tabular-nums">
          <div ref={line} className="overflow-x-auto whitespace-nowrap text-2xl font-semibold leading-8 [scrollbar-width:none]">
            {sum || <span className={cn("text-zinc-500 transition-colors duration-200", gone && "text-transparent duration-0")}>–</span>}
          </div>
          {gone && (
            <WipeOut key={gone.key} done={() => setGone(null)} className="bottom-auto right-0 h-8 max-w-full text-2xl font-semibold">
              {gone.text}
            </WipeOut>
          )}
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
                  digits ? "col-span-3" : undefined,
                  true,
                )
              : face(key, key, key === "0" && !point ? "col-span-2" : undefined),
        )}
      </div>
    </PadPanel>
  )
}
