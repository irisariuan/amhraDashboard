"use client"

import * as React from "react"
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion"
import { CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { Moving } from "@/components/shared/motion-blur"
import { SlideHighlight, SOFT_SPRING, SPRING } from "@/components/shared/slide-highlight"
import { Button } from "@/components/ui/button"
import { PullEdge, usePullToPage } from "@/components/ui/pull-to-page"
import { TimeWheel, typedDigit, type TimeWheelHandle } from "@/components/ui/time-wheel"
import { LANG_TAGS } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"

// Values use the same "YYYY-MM-DDTHH:mm" local format as <input type="datetime-local">,
// so callers keep reading them with new Date(value) in the viewer's zone.
const pad = (n: number) => String(n).padStart(2, "0")

function toValue(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function parseValue(value: string | undefined): Date | null {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (!m) return null
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
const addDays = (d: Date, n: number, keepTime = false) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, keepTime ? d.getHours() : 0, keepTime ? d.getMinutes() : 0)
const sameDay = (a: Date | null, b: Date | null) =>
  !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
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

const daysApart = (from: Date, to: Date) =>
  Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000)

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
 * time wheels under it. Drop-in for <input type="datetime-local">.
 */
export function DateTimePicker({
  value,
  onChange,
  ...field
}: FieldProps & { value: string; onChange: (value: string) => void }) {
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
}: FieldProps & { value: DateTimeRange; onChange: (value: DateTimeRange) => void }) {
  return (
    <Picker {...field} values={[value.start, value.end]} onPick={([start, end = ""]) => onChange({ start, end })} />
  )
}

const TITLE =
  "rounded-md px-1.5 py-0.5 transition-colors duration-150 hover:bg-white/[0.08] hover:text-white focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"

