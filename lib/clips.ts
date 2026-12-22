/*
  Where things on a timeline may go. Times are in ms; on one row nothing lies
  over anything else.
*/
export interface Clip {
	id: string
	row: string
	start: number
	end: number
}

/** Moves a time to the nearest of `edges` no further than `reach` away. `edge` is the one it met */
export function snapTo(start: number, length: number, edges: readonly number[], reach: number) {
	let best: { start: number; edge: number; by: number } | null = null
	for (const edge of edges) {
		// Its start meets the edge, or its end does
		for (const at of length ? [edge, edge - length] : [edge]) {
			const by = Math.abs(at - start)
			if (by <= reach && (!best || by < best.by)) best = { start: at, edge, by }
		}
	}
	return { start: best?.start ?? start, edge: best?.edge ?? null }
}

/** The free place for something `length` long that is nearest to `start`; null if there is none */
export function freePlace(others: readonly Clip[], row: string, start: number, length: number, max: number): number | null {
	const taken = others.filter((clip) => clip.row === row).sort((a, b) => a.start - b.start)
	let best: number | null = null
	let from = 0
	for (const clip of [...taken, { start: max, end: max }]) {
		if (clip.start - from >= length) {
			const at = Math.min(Math.max(start, from), clip.start - length)
			if (best === null || Math.abs(at - start) < Math.abs(best - start)) best = at
		}
		from = Math.max(from, clip.end)
	}
	return best
}

/** How far the start and the end of a clip can be pulled before they meet the ones beside it */
export function roomAround(clips: readonly Clip[], clip: Clip, max: number) {
	let from = 0
	let to = max
	for (const other of clips) {
		if (other.id === clip.id || other.row !== clip.row) continue
		if (other.end <= clip.start) from = Math.max(from, other.end)
		if (other.start >= clip.end) to = Math.min(to, other.start)
	}
	return { from, to }
}
