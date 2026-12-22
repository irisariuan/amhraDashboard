/** Where the steps of a slider are, as shares (0 to 1) of the way from `min` to `max`. None without `steps` */
export function stepShares(steps: number | undefined, min: number, max: number) {
	if (!steps || steps <= 0 || max <= min) return []
	// A little over, as 0.3 / 0.1 is just under 3
	const count = Math.floor((max - min) / steps + 1e-6)
	return Array.from({ length: count + 1 }, (_, i) => Math.min((i * steps) / (max - min), 1))
}

/** The share of the nearest step, or `share` itself without steps */
export function nearestStep(share: number, shares: number[]) {
	return shares.reduce((best, step) => (Math.abs(step - share) < Math.abs(best - share) ? step : best), shares[0] ?? share)
}

/**
 * Where a thumb dragged to `share` rests: each step holds on to it, and half
 * way it slips over to the next. `unit` is one step as a share of the whole;
 * the higher `hold`, the longer it holds on.
 */
export function pullToStep(share: number, unit: number, hold = 2.4) {
	const last = Math.floor(1 / unit + 1e-6)
	const place = Math.min(Math.max(share / unit, 0), last)
	const step = Math.round(place)
	const off = place - step
	return (step + Math.sign(off) * 0.5 * Math.abs(off * 2) ** hold) * unit
}

// The least room (px) between two dots
const ROOM = 10
const NICE = [1, 2, 5, 10, 15, 20, 30, 50, 60, 100, 200, 300, 500, 600, 1000, 1800, 2000, 3600, 5000, 10_000]

/**
 * Which steps get a dot: as many as fit, `every` so many of them. `unit` is
 * one step as a share of the whole, `length` the slider's length in px. Zoomed
 * in, the dots that were there stay and others join them.
 */
export function dotsEvery(unit: number, length: number, zoom: number) {
	const count = Math.floor(1 / unit + 1e-6)
	const fits = (every: number, by: number) => every * unit * length * by >= ROOM
	const nice = NICE.find(every => fits(every, 1)) ?? count
	// Better one that ends on the last step, if that does not leave too few
	let whole = nice
	while (whole < count && !(count % whole === 0 && fits(whole, 1))) whole++
	const base = whole <= nice * 2.5 ? whole : nice
	if (zoom <= 1.01) return base
	for (let every = 1; every < base; every++) if (base % every === 0 && fits(every, zoom)) return every
	return base
}
