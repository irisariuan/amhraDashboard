"use client"

import * as React from "react"
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion"
import { CalendarIcon, ChevronLeft, ChevronRight, Clock, Eraser } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Moving } from "@/components/shared/motion-blur"
import { SlideHighlight, SOFT_SPRING, SPRING } from "@/components/shared/slide-highlight"
import { Button } from "@/components/ui/button"
import { FULL, PullEdge, STOP, usePullToPage } from "@/components/ui/pull-to-page"
import { TimeWheel, typedDigit, type TimeWheelHandle } from "@/components/ui/time-wheel"
import { useOnScreen } from "@/hooks/use-on-screen"
import { LANG_TAGS } from "@/lib/i18n/config"
import { WipeOut } from "@/components/shared/wipe-out"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useContextActions } from "@/hooks/use-context-actions"
import { cn } from "@/lib/utils"

// Values use the same "YYYY-MM-DDTHH:mm" local format as <input type="datetime-local">,
// so callers keep reading them with new Date(value) in the viewer's zone.
const pad = (n: number) => String(n).padStart(2, "0")

/** The smallest unit a time is picked in */
export type TimeUnit = "minute" | "second" | "ms"
const UNITS: Record<TimeUnit, number> = { minute: 60_000, second: 1000, ms: 1 }

function toValue(d: Date, unit: TimeUnit = "minute"): string {
  const second = unit === "minute" ? "" : `:${pad(d.getSeconds())}`
  const ms = unit === "ms" ? `.${String(d.getMilliseconds()).padStart(3, "0")}` : ""
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}${second}${ms}`
}

function parseValue(value: string | undefined, unit: TimeUnit = "minute"): Date | null {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?/)
  if (!m) return null
  const second = unit === "minute" ? 0 : +(m[6] ?? 0)
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], second, unit === "ms" ? +(m[7] ?? "0").padEnd(3, "0") : 0)
}

/** Hour, minute, second and millisecond */
type Time = [number, number, number, number]
const timeOf = (d: Date): Time => [d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()]
const at = (d: Date, time: Time) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), ...time)

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
const addDays = (d: Date, n: number, keepTime = false) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, ...(keepTime ? timeOf(d) : []))
const sameDay = (a: Date | null, b: Date | null) =>
  !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
const daysApart = (from: Date, to: Date) =>
  Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000)
// Weeks of <input type="week"> start on Monday, and belong to the year their Thursday is in
const weekOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))
function weekNumber(d: Date): [number, number] {
  const thursday = addDays(weekOf(d), 3)
  return [thursday.getFullYear(), 1 + Math.round(daysApart(weekOf(new Date(thursday.getFullYear(), 0, 4)), weekOf(d)) / 7)]
}
const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`

// Same day of month, pulled back to the month's last day when it has fewer
function addMonths(d: Date, n: number): Date {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate()
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last))
}

// First day of the week from the locale where the browser knows it, else Sunday
function weekStart(tag: string): number {
  try {
    const locale = new Intl.Locale(tag) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number }
      weekInfo?: { firstDay: number }
    }
    const first = locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay
    if (first) return first % 7
  } catch {
    // Older engines: fall through
  }
  return 0
}

const monthsApart = (from: Date, to: Date) =>
  (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth()
// The day of the calendar at a place on the screen
function dayUnder({ clientX, clientY }: { clientX: number; clientY: number }): Date | null {
  const day = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-day]")?.dataset.day
  return day ? new Date(Number(day)) : null
}

// Lengths offered for a range, in the units Intl can write in any language
const LENGTHS = [
  [1, "hour"],
  [1, "day"],
  [7, "day"],
  [30, "day"],
] as const

// What the calendar shows: the days of a month, the months of a year, or years
type Mode = "days" | "months" | "years"
const YEARS = 12

/**
 * What is picked. Each kind has the value of the <input> of that type; in here
 * they are all moments: a day at midnight, a month at its first day, a week at
 * its Monday, a time on a day of its own.
 */
type Kind = "datetime" | "date" | "time" | "month" | "week"
const TIME_DAY = "2000-01-01"

const FORMS: Record<Kind, { read: (value: string, last?: boolean) => string; write: (value: string) => string }> = {
  datetime: { read: (value) => value, write: (value) => value },
  date: { read: (value, last) => `${value}T${last ? "23:59" : "00:00"}`, write: (value) => value.slice(0, 10) },
  time: { read: (value) => `${TIME_DAY}T${value}`, write: (value) => value.slice(11) },
  month: {
    read: (value, last) => {
      const [year, month] = value.split("-").map(Number)
      return last ? toValue(new Date(year, month, 0, 23, 59)) : `${value}-01T00:00`
    },
    write: (value) => value.slice(0, 7),
  },
  week: {
    read: (value, last) => {
      const [, year, week] = value.match(/^(\d{4})-W(\d{2})$/) ?? []
      if (!year) return ""
      const monday = addDays(weekOf(new Date(+year, 0, 4)), (+week - 1) * 7)
      return toValue(last ? new Date(addDays(monday, 7).getTime() - 60_000) : monday)
    },
    write: (value) => {
      const d = parseValue(value)
      if (!d) return ""
      const [year, week] = weekNumber(d)
      return `${year}-W${pad(week)}`
    },
  },
}

export interface DateTimeRange {
  start: string
  end: string
}

interface FieldProps {
  min?: string
  max?: string
  disabled?: boolean
  required?: boolean
  id?: string
  /** Goes on the outer box, so layout classes like flex-1 apply */
  className?: string
  placeholder?: string
  "aria-label"?: string
  "aria-labelledby"?: string
}

/**
 * Amhra's date and time field: a dark trigger that opens a calendar with
 * time wheels under it. Drop-in for <input type="datetime-local">. `unit` is the
 * smallest one to pick: with "second" or "ms" there are more wheels, and the
 * value goes on as in 2026-12-24T20:30:15.250.
 */
export function DateTimePicker({
  value,
  onChange,
  ...field
}: FieldProps & { value: string; onChange: (value: string) => void; unit?: TimeUnit }) {
  return <Picker {...field} values={[value]} onPick={([picked]) => onChange(picked)} />
}

/**
 * The same field for a period: a start and an end. Click one day and then
 * another, or drag across the days; each end has its own time.
 */
