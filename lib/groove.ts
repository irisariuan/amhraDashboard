/** How the glow around the cover follows the music. The bot works out how strong the sounds are; this makes a movement of it. */

/** Bass, middle and high sounds */
export const BANDS = 3

/** What a moment is compared with: this much of the song on either side of it */
const AROUND_MS = 4000
/** Worked out this many steps apart, and in between by how near each is */
const EVERY = 10
/** What counts as the weakest and the strongest there, as shares of all levels: a single gap or bang is not the measure */
const WEAK = 0.45
const STRONG = 0.96
/**
 * Songs are mastered so loud that a beat may lift a band by 2 dB only, so that
 * much is a full groove (in the bot's units, 3.5 a dB). Less is less of one.
 */
const FULL_SPREAD = 4
/** Where a band just goes on, it glows this strong */
const STEADY = 0.25
/** How much stronger the start of a sound is than its going on, and how many steps back it is looked for */
const START = 0.6
const START_STEPS = 3
/** A band this quiet does not show; from this loud on it shows in full */
const QUIET = 70
const LOUD = 170

export interface Groove {
	stepMs: number
	/** How strong each band is, 0 to 1, step after step */
	strengths: Float32Array
}

/** The bot's levels (base64, a byte for each band of each step) as strengths */
export function readGroove(levels: string, stepMs: number): Groove {
	const bytes = Uint8Array.from(atob(levels), char => char.charCodeAt(0))
	const strengths = new Float32Array(bytes.length)
	const steps = Math.floor(bytes.length / BANDS)
	const around = Math.max(1, Math.round(AROUND_MS / stepMs))
	for (let band = 0; band < BANDS; band++) {
		const own = Uint8Array.from({ length: steps }, (_, step) => bytes[step * BANDS + band])
		// Against its own surroundings, so a loud chorus moves as much as a quiet verse
		const ranges = Array.from({ length: Math.ceil(steps / EVERY) + 1 }, (_, i) => {
			const near = own.slice(Math.max(Math.min(i * EVERY, steps - 1) - around, 0), i * EVERY + around + 1).sort()
			return [near[Math.floor((near.length - 1) * WEAK)], near[Math.floor((near.length - 1) * STRONG)]]
		})
		for (let step = 0; step < steps; step++) {
			const from = ranges[Math.floor(step / EVERY)]
			const to = ranges[Math.floor(step / EVERY) + 1]
			const share = (step % EVERY) / EVERY
			const low = from[0] + (to[0] - from[0]) * share
			const high = from[1] + (to[1] - from[1]) * share
			const spread = Math.max(high - low, 1)
			const level = Math.min(Math.max((own[step] - low) / spread, 0), 1)
			let before = own[step]
			for (let back = 1; back <= START_STEPS && back <= step; back++) before = Math.min(before, own[step - back])
			const start = Math.min((own[step] - before) / spread, 1)
			// Between two beats it is to be weak, which a curve makes it more than a line
			const beat = Math.min((1 - START) * level ** 1.5 + START * start * level + (START / 2) * level ** 3, 1)
			const full = Math.min(spread / FULL_SPREAD, 1)
			const loud = Math.min(Math.max((high - QUIET) / (LOUD - QUIET), 0), 1)
			strengths[step * BANDS + band] = (beat * full + STEADY * (1 - full)) * loud
		}
	}
	return { stepMs, strengths }
}

/** How strong a band is at a time in this part of the song; null outside it */
export function strengthAt({ stepMs, strengths }: Groove, band: number, ms: number): number | null {
	const at = ms / stepMs
	const step = Math.floor(at)
	const now = strengths[step * BANDS + band]
	if (step < 0 || now === undefined) return null
	const next = strengths[(step + 1) * BANDS + band] ?? now
	return now + (next - now) * (at - step)
}

const RISE_MS = 35
const FALL_MS = 160

/** One frame on: up at once with a beat, and down slowly after it */
export function follow(shown: number, wanted: number, passedMs: number) {
	return shown + (wanted - shown) * (1 - Math.exp(-passedMs / (wanted > shown ? RISE_MS : FALL_MS)))
}
