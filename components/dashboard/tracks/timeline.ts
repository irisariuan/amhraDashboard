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
 * `receivedAt`. What plays stays where it is on the clock; what is paused, stalled, or
 * waits for something, moves along with `now`.
 */
export function layOut(lanes: readonly MixTrack[], receivedAt: number, now: number): LaneSong[] {
	const copies = new Map<string, number>()
	for (const lane of lanes)
		for (const song of [lane.playing ?? lane.loading, ...lane.queue])
			if (song) copies.set(song.url, (copies.get(song.url) ?? 0) + 1)
	return lanes.flatMap(lane => {
		// Copies of a song are told apart within their queue, so that one that ends elsewhere changes nothing here
		const seen = new Map<string, number>()
		const name = (song: MixSong) => {
			if (copies.get(song.url) === 1) return song.url
			const nth = seen.get(song.url) ?? 0
			seen.set(song.url, nth + 1)
			return `${song.url}@${lane.id}#${nth}`
		}
		const from = lane.paused || lane.stalled ? now : receivedAt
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

/** A move the bot has not answered yet. */
export interface Move {
	url: string
	from: { track: string; index: number }
	to: { track: string; index: number; gapMs: number }
	/** When it was dropped */
	at: number
	/** Its queue is one the bot still has to make */
	isNew: boolean
	/** On its way to the bot */
	sent?: boolean
}

/** Adds a move to those that wait. The same song moved again before it was sent is one move. */
export function addMove(moves: readonly Move[], next: Move): Move[] {
	const last = moves.at(-1)
	const same = last && !last.sent && last.url === next.url && last.to.track === next.from.track && last.to.index === next.from.index
	if (!same) return [...moves, next]
	// Moved within the new queue, that one still has to be made
	const isNew = next.isNew || (last.isNew && next.to.track === last.to.track)
	return [...moves.slice(0, -1), { ...next, from: last.from, isNew }]
}

/** The queues of a reply that came at `receivedAt`, with a move already made, unless they have it. */
export function applyMove(lanes: readonly MixTrack[], { url, from, to, at }: Move, receivedAt: number): MixTrack[] {
	const source = lanes.find(lane => lane.id === from.track)
	const song = source?.queue[from.index]
	const there = lanes.find(lane => lane.id === to.track)?.queue[to.index]
	if (!source || song?.url !== url || (there?.url === url && there.gapBeforeMs === to.gapMs)) return [...lanes]
	const all = [...lanes]
	if (!all.some(lane => lane.id === to.track))
		all.push({ id: to.track, volume: source.volume, gapMs: source.gapMs, loop: false, playing: null, loading: null, queue: [], dueInMs: null })
	return all.map(lane => {
		if (lane.id !== from.track && lane.id !== to.track) return lane
		const queue = [...lane.queue]
		if (lane.id === from.track) queue.splice(from.index, 1)
		const next = { ...lane, queue }
		if (lane.id !== to.track) return next
		queue.splice(to.index, 0, { ...song, gapBeforeMs: to.gapMs })
		// With nothing before it, it waits from when it was dropped
		if (to.index === 0 && !lane.playing && !lane.loading) next.dueInMs = lane.paused ? to.gapMs : Math.max(0, at + to.gapMs - receivedAt)
		return next
	})
}

/** The number the bot gives a new queue: the lowest free one. */
export function freeNumber(lanes: readonly MixTrack[]) {
	let number = 2
	while (lanes.some(lane => lane.id === String(number))) number++
	return String(number)
}
