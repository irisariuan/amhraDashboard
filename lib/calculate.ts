/*
  A small calculator for the numpad: + − × ÷, brackets and percent. It reads
  the text itself, so nothing typed is ever run as code.
*/

/**
 * What `text` comes to, or null while it is not a whole sum. As on a pocket
 * calculator, "200 + 10%" is 220 and "50%" alone is 0.5. Brackets left open
 * at the end count as closed.
 */
export function calculate(text: string): number | null {
	const parts = text.match(/\d+\.?\d*|\.\d+|[^\s\d.]|\./g) ?? []
	let at = 0

	// Not a number means "cannot be read" all the way up
	function single(): number {
		const part = parts[at++]
		if (part === "−") return -single()
		if (part === "+") return single()
		if (part === "(") {
			const inside = sum()
			if (at < parts.length && parts[at++] !== ")") return NaN
			return inside
		}
		return part === undefined || !/\d/.test(part) ? NaN : Number(part)
	}

	/** A product, and whether it is nothing but a percentage */
	function product(): [value: number, percent: boolean] {
		let percent = false
		const next = () => {
			let value = single()
			percent = false
			while (parts[at] === "%") {
				at++
				percent = true
				value /= 100
			}
			return value
		}
		let value = next()
		let alone = true
		while (parts[at] === "×" || parts[at] === "÷") {
			alone = false
			value = parts[at++] === "×" ? value * next() : value / next()
		}
		return [value, alone && percent]
	}

	function sum(): number {
		let [value] = product()
		while (parts[at] === "+" || parts[at] === "−") {
			const way = parts[at++] === "+" ? 1 : -1
			const [by, percent] = product()
			value += way * (percent ? value * by : by)
		}
		return value
	}

	const value = sum()
	if (at < parts.length || !Number.isFinite(value)) return null
	// Without the noise of adding decimals: 0.1 + 0.2 is 0.3
	return Number(value.toFixed(10)) + 0
}

/** The nearest value a field with these limits takes */
export function fit(value: number, { min, max, step }: { min: string; max: string; step: string }): number {
	const low = min === "" ? -Infinity : Number(min)
	const high = max === "" ? Infinity : Number(max)
	const by = step === "any" ? 0 : Number(step) || 1
	const from = Number.isFinite(low) ? low : 0
	const onStep = (n: number, round: (n: number) => number) => (by ? Number((from + round(Number(((n - from) / by).toFixed(6))) * by).toFixed(10)) : n)
	const near = Math.max(onStep(value, Math.round), low)
	return near > high ? onStep(high, Math.floor) : near
}