/** Both fields: one value picks a moment, two pick a start and an end */
function Picker({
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
  values: [string] | [string, string]
  onPick: (values: string[]) => void
}) {
  const t = useT()
  const tag = LANG_TAGS[t.lang]
  const reduce = useReducedMotion()
  const panelId = React.useId()

  const range = values.length === 2
  // The end being picked: 0 is the start (or the only moment), 1 the end
  const [active, setActive] = React.useState(0)
  const dates = values.map(parseValue)
  const [from, to = null] = dates
  const selected = dates[active]
  // The day under the pointer, which the band reaches for until an end is picked
  const [hover, setHover] = React.useState<Date | null>(null)
  // A drag across the days: `moving` is the end that follows the pointer (its
  // time stays), `fixed` the other one
  const drag = React.useRef<{ id: number; at: Date; moving: Date; fixed: Date | null; moved: boolean } | null>(null)
  const swallowClick = React.useRef(false)
  // Side of the calendar a drag is held at, where the months flip along
  const [edge, setEdge] = React.useState<1 | -1 | 0>(0)
  const minDate = parseValue(min)
  const maxDate = parseValue(max)

  const [open, setOpen] = React.useState(false)
  const [view, setView] = React.useState(() => monthStart(selected ?? new Date(2000, 0, 1)))
  const [focusDay, setFocusDay] = React.useState(() => startOfDay(selected ?? new Date(2000, 0, 1)))
  const [today, setToday] = React.useState<Date | null>(null)
  const [mode, setMode] = React.useState<Mode>("days")
  // How the next page comes in: from a side (way), or from further out or in
  const [move, setMove] = React.useState({ way: 1, zoom: 0 })
  // Where the wheels stand before a time is picked
  const [suggested, setSuggested] = React.useState<[number, number]>([0, 0])
  const [above, setAbove] = React.useState(false)

  const rootRef = React.useRef<HTMLDivElement>(null)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const gridRef = React.useRef<HTMLDivElement>(null)
  const calendarRef = React.useRef<HTMLDivElement>(null)
  const hourRef = React.useRef<TimeWheelHandle>(null)
  const minuteRef = React.useRef<TimeWheelHandle>(null)
  // Set when the roving day should take focus after the next render
  const wantFocus = React.useRef(false)

  const fmt = React.useMemo(
    () => ({
      trigger: new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short" }),
      end: new Intl.DateTimeFormat(tag, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
      month: new Intl.DateTimeFormat(tag, { year: "numeric", month: "long" }),
      monthShort: new Intl.DateTimeFormat(tag, { month: "short" }),
      year: new Intl.DateTimeFormat(tag, { year: "numeric" }),
      weekday: new Intl.DateTimeFormat(tag, { weekday: "narrow" }),
      weekdayLong: new Intl.DateTimeFormat(tag, { weekday: "long" }),
      full: new Intl.DateTimeFormat(tag, { dateStyle: "full" }),
    }),
    [tag],
  )
  const firstWeekday = React.useMemo(() => weekStart(tag), [tag])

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
    setView(monthStart(d))
    setFocusDay(addMonths(focusDay, monthsApart(monthStart(focusDay), d)))
    show("days")
  }

  function look(d: Date) {
    setFocusDay(startOfDay(d))
    showMonthOf(d)
  }

  // Changes the moment being picked. In a range the end stays after the start
  function apply(d: Date) {
    let c = clamp(d)
    if (!range) onPick([toValue(c)])
    else if (active === 1) {
      if (from && c <= from) c = clamp(new Date(from.getTime() + 60_000))
      onPick([values[0], toValue(c)])
    } else {
      // A start moved past the end takes the end along, so the length stays
      const end = from && to && c >= to ? clamp(new Date(c.getTime() + to.getTime() - from.getTime())) : to
      onPick([toValue(c), end ? toValue(end) : ""])
    }
    look(c)
  }

  function pickRange(start: Date, end: Date | null, next: number) {
    const first = clamp(start)
    const last = end && clamp(end)
    onPick([toValue(first), last ? toValue(last) : ""])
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
    setSuggested(defaultTime())
    // A range with only its start picked goes on with the end
    const which = range && from && !to ? 1 : 0
    setActive(which)
    setHover(null)
    const start = dates[which] ?? from ?? clamp(now)
    setView(monthStart(start))
    setFocusDay(startOfDay(start))
    // Opens upwards when there's no room below
    const r = triggerRef.current?.getBoundingClientRect()
    if (r) setAbove(window.innerHeight - r.bottom < (range ? 580 : 520) && r.top > window.innerHeight - r.bottom)
    setMode("days")
    wantFocus.current = true
    setOpen(true)
  }

  const close = React.useCallback((returnFocus: boolean) => {
    setOpen(false)
    if (returnFocus) triggerRef.current?.focus()
  }, [])

  const pageKey = mode === "days" ? monthKey(view) : mode === "months" ? `m${view.getFullYear()}` : `y${firstYear}`
  const { pull, pulling, level, translate } = usePullToPage({
    scroller: calendarRef,
    ready: open,
    canGo: canFlip,
    onTurn: flip,
  })

  // Moves focus to the roving day once it's on screen
  React.useEffect(() => {
    if (!open || !wantFocus.current) return
    wantFocus.current = false
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`[data-page="${pageKey}"] [tabindex="0"]`)
      ?.focus()
  })

  // Clicks outside close it, leaving focus where the click put it
  React.useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close(false)
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [open, close])

  // A time for a day picked before any time was: the next quarter hour
  function defaultTime(): [number, number] {
    const n = new Date()
    const q = Math.ceil((n.getHours() * 60 + n.getMinutes() + 1) / 15) * 15
    return q >= 24 * 60 ? [23, 45] : [Math.floor(q / 60), q % 60]
  }

  function pickDay(d: Date) {
    if (dayDisabled(d)) return
    const at = (time: Date | null) => withTime(d, time)
    if (!range) return apply(at(selected))
    setHover(null)
    if (active === 0 || !from) {
      const start = at(from)
      // An end before the new start is no longer one
      return pickRange(start, to && to > start ? to : null, 1)
    }
    const end = at(to ?? from)
    // Picked backwards: the earlier day becomes the start
    if (daysApart(from, end) < 0) return pickRange(end, from, 1)
    pickRange(from, end > from ? end : new Date(from.getTime() + 3_600_000), 1)
  }

  const withTime = (d: Date, time: Date | null) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), time?.getHours() ?? suggested[0], time?.getMinutes() ?? suggested[1])

  // The start and the end can be dragged to another day. Dragging from any
  // other day makes a new range; a finger only takes the ends
  function onDragStart(event: React.PointerEvent) {
    swallowClick.current = false
    const at = dayUnder(event)
    if (!range || mode !== "days" || !at || event.button !== 0 || drag.current || dayDisabled(at)) return
    const id = event.pointerId
    if (to && sameDay(at, to)) drag.current = { id, at, moving: to, fixed: from, moved: false }
    else if (from && sameDay(at, from)) drag.current = { id, at, moving: from, fixed: to, moved: false }
    else if (event.pointerType !== "touch")
      drag.current = { id, at, moving: to ?? withTime(at, from), fixed: withTime(at, from), moved: false }
  }

  function onDragMove(event: React.PointerEvent<HTMLElement>) {
    if (!range || mode !== "days") return
    const now = drag.current
    const at = dayUnder(event)
    if (!now) {
      if (event.pointerType !== "touch") setHover(at)
      return
    }
    if (now.id !== event.pointerId) return
    if (now.moved) {
      const box = event.currentTarget.getBoundingClientRect()
      setEdge(event.clientX > box.right + 4 ? 1 : event.clientX < box.left - 4 ? -1 : 0)
    }
    if (!at || sameDay(at, now.at) || dayDisabled(at)) return
    now.at = at
    if (!now.moved) {
      now.moved = true
      setHover(null)
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    let moving = clamp(withTime(at, now.moving))
    // Both at the same moment would be no range
    if (now.fixed && moving.getTime() === now.fixed.getTime()) moving = clamp(new Date(moving.getTime() + 3_600_000))
    // Dragged past the other end, the two change places
    const [start, end] = now.fixed && now.fixed < moving ? [now.fixed, moving] : [moving, now.fixed]
    onPick([toValue(start), end ? toValue(end) : ""])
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

  const flipAtEdge = React.useEffectEvent((way: 1 | -1) => {
    if (canFlip(way)) flip(way)
  })
  React.useEffect(() => {
    if (!edge) return
    const timer = setInterval(() => flipAtEdge(edge), 650)
    return () => clearInterval(timer)
  }, [edge])

  function pickLength(count: number, unit: "hour" | "day") {
    const now = new Date()
    now.setSeconds(0, 0)
    const start = from ?? clamp(now)
    const end = new Date(start)
    if (unit === "hour") end.setTime(end.getTime() + count * 3_600_000)
    else end.setDate(end.getDate() + count)
    pickRange(start, end, 1)
  }

  function setTime(h: number, m: number) {
    const base = selected ?? from ?? (today ? clamp(today) : clamp(new Date()))
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m)
    // An end earlier in the day than the start means the next day: 22:30 to 01:00
    apply(range && active === 1 && from && d <= from ? addDays(d, 1, true) : d)
  }

  function quick(kind: "now" | "15m" | "1h" | "tomorrow") {
    // The steps count from the picked time, so pressing again goes further
    const step = kind === "15m" || kind === "1h"
    const n = step && selected ? new Date(selected) : new Date()
    n.setSeconds(0, 0)
    if (kind === "now") n.setMinutes(n.getMinutes() + 1)
    if (kind === "15m") n.setMinutes(n.getMinutes() + 15)
    if (kind === "1h") n.setHours(n.getHours() + 1)
    if (kind === "tomorrow") {
      const [h, m] = selected ? [selected.getHours(), selected.getMinutes()] : [n.getHours(), n.getMinutes()]
      apply(new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, h, m))
      return
    }
    apply(n)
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
      if (mode === "days") close(true)
      else show("days")
      return
    }
    const onWheel = (event.target as HTMLElement).getAttribute("role") === "spinbutton"
    if (onWheel && event.key === "Enter") {
      event.preventDefault()
      close(true)
      return
    }
    // Typing a time works from anywhere in the panel, starting at the hour
    const digit = onWheel ? null : typedDigit(event)
    if (digit !== null) {
      event.preventDefault()
      hourRef.current?.focus()
      hourRef.current?.type(digit)
    }
  }

  // 6 weeks from the week that holds the 1st
  const gridStart = addDays(view, -((view.getDay() - firstWeekday + 7) % 7))
  const weeks = Array.from({ length: 6 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(gridStart, w * 7 + d)),
  )
  // Places in the grid are counted day by day; the picked days that are in it
  const picked = dates.flatMap((d, i) => {
    const index = d ? daysApart(gridStart, d) : -1
    return index >= 0 && index < 42 ? [{ i, index }] : []
  })
  // The days a range covers, up to the pointer while there is no end yet
  const reach = to ?? (active === 1 ? hover : null) ?? from
  const band = range && from && reach ? [daysApart(gridStart, from), daysApart(gridStart, reach)].sort((a, b) => a - b) : null
  const weekdays = weeks[0].map((d) => ({ short: fmt.weekday.format(d), long: fmt.weekdayLong.format(d) }))

  // An end not picked yet is suggested at the time of the start
  const time = selected ?? from
  const hours = time?.getHours() ?? suggested[0]
  const minutes = time?.getMinutes() ?? suggested[1]

  // Some browsers write thin spaces where others write plain ones, which
  // would make the server's text differ from the browser's
  const plain = (text: string) => text.replace(/[\u2009\u202f]/g, " ")
  const written = from && to ? plain(fmt.trigger.formatRange(from, to)) : from ? plain(fmt.trigger.format(from)) + (range ? " –" : "") : null
  const endNames = [t("dateTime.start"), t("dateTime.end")]

  // For a moment, times from now; for a range, how long it lasts
  const quickPicks = range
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
      ).map(([kind, key]) => ({ name: t(key), pick: () => quick(kind) }))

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
            current: d.getTime() === view.getTime(),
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
          "amhra-edge-focus flex h-10 w-full items-center gap-2 rounded-lg border border-white/10 bg-[#111115] px-3 py-2 text-left text-base text-zinc-100 transition-[border-color,box-shadow] duration-150 [--amhra-fill:#111115] sm:text-sm hover:border-white/20 focus-visible:border-transparent data-[state=open]:border-transparent focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
        )}
      >
        <CalendarIcon className="size-4 shrink-0 text-zinc-400" aria-hidden />
        <span className={cn("min-w-0 flex-1 truncate", !written && "text-zinc-400")}>
          {written ?? placeholder ?? t(range ? "dateTime.rangePlaceholder" : "dateTime.placeholder")}
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <Moving
            id={panelId}
            role="dialog"
            aria-label={ariaLabel ?? t(range ? "dateTime.rangeDialog" : "dateTime.dialog")}
            onKeyDown={onPanelKey}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: above ? 6 : -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: above ? 6 : -6, scale: 0.97 }}
            transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: 0.12 } }}
            style={{ transformOrigin: above ? "bottom left" : "top left" }}
            className={cn(
              "absolute left-0 z-50 w-[19rem] max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 bg-zinc-950/95 p-3 text-zinc-100 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.8),0_0_30px_-12px_rgba(92,225,255,0.35)] backdrop-blur-md",
              above ? "bottom-full mb-2" : "top-full mt-2",
            )}
          >
            {/* Which end is being picked */}
            {range && (
              <div className="relative mb-3 grid grid-cols-2 rounded-lg bg-white/[0.05] p-0.5">
                <SlideHighlight selector='[aria-pressed="true"]' className="rounded-md bg-white/[0.14]" />
                {endNames.map((name, i) => {
                  const d = dates[i]
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={active === i}
                      onClick={() => showEnd(i)}
                      className="group relative z-10 min-w-0 rounded-md px-2.5 py-1.5 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"
                    >
                      <span className="block text-[11px] text-zinc-400">{name}</span>
                      <span
                        className={cn(
                          "block truncate text-xs font-medium tabular-nums transition-colors duration-150",
                          active === i ? "text-white" : "text-zinc-300 group-hover:text-white",
                          !d && "text-zinc-500",
                        )}
                      >
                        {d ? fmt.end.format(d) : <><span aria-hidden>–</span><span className="sr-only">{t("dateTime.notPicked")}</span></>}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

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
              {pulling && (
                <>
                  <PullEdge pull={pull} level={level} way={1} />
                  <PullEdge pull={pull} level={level} way={-1} />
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
                        className="bg-white/[0.14] shadow-[0_0_18px_-6px_rgba(92,225,255,0.55)]"
                      />
                    )}
                    {choices.map(({ d, name, current, off }, i) => (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={current}
                        aria-disabled={off || undefined}
                        tabIndex={current || (i === 0 && !choices.some((choice) => choice.current)) ? 0 : -1}
                        onClick={() => !off && pickPage(d)}
                        className={cn(
                          "relative z-10 rounded-lg text-sm tabular-nums transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
                          current ? "font-semibold text-white" : "text-zinc-200 hover:bg-white/[0.06] hover:text-white",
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
                          const ends = endNames.filter((_, i) => sameDay(day, dates[i] ?? null))
                          const isSelected = ends.length > 0
                          const within = !!from && !!to && day > from && day < to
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
                              data-no-pull={(range && isSelected) || undefined}
                              onClick={() => {
                                // The end of a drag, not a click
                                if (swallowClick.current) return
                                setFocusDay(day)
                                pickDay(day)
                              }}
                              className={cn(
                                "relative z-10 m-px h-9 rounded-lg text-sm tabular-nums transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
                                inMonth ? "text-zinc-200" : "text-zinc-600",
                                isSelected ? "font-semibold text-white" : "hover:bg-white/[0.06] hover:text-white",
                                isToday && !isSelected && "shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22)]",
                                range && isSelected && "cursor-grab touch-none active:cursor-grabbing",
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

            {/* Time */}
            <div className="relative mt-3 flex items-center justify-center gap-2 border-t border-white/10 pt-2">
              {/* The band the picked time sits in */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-8 top-[calc(50%+0.25rem)] h-8 -translate-y-1/2 rounded-lg bg-white/[0.08]"
              />
              <TimeWheel
                ref={hourRef}
                onTyped={() => minuteRef.current?.focus()}
                label={t("dateTime.hour")}
                value={hours}
                count={24}
                empty={!selected}
                onChange={(h) => setTime(h, minutes)}
              />
              <span className="relative text-xl font-medium text-zinc-400" aria-hidden>
                :
              </span>
              <TimeWheel
                ref={minuteRef}
                label={t("dateTime.minute")}
                value={minutes}
                count={60}
                empty={!selected}
                onChange={(m) => setTime(hours, m)}
              />
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {quickPicks.map(({ name, pick }) => (
                <button
                  key={name}
                  type="button"
                  onClick={pick}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-300 transition-colors duration-150 hover:border-white/20 hover:bg-white/[0.08] hover:text-white focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 active:scale-[0.97] motion-reduce:active:scale-100"
                >
                  {name}
                </button>
              ))}
            </div>

            {/* Footer */}
            <div className="mt-3 flex items-center justify-end gap-2 border-t border-white/10 pt-3">
              {!required && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!values.some(Boolean)}
                  onClick={() => {
                    onPick(values.map(() => ""))
                    close(true)
                  }}
                >
                  {t("dateTime.clear")}
                </Button>
              )}
              <Button type="button" size="sm" onClick={() => close(true)}>
                {t("dateTime.done")}
              </Button>
            </div>
          </Moving>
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
  return Array.from({ length: 6 }, (_, week) => <BandWeek key={week} week={week} start={start} end={end} />)
}

function BandWeek({ week, start, end }: { week: number; start: MotionValue<number>; end: MotionValue<number> }) {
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
      <span className="block h-full overflow-hidden rounded-lg bg-[image:var(--amhra-mesh-static)] bg-[length:var(--amhra-mesh-size)] opacity-30" />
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
      <span className="block h-full rounded-lg bg-white/[0.14] shadow-[0_0_18px_-6px_rgba(92,225,255,0.55)]" />
    </Moving>
  )
}
