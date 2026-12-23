"use client"

import * as React from "react"
import { AnimatePresence, useReducedMotion } from "framer-motion"
import { Check, Delete, Grip } from "lucide-react"

import { useI18n } from "@/components/i18n/i18n-provider"
import { LANG_TAGS } from "@/lib/i18n/config"
import { INSIDE_BUTTON } from "@/components/ui/field"
import { PadKey, PadPanel, useOpened } from "@/components/ui/pad"
import { groupTyped, readTyped, UNIT_MS, writeSpan, writeTime, type TimeUnit } from "@/lib/time-span"
import { SlideHighlight } from "@/components/shared/slide-highlight"
import { WipeOut } from "@/components/shared/wipe-out"
import { cn } from "@/lib/utils"

const KEYS = ["7", "8", "9", "back", "4", "5", "6", ":", "1", "2", "3", ".", "00", "0", "done"] as const
type Key = (typeof KEYS)[number] | "clear"

const TYPED: Record<string, Key> = { ",": ".", ";": ":", "：": ":", Backspace: "back", Delete: "clear", Enter: "done" }

// From the end of a written time to its front
const UNITS: readonly TimeUnit[] = ["ms", "second", "minute", "hour", "day"]

const ALOUD = { ms: "millisecond", second: "second", minute: "minute", hour: "hour", day: "day" } as const

// Steps down and up for each unit
const NUDGES: Record<TimeUnit, readonly (readonly [number, TimeUnit])[]> = {
  ms: [[-1, "second"], [-0.1, "second"], [0.1, "second"], [1, "second"]],
  second: [[-10, "second"], [-1, "second"], [1, "second"], [10, "second"]],
  minute: [[-1, "hour"], [-10, "minute"], [10, "minute"], [1, "hour"]],
  hour: [[-6, "hour"], [-1, "hour"], [1, "hour"], [6, "hour"]],
  day: [[-7, "day"], [-1, "day"], [1, "day"], [7, "day"]],
}

/**
 * A pad for times inside a song. Digits fill up from the seconds, so 1 2 3 is
 * 1:23; "." goes on with the milliseconds, also of the time already there.
 * It only has the keys its `unit` needs. Pressing the hours, minutes, seconds
 * or milliseconds above the keys types over only those, then over the next.
 */
export function TimePad({
  open,
  setOpen,
  disabled,
  ...pad
}: {
  ms: number
  max: number
  hours: boolean
  unit: TimeUnit
  field: React.RefObject<HTMLInputElement | null>
  box: React.RefObject<HTMLElement | null>
  open: boolean
  setOpen: (open: boolean) => void
  disabled?: boolean
  onChange: (ms: number) => void
}) {
  const { t } = useI18n()
  const keep = React.useRef<() => void>(null)
  const opened = useOpened(open)
  return (
    <>
      {/* With a finger, the field itself opens it */}
      <button
        type="button"
        aria-label={t("numpad.openTime")}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          if (open) keep.current?.()
          setOpen(!open)
        }}
        className={cn(INSIDE_BUTTON, "size-8 aria-expanded:bg-ink/[0.08] aria-expanded:text-ink pointer-coarse:sr-only")}
      >
        <Grip className="size-4" aria-hidden />
      </button>
      <AnimatePresence>{open && <Pad key={opened} {...pad} keep={keep} close={() => setOpen(false)} />}</AnimatePresence>
    </>
  )
}