export function DateTimeRangePicker({
  value,
  onChange,
  ...field
}: FieldProps & { value: DateTimeRange; onChange: (value: DateTimeRange) => void; unit?: TimeUnit }) {
  return (
    <Picker {...field} values={[value.start, value.end]} onPick={([start, end = ""]) => onChange({ start, end })} />
  )
}

type OneProps = FieldProps & { value: string; onChange: (value: string) => void }

function OnePicker({ kind, value, onChange, min, max, ...field }: OneProps & { kind: Kind; unit?: TimeUnit }) {
  const { read, write } = FORMS[kind]
  return (
    <Picker
      {...field}
      kind={kind}
      values={[value && read(value)]}
      min={min && read(min)}
      max={max && read(max, true)}
      onPick={([picked]) => onChange(picked && write(picked))}
    />
  )
}

/** A day, for <input type="date">: "2026-12-24" */
export const DatePicker = (props: OneProps) => <OnePicker kind="date" {...props} />
/** A time of day, for <input type="time">: "20:30", or down to `unit` */
export const TimePicker = (props: OneProps & { unit?: TimeUnit }) => <OnePicker kind="time" {...props} />
/** A month, for <input type="month">: "2026-12" */
export const MonthPicker = (props: OneProps) => <OnePicker kind="month" {...props} />
/** A week from Monday to Sunday, for <input type="week">: "2026-W52" */
export const WeekPicker = (props: OneProps) => <OnePicker kind="week" {...props} />

// While dragging: px from the side of the calendar that count as its margin,
// and how long (s) to hold there before the page turns
const EDGE = 8
const HOLD = 0.6
const TITLE =
  "rounded-md px-1.5 py-0.5 transition-colors duration-150 hover:bg-ink/[0.08] hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"

const ICON = { className: "size-4 shrink-0 text-zinc-400", "aria-hidden": true }
const HINTS = {
  datetime: "dateTime.placeholder",
  date: "dateTime.datePlaceholder",
  time: "dateTime.timePlaceholder",
  month: "dateTime.monthPlaceholder",
  week: "dateTime.weekPlaceholder",
} as const

