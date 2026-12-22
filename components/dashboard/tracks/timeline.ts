import type { MixSong, MixTrack } from "@/lib/api/types"

/** Where the songs of the queues are in time. Times are in ms, on the clock. */

/** The row a song is dropped on for a queue of its own. */
export const NEW_LANE = "new"
/** How long a song is drawn whose length the bot did not know. */
export const UNKNOWN_MS = 180_000
/** The bot's cap on the silence before a dropped song, kept in step with MAX_LEAD_IN_MS there. */
export const MAX_LEAD_IN_MS = 6 * 60 * 60_000

export interface LaneSong {
	/** The same while the song stays queued, wherever it moves */
	id: string
	lane: string
	song: MixSong
	/** Its place in the queue; null for the song playing or loading, which can't move */
	index: number | null
	start: number
	end: number
	state: "playing" | "loading" | "queued"
}

/** The silence before a queued song: its own, where it was placed, or the queue's. */
function gapBefore(track: MixTrack, index: number) {
	return track.queue[index]?.gapBeforeMs ?? track.gapMs
}

/**
 * Every song of the queues from when to when, as of a reply that came at
 * `receivedAt`. What plays stays where it is on the clock; what is paused, or
 * waits for something, moves along with `now`.
 */
export function layOut(lanes: readonly MixTrack[], receivedAt: number, now: number): LaneSong[] {
	const seen = new Map<string, number>()
	const name = (song: MixSong) => {
		const nth = seen.get(song.url) ?? 0
		seen.set(song.url, nth + 1)
		return `${song.url}#${nth}`
	}
	return lanes.flatMap(lane => {
		const from = lane.paused ? now : receivedAt
		const speed = lane.speed || 1
		const lasts = (song: MixSong) => (song.durationMs || UNKNOWN_MS) / speed
		const songs: LaneSong[] = []
		let at = now
		if (lane.playing) {
			const start = from - lane.playing.positionMs / speed
			// One still playing after its time is up, or of unknown length, goes on until now
			at = Math.max(start + lasts(lane.playing), now)
			songs.push({ id: name(lane.playing), lane: lane.id, song: lane.playing, index: null, start, end: at, state: "playing" })
		} else if (lane.loading) {
			at = now + lasts(lane.loading)
			songs.push({ id: name(lane.loading), lane: lane.id, song: lane.loading, index: null, start: now, end: at, state: "loading" })
		} else if (lane.dueInMs !== null) {
			at = Math.max(from + lane.dueInMs, now)
		}
		lane.queue.forEach((song, index) => {
			// The wait before the first one is in `dueInMs` when nothing plays
			if (index > 0 || lane.playing || lane.loading) at += gapBefore(lane, index)
			const end = at + lasts(song)
			songs.push({ id: name(song), lane: lane.id, song, index, start: at, end, state: "queued" })
			at = end
		})
		return songs
	})
}

/**
 * Where a song dropped on a lane to start at `start` lands: its index among
 * the lane's queued songs (the dragged one left out), when it will actually
 * start, and the silence before it. It can start no earlier than the song
 * before it ends; on a lane with nothing before it, no earlier than now.
 */
export function place(start: number, others: readonly LaneSong[], lane: string, now: number) {
	const songs = others.filter(song => song.lane === lane)
	const queued = songs.filter(song => song.index !== null)
	// A start snapped onto a song's own start goes in front of it
	const before = queued.filter(song => song.start < start)
	const previous = before.at(-1) ?? songs.find(song => song.index === null)
	const base = previous ? previous.end : now
	const gapMs = Math.min(Math.round(Math.max(0, start - base)), MAX_LEAD_IN_MS)
	return { index: before.length, start: base + gapMs, gapMs }
}

/** The lanes with a song already where it was dropped, to show until the bot answers. */
export function moveSong(
	lanes: readonly MixTrack[],
	from: { track: string; index: number },
	to: { track: string; index: number; gapMs: number },
	now: number,
	receivedAt: number,
): MixTrack[] {
	const song = lanes.find(lane => lane.id === from.track)?.queue[from.index]
	if (!song) return [...lanes]
	const all = [...lanes]
	let track = to.track
	if (track === NEW_LANE) {
		// The bot gives it the lowest free number too
		let number = 2
		while (all.some(lane => lane.id === String(number))) number++
		track = String(number)
		all.push({ id: track, volume: 1, gapMs: 0, loop: false, playing: null, loading: null, queue: [], dueInMs: null })
	}
	return all.map(lane => {
		if (lane.id !== from.track && lane.id !== track) return lane
		const queue = [...lane.queue]
		if (lane.id === from.track) queue.splice(from.index, 1)
		const next = { ...lane, queue }
		if (lane.id !== track) return next
		queue.splice(to.index, 0, { ...song, gapBeforeMs: to.gapMs })
		// With nothing before it, it waits from now on
		if (to.index === 0 && !lane.playing && !lane.loading) next.dueInMs = to.gapMs + (lane.paused ? 0 : now - receivedAt)
		return next
	})
}
