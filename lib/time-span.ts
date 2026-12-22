/** Times inside something, such as a song, in whole milliseconds */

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

/** Reads "1:02:03.5", "1:23.456" or plain seconds, "83.4"; null for anything else */
export function readSpan(text: string): number | null {
	const m = /^(?:(?:(\d+):)?(\d+):)?(\d+)?(?:[.,](\d*))?$/.exec(text.trim().replaceAll("：", ":"))
	if (!m || (!m[3] && !m[4])) return null
	const [h, min, s] = [m[1], m[2], m[3]].map((part) => Number(part ?? 0))
	return ((h * 60 + min) * 60 + s) * 1000 + Number((m[4] ?? "").slice(0, 3).padEnd(3, "0"))
}

/** How much one step is worth for the digit at `index` of a written time, 0 if there is none */
export function digitWorth(text: string, index: number): number {
	if (!/\d/.test(text[index] ?? "")) return 0
	const dot = text.indexOf(".")
	if (dot >= 0 && index > dot) return 100 / 10 ** (index - dot - 1)
	const whole = dot < 0 ? text : text.slice(0, dot)
	const colons = whole.slice(index).split(":").length - 1
	const unit = [1000, 60_000, 3_600_000][colons]
	const next = whole.indexOf(":", index)
	return unit * 10 ** ((next < 0 ? whole.length : next) - index - 1)
}