/** All the fields: one value picks a moment, two pick a start and an end */
function Picker({
  kind = "datetime",
  unit = "minute",
  values,
  onPick,
  min,
  max,
  disabled,
  required,
  id,
  className,
  placeholder,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
}: FieldProps & {
  kind?: Kind
  unit?: TimeUnit
  values: [string] | [string, string]
  onPick: (values: string[]) => void
}) {
  const t = useT()
  const tag = LANG_TAGS[t.lang]
  const reduce = useReducedMotion()
  const panelId = React.useId()

  const range = values.length === 2
  // With a time there is more to set after the day; else one click is the pick
  const hasTime = kind === "datetime" || kind === "time"
  // The page the picking is done on; the others lead to it
  const home: Mode = kind === "month" ? "months" : "days"
  // The end being picked: 0 is the start (or the only moment), 1 the end
  const [active, setActive] = React.useState(0)
  const write = (d: Date) => toValue(d, unit)
  // Seconds or less take more room
  const fine = hasTime && unit !== "minute"
  const dates = values.map((value) => parseValue(value, unit))
  const [from, to = null] = dates
  const selected = dates[active]
  // The day under the pointer, which the band reaches for until an end is picked
  const [hover, setHover] = React.useState<Date | null>(null)
  // A drag across the days: `moving` is the end that follows the pointer (its
  // time stays), `fixed` the other one
  const drag = React.useRef<{ id: number; at: Date; moving: Date; fixed: Date | null; moved: boolean; x: number } | null>(null)
  const swallowClick = React.useRef(false)
  // Side of the calendar a drag is held at, where the months flip along
  const [edge, setEdge] = React.useState<1 | -1 | 0>(0)
  // How long it has been held there, drawn as a pull past that side
  const hold = useMotionValue(0)
  const [holding, setHolding] = React.useState(false)
  const [holdLevel, setHoldLevel] = React.useState(0)
  const minDate = parseValue(min, unit)
  const maxDate = parseValue(max, unit)

  const [open, setOpen] = React.useState(false)
  const [view, setView] = React.useState(() => monthStart(selected ?? new Date(2000, 0, 1)))
  const [focusDay, setFocusDay] = React.useState(() => startOfDay(selected ?? new Date(2000, 0, 1)))
  const [today, setToday] = React.useState<Date | null>(null)
  const [mode, setMode] = React.useState<Mode>(home)
  // How the next page comes in: from a side (way), or from further out or in
  const [move, setMove] = React.useState({ way: 1, zoom: 0 })
  // Where the wheels stand before a time is picked
  const [suggested, setSuggested] = React.useState<[number, number]>([0, 0])

  const rootRef = React.useRef<HTMLDivElement>(null)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const panelRef = React.useRef<HTMLDivElement>(null)
  const gridRef = React.useRef<HTMLDivElement>(null)
  const calendarRef = React.useRef<HTMLDivElement>(null)
  // Hour, minute, second and millisecond
  const wheelRefs = React.useRef<(TimeWheelHandle | null)[]>([])
  // Set when the roving day should take focus after the next render
  const wantFocus = React.useRef(false)

  const fmt = React.useMemo(() => {
    const day = { year: "numeric", month: "short", day: "numeric" } as const
    const clock: Intl.DateTimeFormatOptions = {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      ...(fine && { second: "2-digit" }),
      ...(unit === "ms" && { fractionalSecondDigits: 3 }),
    }
    return {
      trigger: new Intl.DateTimeFormat(
        tag,
        fine
          ? { ...(kind === "datetime" && day), ...clock }
          : kind === "datetime"
          ? { dateStyle: "medium", timeStyle: "short" }
          : kind === "time"
            ? { timeStyle: "short" }
            : kind === "month"
              ? { year: "numeric", month: "long" }
              : { dateStyle: "medium" },
      ),
      end: new Intl.DateTimeFormat(tag, { month: "short", day: "numeric", ...clock }),
      day: new Intl.DateTimeFormat(tag, { month: "short", day: "numeric" }),
      clock: new Intl.DateTimeFormat(tag, clock),
      month: new Intl.DateTimeFormat(tag, { year: "numeric", month: "long" }),
      monthShort: new Intl.DateTimeFormat(tag, { month: "short" }),
      year: new Intl.DateTimeFormat(tag, { year: "numeric" }),
      weekday: new Intl.DateTimeFormat(tag, { weekday: "narrow" }),
      weekdayLong: new Intl.DateTimeFormat(tag, { weekday: "long" }),
      full: new Intl.DateTimeFormat(tag, { dateStyle: "full" }),
    }
  }, [tag, kind, unit, fine])
  const firstWeekday = React.useMemo(() => (kind === "week" ? 1 : weekStart(tag)), [tag, kind])

  function clamp(d: Date): Date {
    if (minDate && d < minDate) return minDate
    if (maxDate && d > maxDate) return maxDate
    return d
  }

  function dayDisabled(d: Date): boolean {
    if (minDate && addDays(d, 1) <= startOfDay(minDate)) return true
    if (maxDate && d > maxDate) return true
    return false
  }

  function showMonthOf(d: Date) {
    const next = monthStart(d)
    if (next.getTime() === view.getTime()) return
    setMove({ way: next > view ? 1 : -1, zoom: 0 })
    setView(next)
  }

  const firstYear = Math.floor(view.getFullYear() / YEARS) * YEARS
  // Turns the calendar to the next or last page: a month, a year or 12 years
  const pageMonths = { days: 1, months: 12, years: YEARS * 12 }[mode]
  const pageStart =
    mode === "days" ? view : new Date(mode === "months" ? view.getFullYear() : firstYear, 0, 1)
  // Pages with no day to pick are not worth turning to
  const canFlip = (way: 1 | -1) =>
    way > 0
      ? !maxDate || addMonths(pageStart, pageMonths) <= maxDate
      : !minDate || pageStart > minDate
  function flip(way: 1 | -1) {
    setMove({ way, zoom: 0 })
    // A swipe takes away the page the focus was on
    if (calendarRef.current?.contains(document.activeElement)) wantFocus.current = true
    setView(addMonths(view, way * pageMonths))
    setFocusDay(addMonths(focusDay, way * pageMonths))
  }

  function show(next: Mode) {
    const order: Mode[] = ["days", "months", "years"]
    setMove({ way: 1, zoom: order.indexOf(next) - order.indexOf(mode) })
    setMode(next)
    wantFocus.current = true
  }

  // A month or year picked from the list; the day only changes on a click
  function pickPage(d: Date) {
    if (kind === "month" && mode === "months") {
      apply(d)
      return close(true)
    }
    setView(monthStart(d))
    setFocusDay(addMonths(focusDay, monthsApart(monthStart(focusDay), d)))
    show(home)
  }

  function look(d: Date) {
    setFocusDay(startOfDay(d))
    showMonthOf(d)
  }

  // Changes the moment being picked. In a range the end stays after the start
  function apply(d: Date) {
    // Times all sit on one day: past midnight they start over
    let c = clamp(kind === "time" ? at(new Date(2000, 0, 1), timeOf(d)) : d)
    if (!range) onPick([write(c)])
    else if (active === 1) {
      if (from && c <= from) c = clamp(new Date(from.getTime() + UNITS[unit]))
      onPick([values[0], write(c)])
    } else {
      // A start moved past the end takes the end along, so the length stays
      const end = from && to && c >= to ? clamp(new Date(c.getTime() + to.getTime() - from.getTime())) : to
      onPick([write(c), end ? write(end) : ""])
    }
    look(c)
  }

  function pickRange(start: Date, end: Date | null, next: number) {
    const first = clamp(start)
    const last = end && clamp(end)
    onPick([write(first), last ? write(last) : ""])
    setActive(next)
    look(next === 1 && last ? last : first)
  }

  function showEnd(which: number) {
    setActive(which)
    const d = dates[which]
    if (mode !== "days") show("days")
    if (d) look(d)
  }

  function openPanel() {
    if (disabled) return
    const now = new Date()
    setToday(startOfDay(now))
    setSuggested(hasTime ? defaultTime() : [0, 0])
    // A range with only its start picked goes on with the end
    const which = range && from && !to ? 1 : 0
    setActive(which)
    setHover(null)
    const start = dates[which] ?? from ?? clamp(now)
    setView(monthStart(start))
    setFocusDay(startOfDay(start))
    setMode(home)
    wantFocus.current = true
    setOpen(true)
  }

  const close = React.useCallback((returnFocus: boolean) => {
    setOpen(false)
    if (returnFocus) triggerRef.current?.focus()
  }, [])

  const pageKey = mode === "days" ? monthKey(view) : mode === "months" ? `m${view.getFullYear()}` : `y${firstYear}`
  const { pull, pulling, blocked, level, translate } = usePullToPage({
    scroller: calendarRef,
    ready: open,
    canGo: canFlip,
    onTurn: flip,
  })

  // Moves focus to the roving day once it's on screen
  React.useEffect(() => {
    if (!open || !wantFocus.current) return
    wantFocus.current = false
    if (!gridRef.current) return wheelRefs.current[0]?.focus()
    gridRef.current
      .querySelector<HTMLButtonElement>(`[data-page="${pageKey}"] [tabindex="0"]`)
      ?.focus()
  })

  useOnScreen({ open, anchor: triggerRef, popup: panelRef })

  // Clicks outside close it, leaving focus where the click put it
  React.useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close(false)
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [open, close])

  // A time for a day picked before any time was: the next quarter hour. Late in
  // the evening the next minute, as today has no more quarters
  function defaultTime(): [number, number] {
    const n = new Date()
    const next = n.getHours() * 60 + n.getMinutes() + 1
    const quarter = Math.ceil(next / 15) * 15
    const at = quarter < 24 * 60 ? quarter : Math.min(next, 24 * 60 - 1)
    return [Math.floor(at / 60), at % 60]
  }

  function pickDay(d: Date) {
    if (dayDisabled(d)) return
    if (!range) {
      apply(kind === "week" ? weekOf(d) : withTime(d, selected))
      if (!hasTime) close(true)
      return
    }
    setHover(null)
    if (active === 0 || !from) {
      const start = withTime(d, from)
      // An end before the new start is no longer one
      return pickRange(start, to && to > start ? to : null, 1)
    }
    const end = withTime(d, to ?? from)
    // Picked backwards: the earlier day becomes the start
    if (daysApart(from, end) < 0) return pickRange(end, from, 1)
    pickRange(from, end > from ? end : new Date(from.getTime() + 3_600_000), 1)
  }

  const withTime = (d: Date, time: Date | null) => at(d, time ? timeOf(time) : [...suggested, 0, 0])

  // The picked day or week, or the start and end of a range, can be dragged to
  // another day. In a range, dragging from any other day makes a new one; a
  // finger only takes the ends
  function onDragStart(event: React.PointerEvent) {
    swallowClick.current = false
    const at = dayUnder(event)
    if (mode !== "days" || !at || event.button !== 0 || drag.current || dayDisabled(at)) return
    const id = event.pointerId
    if (!range) {
      if (from && isPicked(at)) drag.current = { id, at, moving: from, fixed: null, moved: false, x: event.clientX }
      return
    }
    if (to && sameDay(at, to)) drag.current = { id, at, moving: to, fixed: from, moved: false, x: event.clientX }
    else if (from && sameDay(at, from)) drag.current = { id, at, moving: from, fixed: to, moved: false, x: event.clientX }
    else if (event.pointerType !== "touch")
      drag.current = { id, at, moving: to ?? withTime(at, from), fixed: withTime(at, from), moved: false, x: event.clientX }
  }

  /** Is it the picked day, or in the picked week? */
  const isPicked = (d: Date) => !!from && sameDay(kind === "week" ? weekOf(d) : d, from)

  function onDragMove(event: React.PointerEvent<HTMLElement>) {
    if (mode !== "days") return
    const now = drag.current
    const at = dayUnder(event)
    if (!now) {
      if (range && event.pointerType !== "touch") setHover(at)
      return
    }
    if (now.id !== event.pointerId) return
    const box = event.currentTarget.getBoundingClientRect()
    const top = gridRef.current?.getBoundingClientRect().top ?? box.top
    const { clientX: x, clientY: y } = event
    // A press on a day beside the margin is not yet a drag into it
    const dragged = now.moved || Math.abs(x - now.x) > 6 || at === null
    const side = !dragged ? 0 : x > box.right - EDGE ? 1 : x < box.left + EDGE ? -1 : y > box.bottom + 4 ? 1 : y < top - 4 ? -1 : 0
    if (side !== edge) {
      setEdge(side)
      if (side) {
        setHolding(true)
        setHoldLevel(Math.min(Math.max(y - box.top, 28), box.height - 28))
      }
    }
    if (side && !now.moved) {
      now.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    if (!at || sameDay(at, now.at) || dayDisabled(at)) return
    now.at = at
    if (!now.moved) {
      now.moved = true
      setHover(null)
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    if (!range) {
      onPick([write(clamp(kind === "week" ? weekOf(at) : withTime(at, now.moving)))])
      return
    }
    let moving = clamp(withTime(at, now.moving))
    // Both at the same moment would be no range
    if (now.fixed && moving.getTime() === now.fixed.getTime()) moving = clamp(new Date(moving.getTime() + 3_600_000))
    // Dragged past the other end, the two change places
    const [start, end] = now.fixed && now.fixed < moving ? [now.fixed, moving] : [moving, now.fixed]
    onPick([write(start), end ? write(end) : ""])
    setActive(end === moving ? 1 : 0)
  }

  function onDragEnd(event: React.PointerEvent) {
    const now = drag.current
    if (!now || now.id !== event.pointerId) return
    drag.current = null
    setEdge(0)
    if (!now.moved) return
    swallowClick.current = true
    look(now.at)
  }

  // Held at a side, the glow of a pull fills up, the page turns, and so on
  // until it is let go or taken back in
  const canFlipNow = React.useEffectEvent(canFlip)
  const flipNow = React.useEffectEvent(flip)
  React.useEffect(() => {
    let run: ReturnType<typeof animate>
    const fill = () => {
      const more = canFlipNow(edge as 1 | -1)
      run = animate(hold, edge * (more ? FULL : STOP), {
        duration: more ? HOLD : 0.25,
        ease: "linear",
        onComplete: () => {
          if (!more) return
          flipNow(edge as 1 | -1)
          hold.jump(0)
          fill()
        },
      })
    }
    if (edge) fill()
    else run = animate(hold, 0, { ...SPRING, onComplete: () => setHolding(false) })
    return () => run.stop()
  }, [edge, hold])

  function pickLength(count: number, unit: "hour" | "day") {
    const now = new Date()
    now.setSeconds(0, 0)
    const start = from ?? clamp(now)
    const end = new Date(start)
    if (unit === "hour") end.setTime(end.getTime() + count * 3_600_000)
    else end.setDate(end.getDate() + count)
    pickRange(start, end, 1)
  }

  function setTime(part: number, to: number) {
    const base = selected ?? from ?? (today ? clamp(today) : clamp(new Date()))
    const d = at(base, clock.map((now, i) => (i === part ? to : now)) as Time)
    // An end earlier in the day than the start means the next day: 22:30 to 01:00
    apply(range && active === 1 && from && d <= from ? addDays(d, 1, true) : d)
  }

  function quick(kind: "now" | "15m" | "1h" | "tomorrow") {
    // The steps count from the picked time, so pressing again goes further
    const step = kind === "15m" || kind === "1h"
    const n = step && selected ? new Date(selected) : new Date()
    if (unit !== "ms") n.setMilliseconds(0)
    if (unit === "minute") n.setSeconds(0)
    // This minute has begun already, so the next one
    if (kind === "now" && unit === "minute") n.setMinutes(n.getMinutes() + 1)
    if (kind === "15m") n.setMinutes(n.getMinutes() + 15)
    if (kind === "1h") n.setHours(n.getHours() + 1)
    if (kind === "tomorrow") {
      apply(at(addDays(n, 1), timeOf(selected ?? n)))
      return
    }
    apply(n)
  }

  // Today and tomorrow, this week and the next, or this month
  function near(ahead: number) {
    const now = startOfDay(new Date())
    apply(kind === "week" ? addDays(weekOf(now), ahead * 7) : kind === "month" ? monthStart(now) : addDays(now, ahead))
    close(true)
  }

  function onGridKey(event: React.KeyboardEvent) {
    const offset = (focusDay.getDay() - firstWeekday + 7) % 7
    let next: Date | null = null
    switch (event.key) {
      case "ArrowLeft": next = addDays(focusDay, -1); break
      case "ArrowRight": next = addDays(focusDay, 1); break
      case "ArrowUp": next = addDays(focusDay, -7); break
      case "ArrowDown": next = addDays(focusDay, 7); break
      case "PageUp": next = addMonths(focusDay, event.shiftKey ? -12 : -1); break
      case "PageDown": next = addMonths(focusDay, event.shiftKey ? 12 : 1); break
      case "Home": next = addDays(focusDay, -offset); break
      case "End": next = addDays(focusDay, 6 - offset); break
    }
    if (!next) return
    event.preventDefault()
    setFocusDay(next)
    showMonthOf(next)
    wantFocus.current = true
  }

  function onPanelKey(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      if (mode === home) close(true)
      else show(home)
      return
    }
    const onWheel = (event.target as HTMLElement).getAttribute("role") === "spinbutton"
    if (onWheel && event.key === "Enter") {
      event.preventDefault()
      close(true)
      return
    }
    // Typing a time works from anywhere in the panel, starting at the hour
    const digit = onWheel || !hasTime ? null : typedDigit(event)
    if (digit !== null) {
      event.preventDefault()
      wheelRefs.current[0]?.focus()
      wheelRefs.current[0]?.type(digit)
    }
  }

  // 6 weeks from the week that holds the 1st
  const gridStart = addDays(view, -((view.getDay() - firstWeekday + 7) % 7))
  const weeks = Array.from({ length: 6 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(gridStart, w * 7 + d)),
  )
  // Places in the grid are counted day by day; the picked days that are in it
  const picked = (kind === "week" ? [] : dates).flatMap((d, i) => {
    const index = d ? daysApart(gridStart, d) : -1
    return index >= 0 && index < 42 ? [{ i, index }] : []
  })
  // The days a range covers, up to the pointer while there is no end yet
  const reach = to ?? (active === 1 ? hover : null) ?? from
  const lastOfWeek = kind === "week" && from ? addDays(from, 6) : null
  const band =
    range && from && reach
      ? [daysApart(gridStart, from), daysApart(gridStart, reach)].sort((a, b) => a - b)
      : from && lastOfWeek
        ? [daysApart(gridStart, from), daysApart(gridStart, lastOfWeek)]
        : null
  const weekdays = weeks[0].map((d) => ({ short: fmt.weekday.format(d), long: fmt.weekdayLong.format(d) }))

  // An end not picked yet is suggested at the time of the start
  const time = selected ?? from
  const clock: Time = time ? timeOf(time) : [...suggested, 0, 0]
  const wheels = [
    { name: t("dateTime.hour"), count: 24 },
    { name: t("dateTime.minute"), count: 60 },
    { name: t("dateTime.second"), count: 60 },
    { name: t("dateTime.millisecond"), count: 1000 },
  ].slice(0, { minute: 2, second: 3, ms: 4 }[unit])

  // Some browsers write thin spaces where others write plain ones, which
  // would make the server's text differ from the browser's
  const plain = (text: string) => text.replace(/[\u2009\u202f]/g, " ")
  // What was just cleared, while it is wiped away
  const [gone, setGone] = React.useState<string | null>(null)
  const written = from && lastOfWeek
    ? `${t("dateTime.week", { week: weekNumber(from)[1] })} · ${plain(fmt.trigger.formatRange(from, lastOfWeek))}`
    : from && to && fine
      ? // Intl leaves out an end that only differs in seconds or less
        `${plain(fmt.trigger.format(from))} – ${plain((sameDay(from, to) ? fmt.clock : fmt.trigger).format(to))}`
    : from && to ? plain(fmt.trigger.formatRange(from, to)) : from ? plain(fmt.trigger.format(from)) + (range ? " –" : "") : null
  const endNames = [t("dateTime.start"), t("dateTime.end")]

  // For a moment, times from now; for a range, how long it lasts
  const quickPicks = !hasTime
    ? (
        {
          date: ["dateTime.today", "dateTime.tomorrow"],
          week: ["dateTime.thisWeek", "dateTime.nextWeek"],
          month: ["dateTime.thisMonth"],
        } as const
      )[kind as "date" | "week" | "month"].map((key, i) => ({ name: t(key), pick: () => near(i) }))
    : range
    ? LENGTHS.map(([count, unit]) => ({
        name: new Intl.NumberFormat(tag, { style: "unit", unit, unitDisplay: "long" }).format(count),
        pick: () => pickLength(count, unit),
      }))
    : (
        [
          ["now", "dateTime.now"],
          ["15m", "dateTime.plus15"],
          ["1h", "dateTime.plus1h"],
          ["tomorrow", "dateTime.tomorrow"],
        ] as const
      ).slice(0, kind === "time" ? 3 : 4).map(([kind, key]) => ({ name: t(key), pick: () => quick(kind) }))

  // Also when the page empties it, as after sending a form
  const [last, setLast] = React.useState(written)
  if (written !== last) {
    setLast(written)
    setGone(written || reduce ? null : last)
  }
  const hint = placeholder ?? t(range ? "dateTime.rangePlaceholder" : HINTS[kind])

  function clear() {
    onPick(values.map(() => ""))
  }
  useContextActions(triggerRef, () => {
    if (disabled) return []
    return [
      ...quickPicks.map(({ name, pick }) => ({ label: name, icon: kind === "time" ? <Clock /> : <CalendarIcon />, run: pick })),
      ...(required ? [] : [{ label: t("dateTime.clear"), icon: <Eraser />, apart: true, disabled: !values.some(Boolean), run: clear }]),
    ]
  })

  const slide = {
    enter: ({ way, zoom }: typeof move) =>
      reduce ? { opacity: 0 } : zoom ? { scale: 1 + zoom * 0.18, opacity: 0 } : { x: way * 48, opacity: 0 },
    center: { x: 0, scale: 1, opacity: 1 },
    exit: ({ way, zoom }: typeof move) =>
      reduce ? { opacity: 0 } : zoom ? { scale: 1 - zoom * 0.18, opacity: 0 } : { x: way * -48, opacity: 0 },
  }

  // The month and year in the order this language writes them, each with the
  // words that belong to it, as in 2026年 12月
  const title: { type: "month" | "year"; text: string }[] = []
  for (const { type, value: text } of (mode === "days" ? fmt.month : fmt.year).formatToParts(view)) {
    if (type === "month" || type === "year") title.push({ type, text })
    else if (title.length) title[title.length - 1].text += text
  }

  // The months of the year, or 12 years
  const choices =
    mode === "days"
      ? []
      : Array.from({ length: 12 }, (_, i) => {
          const d = mode === "months" ? new Date(view.getFullYear(), i, 1) : new Date(firstYear + i, view.getMonth(), 1)
          const next = mode === "months" ? addMonths(d, 1) : new Date(firstYear + i + 1, 0, 1)
          const first = mode === "months" ? d : new Date(firstYear + i, 0, 1)
          return {
            d,
            name: (mode === "months" ? fmt.monthShort : fmt.year).format(d),
            // A month is the pick itself; elsewhere it is the page you came from
            current: d.getTime() === (kind === "month" && mode === "months" ? from : view)?.getTime(),
            off: (!!minDate && next <= minDate) || (!!maxDate && first > maxDate),
          }
        })

  function onChoiceKey(event: React.KeyboardEvent<HTMLElement>) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[event.key]
    if (event.key === "PageUp" || event.key === "PageDown") {
      const way = event.key === "PageUp" ? -1 : 1
      event.preventDefault()
      if (canFlip(way)) flip(way)
      wantFocus.current = true
    }
    if (!step) return
    event.preventDefault()
    const buttons = Array.from(event.currentTarget.querySelectorAll("button"))
    buttons[buttons.indexOf(event.target as HTMLButtonElement) + step]?.focus()
  }

  return (
    <div
      ref={rootRef}
      className={cn("relative", className)}
      onBlur={(event) => {
        // Tabbing out of the whole picker closes it
        if (open && !rootRef.current?.contains(event.relatedTarget as Node | null) && event.relatedTarget) close(false)
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        // A label replaces the text inside, so the picked value joins it
        aria-label={ariaLabel && written ? `${ariaLabel}, ${written}` : ariaLabel}
        aria-labelledby={ariaLabelledby}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-state={open ? "open" : "closed"}
        onClick={() => (open ? close(false) : openPanel())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault()
            openPanel()
          }
        }}
        className={cn(
          "amhra-edge-focus relative flex h-10 w-full items-center gap-2 rounded-lg border border-ink/10 bg-field px-3 py-2 text-left text-base text-zinc-100 transition-[border-color,box-shadow] duration-150 [--amhra-fill:var(--color-field)] sm:text-sm hover:border-ink/20 focus-visible:border-transparent data-[state=open]:border-transparent focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
        )}
      >
        {kind === "time" ? <Clock {...ICON} /> : <CalendarIcon {...ICON} />}
        <span className={cn("min-w-0 flex-1 truncate", !written && "text-zinc-400", gone && !written && "text-transparent")}>
          {written ?? hint}
        </span>
        {gone && !written && (
          <WipeOut placeholder={hint} done={() => setGone(null)} className="left-9 right-3">
            {gone}
          </WipeOut>
        )}
      </button>

      <AnimatePresence>
        {open && (
          // Its opening runs on the graphics chip: `transform` as a whole can, a
          // `scale` of its own or a blur along the way cannot
          <motion.div
            ref={panelRef}
            id={panelId}
            popover="manual"
            role="dialog"
            // A click on its background gives it the focus. Else what lies around the
            // picker would get that, such as a tab, which counts as leaving and closes it
            tabIndex={-1}
            aria-label={ariaLabel ?? t(range ? "dateTime.rangeDialog" : kind === "datetime" ? "dateTime.dialog" : HINTS[kind])}
            onKeyDown={onPanelKey}
            initial={reduce ? { opacity: 0 } : { opacity: 0, transform: "scale(0.95)" }}
            animate={{ opacity: 1, transform: "scale(1)" }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, transform: "scale(0.97)" }}
            transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: 0.12 } }}
            className={cn(
              kind === "time" && !fine ? "w-64" : "w-[19rem]",
              "fixed inset-auto z-50 m-0 will-change-transform overflow-y-auto overscroll-contain rounded-xl border border-ink/10 bg-zinc-950/95 p-3 text-zinc-100 shadow-[0_18px_48px_-12px_var(--amhra-shade),0_0_30px_-12px_rgba(92,225,255,0.35)] outline-hidden backdrop-blur-md",
            )}
          >
            {/* Which end is being picked */}
            {range && (
              <Tabs value={String(active)} onValueChange={(end) => showEnd(Number(end))} className="mb-3">
                <TabsList className="grid h-auto w-full grid-cols-2">
                  {endNames.map((name, i) => {
                    const d = dates[i]
                    return (
                      <TabsTrigger key={i} value={String(i)} aria-controls={panelId} className="block min-w-0 px-2.5 text-left">
                        <span className="block text-[11px] font-normal text-zinc-400">{fine && d ? `${name} · ${fmt.day.format(d)}` : name}</span>
                        <span className={cn("block truncate text-xs tabular-nums", !d && "text-zinc-500")}>
                          {d ? (fine ? fmt.clock : fmt.end).format(d) : <><span aria-hidden>–</span><span className="sr-only">{t("dateTime.notPicked")}</span></>}
                        </span>
                      </TabsTrigger>
                    )
                  })}
                </TabsList>
              </Tabs>
            )}

            {kind !== "time" && (
            <>
            {/* Month header */}
            <div className="mb-2 flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={mode === "days" ? t("dateTime.prevMonth") : t("dateTime.earlier")}
                disabled={!canFlip(-1)}
                onClick={() => flip(-1)}
              >
                <ChevronLeft className="size-4" aria-hidden />
              </Button>
              <div className="relative h-7 flex-1 overflow-hidden text-sm font-medium" aria-live="polite">
                <AnimatePresence initial={false} custom={move} mode="popLayout">
                  <Moving
                    key={pageKey}
                    custom={move}
                    variants={slide}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={reduce ? { duration: 0.1 } : { ...SOFT_SPRING, opacity: { duration: 0.12 } }}
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    {mode === "years" ? (
                      <button type="button" className={TITLE} onClick={() => show("days")}>
                        {`${firstYear} – ${firstYear + YEARS - 1}`}
                      </button>
                    ) : (
                      title.map(({ type, text }) => (
                        <button
                          key={type}
                          type="button"
                          className={TITLE}
                          aria-label={`${text.trim()}, ${t(type === "month" ? "dateTime.chooseMonth" : "dateTime.chooseYear")}`}
                          onClick={() => show(type === "month" ? "months" : "years")}
                        >
                          {text.trim()}
                        </button>
                      ))
                    )}
                  </Moving>
                </AnimatePresence>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={mode === "days" ? t("dateTime.nextMonth") : t("dateTime.later")}
                disabled={!canFlip(1)}
                onClick={() => flip(1)}
              >
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>

            {/* Calendar */}
            <div
              ref={calendarRef}
              // Dragging here picks days or turns the page
              data-no-rubber=""
              role={mode === "days" ? "grid" : "group"}
              aria-label={mode === "days" ? fmt.month.format(view) : t(mode === "months" ? "dateTime.chooseMonth" : "dateTime.chooseYear")}
              aria-multiselectable={(mode === "days" && range) || undefined}
              onKeyDown={mode === "days" ? onGridKey : onChoiceKey}
              onPointerDown={onDragStart}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onPointerCancel={onDragEnd}
              onPointerLeave={() => setHover(null)}
              className="select-none"
            >
              {/* The glow at the edges sticks out; cut off here, it does not
                  look like room to scroll */}
              <div className="relative overflow-hidden">
              {holding && (
                <>
                  <PullEdge pull={hold} level={holdLevel} blocked={edge !== 0 && !canFlip(edge)} way={1} />
                  <PullEdge pull={hold} level={holdLevel} blocked={edge !== 0 && !canFlip(edge)} way={-1} />
                </>
              )}
              {pulling && (
                <>
                  <PullEdge pull={pull} level={level} blocked={blocked} way={1} />
                  <PullEdge pull={pull} level={level} blocked={blocked} way={-1} />
                </>
              )}
              {/* Months and years need no weekdays, and take over their room */}
              <div
                role="row"
                inert={mode !== "days"}
                className={cn(
                  "grid h-7 grid-cols-7 overflow-hidden transition-[height,opacity] duration-200 ease-out motion-reduce:transition-none",
                  mode !== "days" && "h-0 opacity-0",
                )}
              >
                {weekdays.map((w, i) => (
                  <abbr
                    key={i}
                    role="columnheader"
                    title={w.long}
                    aria-label={w.long}
                    className="py-1 text-center text-[11px] font-medium text-zinc-500 no-underline"
                  >
                    {w.short}
                  </abbr>
                ))}
              </div>
              <div
                ref={gridRef}
                className={cn(
                  "relative h-[14.25rem] overflow-hidden transition-[height] duration-200 ease-out motion-reduce:transition-none",
                  mode !== "days" && "h-64",
                )}
              >
                <AnimatePresence initial={false} custom={move} mode="popLayout">
                  <Moving
                    key={pageKey}
                    data-page={pageKey}
                    data-month={mode === "days" ? pageKey : undefined}
                    custom={move}
                    variants={slide}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={reduce ? { duration: 0.1 } : { ...SOFT_SPRING, opacity: { duration: 0.14 } }}
                    className={cn("relative", mode !== "days" && "grid h-64 grid-cols-3 gap-1")}
                    // Apart from the slide's own transform, so the two add up
                    style={{ translate }}
                    role={mode === "days" ? "rowgroup" : undefined}
                  >
                    {mode !== "days" && (
                      <SlideHighlight
                        selector='[aria-pressed="true"]'
                        className="bg-ink/[0.14] shadow-[0_0_18px_-6px_rgba(92,225,255,0.55)]"
                      />
                    )}
                    {choices.map(({ d, name, current, off }, i) => (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={current}
                        aria-disabled={off || undefined}
                        // With none picked on this page, the month the keyboard was on
                        tabIndex={(choices.some((choice) => choice.current) ? current : d.getMonth() === focusDay.getMonth()) ? 0 : -1}
                        onClick={() => !off && pickPage(d)}
                        className={cn(
                          "relative z-10 rounded-lg text-sm tabular-nums transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
                          current ? "font-semibold text-ink" : "text-zinc-200 hover:bg-ink/[0.06] hover:text-ink",
                          off && "cursor-not-allowed text-zinc-700 hover:bg-transparent hover:text-zinc-700",
                        )}
                      >
                        {name}
                      </button>
                    ))}
                    {mode === "days" && band && <RangeBand from={band[0]} to={band[1]} />}
                    {mode === "days" &&
                      picked.map(({ i, index }) => <DayHighlight key={i} index={index} />)}
                    {(mode === "days" ? weeks : []).map((week, w) => (
                      <div key={w} role="row" className="grid grid-cols-7">
                        {week.map((day) => {
                          const inMonth = day.getMonth() === view.getMonth()
                          const ends = kind === "week" ? [] : endNames.filter((_, i) => sameDay(day, dates[i] ?? null))
                          const isSelected = ends.length > 0
                          const within = !!from && (to ? day > from && day < to : !!lastOfWeek && day >= from && day <= lastOfWeek)
                          const isToday = sameDay(day, today)
                          const off = dayDisabled(day)
                          return (
                            <button
                              key={day.getTime()}
                              type="button"
                              role="gridcell"
                              tabIndex={sameDay(day, focusDay) ? 0 : -1}
                              aria-selected={isSelected || within}
                              aria-disabled={off || undefined}
                              aria-current={isToday ? "date" : undefined}
                              aria-label={[fmt.full.format(day), ...(range ? ends : [])].join(", ")}
                              data-day={day.getTime()}
                              // Dragging an end must not pull the page or scroll
                              data-no-pull={isSelected || (kind === "week" && within) || undefined}
                              onClick={() => {
                                // The end of a drag, not a click
                                if (swallowClick.current) return
                                setFocusDay(day)
                                pickDay(day)
                              }}
                              className={cn(
                                "relative z-10 m-px h-9 rounded-lg text-sm tabular-nums transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
                                inMonth ? "text-zinc-200" : "text-zinc-600",
                                isSelected ? "font-semibold text-ink" : "hover:bg-ink/[0.06] hover:text-ink",
                                isToday && !isSelected && "border border-ink/[0.22]",
                                (isSelected || (kind === "week" && within)) && "cursor-grab touch-none active:cursor-grabbing",
                                off && "cursor-not-allowed text-zinc-700 line-through decoration-zinc-700 hover:bg-transparent hover:text-zinc-700",
                              )}
                            >
                              {day.getDate()}
                            </button>
                          )
                        })}
                      </div>
                    ))}
                  </Moving>
                </AnimatePresence>
              </div>
            </div>
            </div>

            </>
            )}

            {/* Time */}
            {hasTime && (
            <div className={cn("relative flex items-center justify-center", fine ? "gap-1" : "gap-2", kind === "datetime" && "mt-3 border-t border-ink/10 pt-2")}>
              {/* The band the picked time sits in */}
              <div
                aria-hidden
                className={cn(
                  "pointer-events-none absolute top-1/2 h-8 -translate-y-1/2 rounded-lg bg-ink/[0.08]",
                  fine ? "inset-x-0" : "inset-x-8",
                  kind === "datetime" && "top-[calc(50%+0.25rem)]",
                )}
              />
              {wheels.map(({ name, count }, i) => (
                <React.Fragment key={i}>
                  {i > 0 && (
                    <span className="relative text-xl font-medium text-zinc-400" aria-hidden>
                      {i === 3 ? "." : ":"}
                    </span>
                  )}
                  <TimeWheel
                    ref={(wheel) => void (wheelRefs.current[i] = wheel)}
                    onTyped={i + 1 < wheels.length ? () => wheelRefs.current[i + 1]?.focus() : undefined}
                    label={name}
                    value={clock[i]}
                    count={count}
                    empty={!selected}
                    onChange={(to) => setTime(i, to)}
                    className={fine ? "w-14" : undefined}
                  />
                </React.Fragment>
              ))}
            </div>
            )}
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {quickPicks.map(({ name, pick }) => (
                <button
                  key={name}
                  type="button"
                  onClick={pick}
                  className="rounded-full border border-ink/10 bg-ink/[0.04] px-2.5 py-1 text-xs text-zinc-300 transition-colors duration-150 hover:border-ink/20 hover:bg-ink/[0.08] hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 active:scale-[0.97] motion-reduce:active:scale-100"
                >
                  {name}
                </button>
              ))}
            </div>

            {/* Footer: nothing left to do there once the click was the pick */}
            {(hasTime || !required) && (
            <div className="mt-3 flex items-center justify-end gap-2 border-t border-ink/10 pt-3">
              {!required && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!values.some(Boolean)}
                  onClick={() => {
                    clear()
                    close(true)
                  }}
                >
                  {t("dateTime.clear")}
                </Button>
              )}
              {hasTime && (
                <Button type="button" size="sm" onClick={() => close(true)}>
                  {t("dateTime.done")}
                </Button>
              )}
            </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/**
 * The band behind the days of a range. Both ends run along the weeks like the
 * squares do, so it grows to the end of a week and goes on in the next.
 */
