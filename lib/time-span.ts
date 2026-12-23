/** Times inside something, such as a song, in whole milliseconds */

/** The smallest part of a time that is shown and can be picked */
export type TimeUnit = "ms" | "second" | "minute" | "hour" | "day"
export const UNIT_MS: Record<TimeUnit, number> = { ms: 1, second: 1000, minute: 60_000, hour: 3_600_000, day: 86_400_000 }
// Read as if they were seconds, minutes, hours and days are this many times as long
const TIMES: Record<TimeUnit, number> = { ms: 1, second: 1, minute: 60, hour: 3600, day: 86_400 }

const pad = (n: number, to = 2) => String(n).padStart(to, "0")

/** 83456 as "1:23.456". `parts` is how many digits follow the seconds, `hours` shows them even at 0 */
export function writeSpan(ms: number, parts: 0 | 1 | 2 | 3 = 3, hours = false): string {
	const all = Math.max(Math.round(ms), 0)
	const h = Math.floor(all / 3_600_000)
	const m = Math.floor(all / 60_000) % 60
	const s = Math.floor(all / 1000) % 60
	const start = h || hours ? `${h}:${pad(m)}` : String(m)
	return `${start}:${pad(s)}${parts ? `.${pad(all % 1000, 3).slice(0, parts)}` : ""}`
}

/** A time down to its unit: "1:23.456", "1:23", "1:23" for an hour and 23 minutes, or "1" for an hour or a day */
export function writeTime(ms: number, unit: TimeUnit, hours = false): string {
	if (unit === "hour" || unit === "day") return String(Math.round(ms / UNIT_MS[unit]))
	if (unit !== "minute") return writeSpan(ms, unit === "ms" ? 3 : 0, hours)
	const all = Math.round(ms / 60_000)
	return `${Math.floor(all / 60)}:${pad(all % 60)}`
}

/** How such a time is put together, to tell "1:23" and "1:23" apart */
export const shapeOf = (unit: TimeUnit, hours: boolean) =>
	unit === "day" ? "d" : unit === "hour" ? "h" : unit === "minute" ? "h:mm" : `${hours ? "h:mm" : "m"}:ss${unit === "ms" ? ".000" : ""}`

/** Reads what `writeTime` writes, and also a plain number of units; null for anything else */
export function readTime(text: string, unit: TimeUnit): number | null {
	const read = readSpan(text)
	return read === null ? null : Math.round((read * TIMES[unit]) / UNIT_MS[unit]) * UNIT_MS[unit]
}

/** Reads "1:02:03.5", "1:23.456" or plain seconds, "83.4"; null for anything else */
export function readSpan(text: string): number | null {
	const m = /^(?:(?:(\d+):)?(\d+):)?(\d+)?(?:[.,](\d*))?$/.exec(text.trim().replaceAll("：", ":"))
	if (!m || (!m[3] && !m[4])) return null
	const [h, min, s] = [m[1], m[2], m[3]].map((part) => Number(part ?? 0))
	return ((h * 60 + min) * 60 + s) * 1000 + Number((m[4] ?? "").slice(0, 3).padEnd(3, "0"))
}

/** How much one step is worth for the digit at `index` of a written time, 0 if there is none */
export function digitWorth(text: string, index: number, timeUnit: TimeUnit): number {
	if (!/\d/.test(text[index] ?? "")) return 0
	const dot = text.indexOf(".")
	if (dot >= 0 && index > dot) return 100 / 10 ** (index - dot - 1)
	const whole = dot < 0 ? text : text.slice(0, dot)
	const colons = whole.slice(index).split(":").length - 1
	const unit = [1000, 60_000, 3_600_000][colons] * TIMES[timeUnit]
	const next = whole.indexOf(":", index)
	return unit * 10 ** ((next < 0 ? whole.length : next) - index - 1)
}

/**
 * What is typed on a pad, with its colons in: without any typed, the digits
 * fill up from the seconds as on a microwave, so "123" is "1:23"
 */
export function groupTyped(typed: string, unit: TimeUnit): string {
	const [whole, part] = typed.split(".")
	const grouped = unit === "hour" || unit === "day" || whole.includes(":") ? whole : whole.replace(/\B(?=(\d\d)+$)/g, ":")
	return (grouped || "0") + (part === undefined ? "" : `.${part}`)
}

export const readTyped = (typed: string, unit: TimeUnit) => readTime(groupTyped(typed, unit).replace(/:$/, ":0"), unit) ?? 0
