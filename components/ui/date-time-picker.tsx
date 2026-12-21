"use client"

import * as React from "react"
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion"
import { CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { SOFT_SPRING, SPRING } from "@/components/shared/slide-highlight"
import { Button } from "@/components/ui/button"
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
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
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

export interface DateTimePickerProps {
  value: string
  onChange: (value: string) => void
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
  min,
  max,
  disabled,
  required,
  id,
  className,
  placeholder,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
}: DateTimePickerProps) {
  const t = useT()
  const tag = LANG_TAGS[t.lang]
  const reduce = useReducedMotion()
  const panelId = React.useId()

  const selected = parseValue(value)
  const minDate = parseValue(min)
  const maxDate = parseValue(max)

  const [open, setOpen] = React.useState(false)
  const [view, setView] = React.useState(() => monthStart(selected ?? new Date(2000, 0, 1)))
  const [focusDay, setFocusDay] = React.useState(() => startOfDay(selected ?? new Date(2000, 0, 1)))
  const [today, setToday] = React.useState<Date | null>(null)
  const [dir, setDir] = React.useState(1)
  // Where the wheels stand before a time is picked
  const [suggested, setSuggested] = React.useState<[number, number]>([0, 0])
  const [above, setAbove] = React.useState(false)

  const rootRef = React.useRef<HTMLDivElement>(null)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const gridRef = React.useRef<HTMLDivElement>(null)
  const hourRef = React.useRef<TimeWheelHandle>(null)
  const minuteRef = React.useRef<TimeWheelHandle>(null)
  // Set when the roving day should take focus after the next render
  const wantFocus = React.useRef(false)

  const fmt = React.useMemo(
    () => ({
      trigger: new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short" }),
      month: new Intl.DateTimeFormat(tag, { year: "numeric", month: "long" }),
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
    setDir(next > view ? 1 : -1)
    setView(next)
  }

  function apply(d: Date) {
    const c = clamp(d)
    onChange(toValue(c))
    setFocusDay(startOfDay(c))
    showMonthOf(c)
  }

  function openPanel() {
    if (disabled) return
    const now = new Date()
    setToday(startOfDay(now))
    setSuggested(defaultTime())
    const start = selected ?? clamp(now)
    setView(monthStart(start))
    setFocusDay(startOfDay(start))
    // Opens upwards when there's no room below
    const r = triggerRef.current?.getBoundingClientRect()
    if (r) setAbove(window.innerHeight - r.bottom < 500 && r.top > window.innerHeight - r.bottom)
    wantFocus.current = true
    setOpen(true)
  }

  const close = React.useCallback((returnFocus: boolean) => {
    setOpen(false)
    if (returnFocus) triggerRef.current?.focus()
  }, [])

  // Moves focus to the roving day once it's on screen
  React.useEffect(() => {
    if (!open || !wantFocus.current) return
    wantFocus.current = false
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`[data-month="${monthKey(view)}"] [tabindex="0"]`)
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
    const [h, m] = selected ? [selected.getHours(), selected.getMinutes()] : suggested
    apply(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m))
  }

  function setTime(h: number, m: number) {
    const base = selected ?? (today ? clamp(today) : clamp(new Date()))
    apply(new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m))
  }

  function quick(kind: "now" | "15m" | "1h" | "tomorrow") {
    const n = new Date()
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
      close(true)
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
  // Place of the picked day in the grid, counted day by day; -1 when not in it
  const picked = weeks.flat().findIndex((day) => sameDay(day, selected))
  const weekdays = weeks[0].map((d) => ({ short: fmt.weekday.format(d), long: fmt.weekdayLong.format(d) }))

  const hours = selected?.getHours() ?? suggested[0]
  const minutes = selected?.getMinutes() ?? suggested[1]

  const slide = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { x: d * 48, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { x: d * -48, opacity: 0 }),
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
        aria-label={ariaLabel && selected ? `${ariaLabel}, ${fmt.trigger.format(selected)}` : ariaLabel}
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
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-zinc-400")}>
          {selected ? fmt.trigger.format(selected) : placeholder ?? t("dateTime.placeholder")}
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            role="dialog"
            aria-label={ariaLabel ?? t("dateTime.dialog")}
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
            {/* Month header */}
            <div className="mb-2 flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={t("dateTime.prevMonth")}
                onClick={() => {
                  setDir(-1)
                  setView(addMonths(view, -1))
                  setFocusDay(addMonths(focusDay, -1))
                }}
              >
                <ChevronLeft className="size-4" aria-hidden />
              </Button>
              <div className="relative h-6 flex-1 overflow-hidden text-center text-sm font-medium" aria-live="polite">
                <AnimatePresence initial={false} custom={dir} mode="popLayout">
                  <motion.span
                    key={monthKey(view)}
                    custom={dir}
                    variants={slide}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={reduce ? { duration: 0.1 } : { ...SOFT_SPRING, opacity: { duration: 0.12 } }}
                    className="absolute inset-0 leading-6"
                  >
                    {fmt.month.format(view)}
                  </motion.span>
                </AnimatePresence>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={t("dateTime.nextMonth")}
                onClick={() => {
                  setDir(1)
                  setView(addMonths(view, 1))
                  setFocusDay(addMonths(focusDay, 1))
                }}
              >
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>

            {/* Calendar */}
            <div role="grid" aria-label={fmt.month.format(view)} onKeyDown={onGridKey}>
              <div role="row" className="mb-1 grid grid-cols-7">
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
              <div ref={gridRef} className="relative overflow-hidden">
                <AnimatePresence initial={false} custom={dir} mode="popLayout">
                  <motion.div
                    key={monthKey(view)}
                    data-month={monthKey(view)}
                    custom={dir}
                    variants={slide}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={reduce ? { duration: 0.1 } : { ...SOFT_SPRING, opacity: { duration: 0.14 } }}
                    className="relative"
                    role="rowgroup"
                  >
                    {picked >= 0 && <DayHighlight index={picked} />}
                    {weeks.map((week, w) => (
                      <div key={w} role="row" className="grid grid-cols-7">
                        {week.map((day) => {
                          const inMonth = day.getMonth() === view.getMonth()
                          const isSelected = sameDay(day, selected)
                          const isToday = sameDay(day, today)
                          const off = dayDisabled(day)
                          return (
                            <button
                              key={day.getTime()}
                              type="button"
                              role="gridcell"
                              tabIndex={sameDay(day, focusDay) ? 0 : -1}
                              aria-selected={isSelected}
                              aria-disabled={off || undefined}
                              aria-current={isToday ? "date" : undefined}
                              aria-label={fmt.full.format(day)}
                              onClick={() => {
                                setFocusDay(day)
                                pickDay(day)
                              }}
                              className={cn(
                                "relative z-10 m-px h-9 rounded-lg text-sm tabular-nums transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
                                inMonth ? "text-zinc-200" : "text-zinc-600",
                                isSelected ? "font-semibold text-white" : "hover:bg-white/[0.06] hover:text-white",
                                isToday && !isSelected && "shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22)]",
                                off && "cursor-not-allowed text-zinc-700 line-through decoration-zinc-700 hover:bg-transparent hover:text-zinc-700",
                              )}
                            >
                              {day.getDate()}
                            </button>
                          )
                        })}
                      </div>
                    ))}
                  </motion.div>
                </AnimatePresence>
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
              {(
                [
                  ["now", "dateTime.now"],
                  ["15m", "dateTime.plus15"],
                  ["1h", "dateTime.plus1h"],
                  ["tomorrow", "dateTime.tomorrow"],
                ] as const
              ).map(([kind, key]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => quick(kind)}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-300 transition-colors duration-150 hover:border-white/20 hover:bg-white/[0.08] hover:text-white focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 active:scale-[0.97] motion-reduce:active:scale-100"
                >
                  {t(key)}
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
                  disabled={!value}
                  onClick={() => {
                    onChange("")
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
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
    <motion.span
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 h-1/6 w-[calc(100%/7)] p-px"
      style={{ x, y }}
    >
      <span className="block h-full rounded-lg bg-white/[0.14] shadow-[0_0_18px_-6px_rgba(92,225,255,0.55)]" />
    </motion.span>
  )
}
