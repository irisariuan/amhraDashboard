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

// A drag has to get this far to the next step (as a share of the way) to go over to it
const HOLD = 0.6

/**
 * The step a thumb dragged to `share` rests on: the one it is on (`now`) until
 * the pointer is clearly nearer to another, so it does not flick between two.
 * `unit` is one step as a share of the whole.
 */
export function holdStep(share: number, unit: number, now: number) {
	if (Math.abs(share - now) <= unit * HOLD) return now
	const last = Math.floor(1 / unit + 1e-6)
	return Math.min(Math.min(Math.max(Math.round(share / unit), 0), last) * unit, 1)
}

// The least room (px) between two dots
const ROOM = 10
const NICE = [1, 2, 5, 10, 15, 20, 30, 50, 60, 100, 200, 300, 500, 600, 1000, 1800, 2000, 3600, 5000, 10_000]

/**
 * Which steps get a dot: `every` so many, the first being those that fit
 * without zooming in and each next one those that join them in between. `unit`
 * is one step as a share of the whole, `length` the slider's length in px.
 */
export function dotTiers(unit: number, length: number) {
	const count = Math.floor(1 / unit + 1e-6)
	const fits = (every: number) => every * unit * length >= ROOM
	const nice = NICE.find(fits) ?? count
	// Better one that ends on the last step, if that does not leave too few
	let whole = nice
	while (whole < count && !(count % whole === 0 && fits(whole))) whole++
	const tiers = [Math.max(whole <= nice * 2.5 ? whole : nice, 1)]
	while (tiers[tiers.length - 1] > 1) {
		const last = tiers[tiers.length - 1]
		let by = 2
		while (last % by) by++
		tiers.push(last / by)
	}
	return tiers
}

/** How much of a dot there is (0 to 1), growing as the room between those of its tier does */
export const dotGrowth = (gap: number) => Math.min(Math.max((gap - ROOM * 0.8) / (ROOM * 0.4), 0), 1)
