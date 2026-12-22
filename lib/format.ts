import { LANG_TAGS, type Lang } from "@/lib/i18n/config"
import type { T } from "@/lib/i18n/translate"

/** Seconds → `HH:mm:ss` (video durations). */
export function formatDuration(totalSeconds: number): string {
	const seconds = Math.max(0, Math.floor(totalSeconds))
	const h = Math.floor(seconds / 3600)
	const m = Math.floor((seconds % 3600) / 60)
	const s = seconds % 60
	return [h, m, s].map(v => v.toString().padStart(2, "0")).join(":")
}

/** Seconds → `mm:ss` (playback clock). */
export function formatClock(totalSeconds: number): string {
	const seconds = Math.max(0, totalSeconds)
	const m = Math.floor(seconds / 60)
	const s = Math.floor(seconds % 60)
	return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
}

/** Cached Intl formatters, one per language and style. */
const dateFormatters = new Map<string, Intl.DateTimeFormat>()
function dateFormatter(lang: Lang, style: "log" | "line" | "schedule") {
	const id = `${lang}:${style}`
	let formatter = dateFormatters.get(id)
	if (!formatter) {
		formatter = new Intl.DateTimeFormat(
			LANG_TAGS[lang],
			{
				log: { dateStyle: "medium", timeStyle: "short" },
				line: { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" },
				schedule: { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
			}[style] as Intl.DateTimeFormatOptions,
		)
		dateFormatters.set(id, formatter)
	}
	return formatter
}

/** Timestamp → `Jul 17, 2026, 2:30 PM`, in the shown language. */
export function formatLogDate(time: string | number, lang: Lang): string {
	return dateFormatter(lang, "log").format(new Date(time))
}

/** Timestamp → `Jul 17, 2:30:05 PM` (a line of the log, none of which is a year old). */
export function formatLogTime(time: number, lang: Lang): string {
	return dateFormatter(lang, "line").format(new Date(time))
}

/** `3d 4h` / `5h 12m` / `4m 05s` style spans: the two largest units. */
function span(t: T, d: number, h: number, m: number, s?: number): string {
	if (d > 0) return `${t("time.days", { n: d })} ${t("time.hours", { n: h })}`
	if (h > 0) return `${t("time.hours", { n: h })} ${t("time.minutes", { n: m })}`
	if (s === undefined) return t("time.minutes", { n: m })
	if (m > 0) return `${t("time.minutes", { n: m })} ${t("time.seconds", { n: s.toString().padStart(2, "0") })}`
	return t("time.seconds", { n: s })
}

/** Milliseconds ahead → `in 2d 3h` / `in 3h 12m` / `in 4m 05s` / `in 8s` (schedules). */
export function formatCountdown(ms: number, t: T): string {
	const total = Math.max(0, Math.ceil(ms / 1000))
	const d = Math.floor(total / 86400)
	const h = Math.floor((total % 86400) / 3600)
	const m = Math.floor((total % 3600) / 60)
	const s = total % 60
	return t("time.in", { time: span(t, d, h, m, s) })
}

/** Timestamp → `Thu, Oct 22, 9:30 PM` (schedules, in the viewer's timezone and language). */
export function formatScheduleDate(time: number, lang: Lang): string {
	return dateFormatter(lang, "schedule").format(new Date(time))
}

/** Bytes → `1.2 GB` / `340 MB` / `12 KB`. */
export function formatBytes(bytes: number): string {
	const units = ["B", "KB", "MB", "GB", "TB"]
	let value = Math.max(0, bytes)
	let unit = 0
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024
		unit++
	}
	return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

/** Milliseconds → `3d 4h` / `5h 12m` / `8m` (uptime). */
export function formatUptime(ms: number, t: T): string {
	const minutes = Math.max(0, Math.floor(ms / 60_000))
	const d = Math.floor(minutes / 1440)
	const h = Math.floor((minutes % 1440) / 60)
	const m = minutes % 60
	return span(t, d, h, m)
}

/** Timestamp in the past → `just now` / `5m ago` / `3h ago` / `2d ago`. */
export function formatAgo(time: string | number, t: T, now = Date.now()): string {
	const seconds = Math.max(0, Math.floor((now - new Date(time).getTime()) / 1000))
	if (seconds < 45) return t("time.justNow")
	const minutes = Math.round(seconds / 60)
	if (minutes < 60) return t("time.ago", { time: t("time.minutes", { n: minutes }) })
	const hours = Math.round(minutes / 60)
	if (hours < 48) return t("time.ago", { time: t("time.hours", { n: hours }) })
	return t("time.ago", { time: t("time.days", { n: Math.round(hours / 24) }) })
}
