/** How the glow around the cover follows the music. The bot works out how strong the sounds are; this makes a movement of it. */

/** Bass, middle and high sounds */
export const BANDS = 3

/** What a moment is compared with: this much of the song on either side of it */
const AROUND_MS = 3000
/** A band that hardly changes (in the bot's units, 3.5 a dB) stays calm rather than flickering */
const LEAST_SPREAD = 36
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
	const around = Math.max(1, Math.round(AROUND_MS / stepMs)) * BANDS
	for (let i = 0; i < bytes.length; i++) {
		// Against its own surroundings, so a loud chorus moves as much as a quiet verse
		let low = 255
		let high = 0
		for (let j = Math.max(i % BANDS, i - around); j < bytes.length && j <= i + around; j += BANDS) {
			if (bytes[j] < low) low = bytes[j]
			if (bytes[j] > high) high = bytes[j]
		}
		const loud = Math.min(Math.max((high - QUIET) / (LOUD - QUIET), 0), 1)
		strengths[i] = ((bytes[i] - low) / Math.max(high - low, LEAST_SPREAD)) * loud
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
const FALL_MS = 260

/** One frame on: up at once with a beat, and down slowly after it */
export function follow(shown: number, wanted: number, passedMs: number) {
	return shown + (wanted - shown) * (1 - Math.exp(-passedMs / (wanted > shown ? RISE_MS : FALL_MS)))
}
