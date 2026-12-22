"use client"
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

/** "HH:MM" in ms from midnight, or null */
function readClock(time: string) {
	const [, hours, minutes] = /^(\d{1,2}):(\d\d)$/.exec(time.trim()) ?? []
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
	error,
	onChange,
}: {
	/** "HH:MM"; without one there is no repeating maintenance */
	time: string
	minutes: number
	/** The most minutes the bot allows */
	longest: number
	error?: string | null
	/** What changed: a time of `undefined` turns it off */
	onChange: (change: { time?: string | undefined; minutes?: number }) => void
}) {
	const t = useT()
	const start = readClock(time)
	const span = start === null ? null : { start, end: start + minutes * MINUTE }

	function pick(next: Span) {
		if (!span) return
		const most = longest * MINUTE
		// Where it would get too long, it keeps its length and the other end comes along
		const tooLong = next.end - next.start > most
		const kept = Math.min(minutes * MINUTE, most)
		const from = Math.min(tooLong && next.start === span.start ? next.end - kept : next.start, DAY - MINUTE)
		const length = tooLong ? kept : Math.min(Math.max(next.end - from, MINUTE), most)
		onChange({
			...(from !== span.start && { time: writeClock(from) }),
			...(length !== minutes * MINUTE && { minutes: length / MINUTE }),
		})
	}

	return (
		<div role="group" aria-label={t("admin.window")} className="space-y-1.5 md:col-span-2">
			<div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2">
				<span className="text-sm font-medium leading-none text-zinc-200">{t("admin.window")}</span>
				{span && (
					<Button type="button" variant="ghost" size="sm" onClick={() => onChange({ time: undefined })}>
						{t("admin.windowOff")}
					</Button>
				)}
			</div>
			{span ? (
				<TimeRange aria-label={t("admin.window")} unit="minute" max={DAY + longest * MINUTE} value={span} onChange={pick} />
			) : (
				<Button type="button" variant="outline" onClick={() => onChange({ time: writeClock(USUAL_START) })}>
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
		</div>
	)
}