function RangeBand({ from, to }: { from: number; to: number }) {
  const reduce = useReducedMotion()
  // One mesh over all the weeks
  const [seed] = React.useState(Math.random)
  const start = useMotionValue(from)
  const end = useMotionValue(from)
  React.useEffect(() => {
    // Far outside this month nothing shows, so nothing has to travel there
    for (const [value, day] of [[start, from], [end, to]] as const) {
      const place = Math.min(Math.max(day, -7), 48)
      if (reduce) value.jump(place)
      else animate(value, place, { ...SOFT_SPRING, damping: 36 })
    }
  }, [from, to, start, end, reduce])
  return Array.from({ length: 6 }, (_, week) => <BandWeek key={week} week={week} seed={seed} start={start} end={end} />)
}

function BandWeek({ week, seed, start, end }: { week: number; seed: number; start: MotionValue<number>; end: MotionValue<number> }) {
  const inWeek = (day: number) => Math.min(Math.max(day - week * 7, 0), 7)
  const left = useTransform(start, (day) => `${(inWeek(day) / 7) * 100}%`)
  const right = useTransform(end, (day) => `${(1 - inWeek(day + 1) / 7) * 100}%`)
  const opacity = useTransform([start, end], ([a, b]: number[]) => Math.min(Math.max((inWeek(b + 1) - inWeek(a)) * 4, 0), 1))
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute p-px"
      style={{ left, right, opacity, top: `${(week / 6) * 100}%`, height: `${100 / 6}%` }}
    >
      <span className="relative block h-full overflow-hidden rounded-lg opacity-30">
        <MeshCanvas seed={seed} row={week / 5} />
      </span>
    </motion.span>
  )
}

/**
 * The lighter square behind the picked day. It travels the way days are
 * read: along the week, off its end and in at the start of the next one,
 * never diagonally across the month.
 */
function DayHighlight({ index }: { index: number }) {
  const reduce = useReducedMotion()
  const place = useMotionValue(index)
  React.useEffect(() => {
    if (reduce) place.jump(index)
    else animate(place, index, { ...SOFT_SPRING, damping: 36 })
  }, [index, place, reduce])
  return (
    <>
      <DaySquare place={place} />
      {/* While one square leaves a week, this one enters the next */}
      <DaySquare place={place} entering />
    </>
  )
}

function DaySquare({ place, entering }: { place: MotionValue<number>; entering?: boolean }) {
  const week = (at: number) => Math.floor(at / 7) + (entering ? 1 : 0)
  const x = useTransform(place, (at) => `${(at - week(at) * 7) * 100}%`)
  const y = useTransform(place, (at) => `${week(at) * 100}%`)
  return (
    <Moving as="span"
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 h-1/6 w-[calc(100%/7)] p-px"
      style={{ x, y }}
    >
      <span className="block h-full rounded-lg bg-ink/[0.14] shadow-[0_0_18px_-6px_rgba(92,225,255,0.55)]" />
    </Moving>
  )
}
