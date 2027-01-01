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
const ROOM = 7.5
const NICE = [1, 2, 5, 10, 15, 20, 30, 50, 60, 100, 200, 300, 500, 600, 1000, 1800, 2000, 3600, 5000, 10_000]

/**
 * Which steps get a dot: `every` so many, the first being those that fit
 * without zooming in and each next one those that join them in between. `unit`
 * is one step as a share of the whole, `length` the slider's length in px.
 * `first` asks for every so many steps to begin with, if there is room.
 */
export function dotTiers(unit: number, length: number, first?: number) {
	const count = Math.floor(1 / unit + 1e-6)
	const fits = (every: number) => every * unit * length >= ROOM
	const nice = NICE.find(fits) ?? count
	// Better one that ends on the last step, if that does not leave too few
	let whole = nice
	while (whole < count && !(count % whole === 0 && fits(whole))) whole++
	const tiers = [first && fits(first) ? first : Math.max(whole <= nice * 2.5 ? whole : nice, 1)]
	while (tiers[tiers.length - 1] > 1) {
		const last = tiers[tiers.length - 1]
		let by = 2
		while (last % by) by++
		tiers.push(last / by)
	}
	return tiers
}

// Zoomed in this far, the dots in between are there in full
export const DEEP_FROM = 1.4

/** Every how many steps a drag stops: at the dots that show, so never between two of them */
export function stopsEvery(unit: number, length: number, zoom: number, first?: number) {
	const tiers = dotTiers(unit, length, first)
	if (zoom < DEEP_FROM) return tiers[0]
	return tiers.findLast(every => dotGrowth(every * unit * length * zoom) === 1) ?? tiers[0]
}

/**
 * The step a thumb dragged to `share` rests on, of those with a dot (`every`
 * so many) and the very last. Like `holdStep`, it stays on the one it is on
 * (`now`, if any) until the pointer is clearly nearer to another.
 */
export function restStep(share: number, unit: number, every: number, now?: number) {
	const gap = unit * every
	const end = share <= 0 || share >= 1
	if (now !== undefined && !end && Math.abs(share - now) <= gap * HOLD) return now
	const last = Math.min(Math.floor(1 / unit + 1e-6) * unit, 1)
	const stop = Math.min(Math.max(Math.round(share / gap), 0) * gap, last)
	return Math.abs(last - share) < Math.abs(stop - share) ? last : stop
}

/**
 * How many marks go around a dial whose whole is `count` steps, so that each
 * is on a step. `likes` are the numbers to choose from, the best first.
 */
export function markCount(count: number, likes: number[]) {
	const whole = Math.round(count)
	if (Math.abs(count - whole) > 1e-6 || whole < 1) return likes[0]
	return likes.find(marks => whole % marks === 0) ?? (whole <= 30 ? whole : likes[0])
}

/** How much of a dot there is (0 to 1), growing as the room between those of its tier does */
export const dotGrowth = (gap: number) => Math.min(Math.max((gap - ROOM * 0.8) / (ROOM * 0.4), 0), 1)
