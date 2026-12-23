"use client"
import { useEffect, useRef } from "react"
import { Clock } from "lucide-react"
import { useT } from "@/components/i18n/i18n-provider"
import { Button } from "@/components/ui/button"
import { TimeRange, type Span } from "@/components/ui/time-range"
import { formatUptime } from "@/lib/format"
import { UNIT_MS, writeTime } from "@/lib/time-span"

const MINUTE = UNIT_MS.minute
const DAY = 24 * UNIT_MS.hour
/** Where a new one starts: when the fewest people listen */
const USUAL_START = 4 * UNIT_MS.hour

/** "HH:MM" in ms from midnight, or null where the bot can't read it either */
function readClock(time: string) {
	const [, hours, minutes] = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time.trim()) ?? []
	return minutes === undefined ? null : Number(hours) * UNIT_MS.hour + Number(minutes) * MINUTE
}

const writeClock = (ms: number) => writeTime(ms % DAY, "minute").padStart(5, "0")

/**
 * When the repeating maintenance starts and ends, on one ruler. It may run past
 * midnight, so the ruler goes on into the next day by as long as it can last.
 */
export function MaintenanceWindow({
	time,
	minutes,
	longest,
	usual,
	hint,
	error,
	onChange,
}: {
	/** "HH:MM"; without one there is no repeating maintenance */
	time: string
	minutes: number
	/** The most minutes the bot allows */
	longest: number
	/** What the bot takes without a length of its own, if it says */
	usual?: number
	/** The bot's own words about it */
	hint?: string
	error?: string | null
	/** What changed: a time of `undefined` turns it off, minutes of `undefined` are the usual ones */
	onChange: (change: { time?: string; minutes?: number }) => void
}) {
	const t = useT()
	const start = readClock(time)
	const span = start === null ? null : { start, end: start + minutes * MINUTE }

	const most = longest * MINUTE
	const length = Math.min(minutes * MINUTE, most)

	function pick(next: Span) {
		if (!span) return
		const picked = next.end - next.start
		// Moved as a whole, or where it would get too long, it keeps its length
		const keeps = picked === minutes * MINUTE || picked > most
		const from = Math.min(keeps && next.start === span.start ? next.end - length : next.start, DAY - MINUTE)
		const lasts = keeps ? length : Math.min(Math.max(next.end - from, MINUTE), most)
		onChange({
			...(from !== span.start && { time: writeClock(from) }),
			...(lasts !== minutes * MINUTE && { minutes: lasts / MINUTE === usual ? undefined : lasts / MINUTE }),
		})
	}

	/** On a clock: a typed start takes the length along, and an end before the start is the next day's */
	function typed(part: "start" | "length" | "end", ms: number): Span {
		const from = start ?? 0
		if (part === "length") return { start: from, end: from + Math.min(Math.max(ms, MINUTE), most) }
		if (part === "start") return { start: ms % DAY, end: (ms % DAY) + length }
		const lasts = (((ms - from) % DAY) + DAY) % DAY
		if (lasts && lasts <= most) return { start: from, end: from + lasts }
		// Too far from the start, which comes along then
		const begins = (((ms - length) % DAY) + DAY) % DAY
		return { start: begins, end: begins + length }
	}

	// Its one button makes way for the other, which gets the focus
	const turn = useRef<HTMLButtonElement>(null)
	const turned = useRef(false)
	const on = span !== null
	useEffect(() => {
		if (turned.current) turn.current?.focus({ preventScroll: true })
		turned.current = false
	}, [on])
	const switchTo = (next: string | undefined) => {
		turned.current = true
		onChange({ time: next })
	}

	return (
		<div role="group" aria-label={t("admin.window")} className="space-y-1.5 md:col-span-2">
			<div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2">
				<span className="text-sm font-medium leading-none text-zinc-200">{t("admin.window")}</span>
				{span && (
					<Button ref={turn} type="button" variant="ghost" size="sm" onClick={() => switchTo(undefined)}>
						{t("admin.windowOff")}
					</Button>
				)}
			</div>
			{span ? (
				<TimeRange aria-label={t("admin.window")} unit="minute" max={DAY + longest * MINUTE} value={span} onChange={pick} typed={typed} lengths longest={most} />
			) : (
				<Button ref={turn} type="button" variant="outline" onClick={() => switchTo(writeClock(USUAL_START))}>
					<Clock aria-hidden className="h-4 w-4" />
					{t("admin.windowSet")}
				</Button>
			)}
			{error ? (
				<p className="text-xs text-red-300">{error}</p>
			) : (
				<p className="text-xs text-zinc-500">
					{span
						? t(span.end >= DAY ? "admin.windowNextDay" : "admin.windowSameDay", {
								start: writeClock(span.start),
								end: writeClock(span.end),
								length: formatUptime(span.end - span.start, t),
							})
						: t("admin.windowNone")}
				</p>
			)}
			{hint && <p className="text-xs text-zinc-500">{hint}</p>}
		</div>
	)
}