function Pad({
  ms,
  max,
  hours,
  unit,
  field,
  box,
  keep,
  close,
  onChange,
}: {
  ms: number
  max: number
  hours: boolean
  unit: TimeUnit
  field: React.RefObject<HTMLInputElement | null>
  box: React.RefObject<HTMLElement | null>
  /** For the button, to save before it closes the pad */
  keep: React.RefObject<(() => void) | null>
  close: () => void
  onChange: (ms: number) => void
}) {
  const { t, lang } = useI18n()
  // The time there is, until something is typed over it
  const [now, setNow] = React.useState(ms)
  const [typed, setTyped] = React.useState<string | null>(null)
  // Untouched, the pad must not write back the time it opened with
  const touched = React.useRef(false)
  // What AC just cleared, while it is wiped away
  const reduce = useReducedMotion()
  const [gone, setGone] = React.useState<{ text: string; key: number } | null>(null)
  const [lit, setLit] = React.useState<Key | null>(null)
  // The part that is typed over, and what was typed there so far
  const [editing, setEditing] = React.useState<{ of: TimeUnit; typed: string } | null>(null)

  const read = typed === null ? now : readTyped(typed, unit)
  const fitted = Math.min(Math.max(read, 0), max)
  const [whole, part] = (typed ?? "").split(".")
  const colons = unit === "hour" || unit === "day" ? 0 : unit === "minute" || !hours ? 1 : 2
  const can = (key: Key) => {
    // On to the next part, if there is one
    if (editing && (key === ":" || key === ".")) return editing.of !== unit
    if (key === ":") return typed !== null && part === undefined && /\d$/.test(whole) && whole.split(":").length <= colons
    if (key === ".") return unit === "ms" && part === undefined
    return true
  }

  function save() {
    if (touched.current && fitted !== ms) onChange(fitted)
    touched.current = false
  }
  React.useImperativeHandle(keep, () => save)

  /** Goes on with one part of the time there is */
  function edit(of: TimeUnit | null) {
    setNow(fitted)
    setTyped(null)
    setGone(null)
    setEditing(of && { of, typed: "" })
  }

  function pressPart({ of, typed: before }: { of: TimeUnit; typed: string }, key: Key) {
    const next = UNITS[UNITS.indexOf(of) - 1]
    const after = of === unit ? null : next
    if (key === ":" || key === ".") return edit(after)
    // Days, and hours that nothing larger follows, can take three
    const size = of === "ms" || !colons ? 3 : 2
    const digits = key === "back" ? before.slice(0, -1) : (before + key).slice(0, size)
    // Milliseconds fill up from the front, as they do after a point
    const amount = Number(of === "ms" ? digits.padEnd(3, "0") : digits)
    const above = of === "day" || of === "hour" || (of === "minute" && !hours) ? Infinity : of === "ms" ? 1000 : 60
    if (amount >= above) return
    const one = UNIT_MS[of]
    const current = Math.floor(fitted / one) % above
    setNow(fitted + (amount - current) * one)
    // Full, also if any further digit would be too many
    const full = digits.length === size || (of !== "ms" && amount * 10 >= above)
    setEditing(full && key !== "back" && after ? { of: after, typed: "" } : { of, typed: full && key !== "back" ? "" : digits })
  }

  function press(key: Key) {
    if (!can(key)) return
    if (key !== "done") touched.current = true
    if (editing && key !== "done" && key !== "clear") return pressPart(editing, key)
    setEditing(null)
    if (key === "done") {
      save()
      close()
      field.current?.focus()
      return
    }
    if (key === "clear") {
      if (typed !== "" && !reduce) setGone({ text: lead + shown, key: (gone?.key ?? 0) + 1 })
      setTyped("")
      return
    }
    setGone(null)
    if (key === "back") return setTyped(typed === null ? "" : typed.slice(0, -1))
    // Only the milliseconds of the time there is are typed anew
    if (key === ".") return setTyped(typed === null ? `${writeSpan(now, 0)}.` : `${typed}.`)
    // The first colon keeps the digits where they are, rather than in pairs
    if (key === ":") return setTyped(`${groupTyped(whole, unit)}:`)
    const next = (typed ?? "") + key
    const [a, b] = next.split(".")
    if (b !== undefined) return setTyped(`${a}.${b.slice(0, 3)}`)
    if (a.includes(":")) {
      // Two digits after a colon, no more
      if (a.split(":").at(-1)!.length <= 2) setTyped(next)
      return
    }
    // Zeros in front say nothing yet
    const digits = a.replace(/^0+(?=\d)/, "")
    if (digits.length <= (colons + 1) * 2 + (colons ? 0 : 1)) setTyped(digits)
  }

  function nudge(by: number) {
    touched.current = true
    setNow(Math.min(Math.max(fitted + by, 0), max))
    setTyped(null)
  }

  const shown = typed === null ? writeTime(now, unit, hours) : groupTyped(typed, unit)
  const fraction = unit === "ms" ? ".000" : ""
  // What was not typed, in gray
  const rest =
    typed === null ? "" : part !== undefined ? "000".slice(part.length) : `${shown.endsWith(":") ? "00" : ""}${fraction}`
  const lead = typed !== null && colons && !shown.includes(":") ? `0:${shown.split(".")[0].length < 2 ? "0" : ""}` : ""
  // Cut at the ":" and "." into parts to press, each with its typed and its gray letters
  const pieces = (lead + shown + rest).split(/([:.])/).reduce<{ text: string; from: number; face: React.ReactNode }[]>((all, text) => {
    const from = all.length ? all[all.length - 1].from + all[all.length - 1].text.length : 0
    const start = Math.min(Math.max(lead.length - from, 0), text.length)
    const end = Math.max(Math.min(lead.length + shown.length - from, text.length), start)
    const gray = (letters: string) => letters && <span className="text-zinc-500">{letters}</span>
    return [...all, { text, from, face: <>{gray(text.slice(0, start))}{text.slice(start, end)}{gray(text.slice(end))}</> }]
  }, [])
  const final = writeTime(fitted, unit, hours)
  const differs = fitted !== read || (typed !== null && lead + shown + rest !== final)

  const face = (key: Key, label: React.ReactNode, className?: string, colourful?: boolean) => (
    <PadKey
      key={key}
      label={key === "back" ? t("numpad.back") : key === "clear" ? t("numpad.clear") : key === "done" ? t("numpad.done") : undefined}
      strong={/\d/.test(key)}
      lit={lit === key}
      colourful={colourful}
      disabled={!can(key)}
      onPress={() => press(key)}
      className={className}
    >
      {label}
    </PadKey>
  )

  return (
    <PadPanel
      label={t("numpad.dialogTime")}
      anchor={box}
      back={field}
      field={field}
      save={save}
      close={close}
      onType={(pressed) => {
        const typedKey = TYPED[pressed] ?? pressed
        const key = (["clear", ...KEYS] as Key[]).find((k) => k === typedKey)
        if (!key) return false
        setLit(key)
        press(key)
        return true
      }}
      onTyped={() => setLit(null)}
      className="w-64"
    >
      <div className="mb-3 flex items-end gap-2">
        {face("clear", "AC", "h-9 w-11 shrink-0 text-sm")}
        <div className="relative min-w-0 flex-1 text-right tabular-nums">
          <div className={cn("relative whitespace-nowrap text-2xl font-semibold leading-8 transition-opacity duration-200", gone && "opacity-0 duration-0")}>
            <SlideHighlight selector='[aria-pressed="true"]' className="rounded-lg bg-ink/[0.14] shadow-[0_0_14px_-3px_rgb(92_225_255/0.7)]" />
            {pieces.map((piece, i) => {
              if (i % 2) return <React.Fragment key={pieces.length - i}>{piece.face}</React.Fragment>
              const of = UNITS[UNITS.indexOf(unit) + (pieces.length - 1 - i) / 2]
              const on = editing?.of === of
              return (
                <button
                  key={pieces.length - i}
                  type="button"
                  aria-label={new Intl.NumberFormat(LANG_TAGS[lang], { style: "unit", unit: ALOUD[of], unitDisplay: "long" }).format(Number(piece.text) || 0)}
                  aria-pressed={on}
                  // The pad keeps the focus, so the keyboard goes on working
                  onPointerDown={(event) => event.pointerType === "mouse" && event.preventDefault()}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => edit(on ? null : of)}
                  className="relative z-10 -mx-0.5 min-w-3 touch-manipulation rounded-lg px-0.5 transition-colors hover:text-sky-300 focus-visible:ring-2 focus-visible:ring-sky-300/60 focus-visible:outline-hidden"
                >
                  {piece.face}
                </button>
              )
            })}
          </div>
          {gone && (
            <WipeOut key={gone.key} done={() => setGone(null)} className="bottom-auto right-0 h-8 max-w-full text-2xl font-semibold">
              {gone.text}
            </WipeOut>
          )}
          <div aria-live="polite" className={cn("h-5 truncate text-sm", fitted !== read ? "text-amber-300" : "text-zinc-400")}>
            {differs && `→ ${final}`}
          </div>
        </div>
      </div>
      <div className="mb-2 grid grid-cols-4 gap-2">
        {NUDGES[unit].map(([by, of]) => (
          <PadKey key={`${by}${of}`} disabled={by < 0 ? fitted <= 0 : fitted >= max} onPress={() => nudge(by * UNIT_MS[of])} className="h-8 rounded-lg text-xs">
            {new Intl.NumberFormat(LANG_TAGS[lang], { style: "unit", unit: of, unitDisplay: "narrow", signDisplay: "always" }).format(by)}
          </PadKey>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {KEYS.filter((key) => (key !== ":" || colons) && (key !== "." || unit === "ms")).map((key) =>
          key === "back"
            ? face(key, <Delete className="size-5" aria-hidden />)
            : key === "done"
              ? face(key, <Check className="size-5 drop-shadow-[0_1px_2px_rgb(0_0_0/0.45)]" strokeWidth={3} aria-hidden />, !colons ? "col-start-4 row-span-3 row-start-2 h-full" : unit === "ms" ? "col-span-2" : "col-start-4 row-span-2 row-start-3 h-full", true)
              : face(key, key, key === "0" && unit !== "ms" ? "col-span-2" : undefined),
        )}
      </div>
    </PadPanel>
  )
}
