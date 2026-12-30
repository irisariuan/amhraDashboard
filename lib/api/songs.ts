import { apiFetch } from "./client"
import { playerTarget } from "./players"
import { type QueueItem, SongEditType, type SongReply } from "./types"
import type { MessageKey, T } from "@/lib/i18n/translate"

/** Why a player action was turned down, by the server's moderation or a web admin's lock, as newer bots say */
export type Refusal = "blocked" | "dj-only" | "queue-limit" | "cooldown" | "unknown-member" | "other-channel" | "locked" | "command-off" | "processing" | "song-changed" | "song-gone"
const REFUSALS: Record<Refusal, MessageKey> = {
	blocked: "player.refused.blocked",
	"dj-only": "player.refused.dj-only",
	"queue-limit": "player.refused.queue-limit",
	cooldown: "player.refused.cooldown",
	"unknown-member": "player.refused.unknown-member",
	"other-channel": "player.refused.other-channel",
	locked: "player.refused.locked",
	"command-off": "player.refused.command-off",
	processing: "player.refused.processing",
	"song-changed": "player.refused.song-changed",
	"song-gone": "player.refused.song-gone",
}
let lastRefusal: Refusal | null = null

/** Keeps why the last player action was refused, when the bot said */
export async function noteRefusal(res: Response) {
	lastRefusal = null
	if (res.ok || ![403, 409, 429].includes(res.status)) return
	const body: { error?: string } | null = await res.json().catch(() => null)
	if (body?.error && body.error in REFUSALS) lastRefusal = body.error as Refusal
}

/** Asking again changes nothing about these */
const FINAL = new Set<Refusal>(["blocked", "dj-only", "unknown-member", "other-channel", "locked", "command-off", "song-changed", "song-gone"])

/** Why the player action that just failed did: the server's reason if it gave one. `final` when it would fail again, `known` when it surely did not happen */
export function failure(t: T): { why: string; final: boolean; known: boolean } {
	const refusal = lastRefusal
	lastRefusal = null
	return refusal ? { why: t(REFUSALS[refusal]), final: FINAL.has(refusal), known: true } : { why: t("toast.refused"), final: false, known: false }
}

type EditDetailMap = {
	[SongEditType.AddSong]: { url: string; force?: boolean; seek?: number }
	[SongEditType.AddPlaylist]: { url: string; next?: boolean; force?: boolean }
	[SongEditType.SetCrossfade]: { crossfadeMs?: number; skipFadeMs?: number }
	/** `url` is the song it was done to: the bot turns it down once another plays. Older bots ignore it */
	[SongEditType.SetTime]: { sec: number; url?: string }
	[SongEditType.Skip]: { url?: string }
	[SongEditType.SkipSegment]: { url?: string }
	/** `url` is the song seen at `index`, for when the queue has moved */
	[SongEditType.RemoveSong]: { index: number; url?: string }
	/** `dragging` while the slider is still held: the sound follows it closely. Older bots ignore it */
	[SongEditType.SetVolume]: { volume: number; dragging?: boolean }
	/** `before` is the links of the queue as it was seen, so that what others changed since is kept */
	[SongEditType.SetQueue]: { queue: QueueItem[]; before: string[] }
	[SongEditType.Loop]: { loop: boolean }
	[SongEditType.AutoSuggest]: { autoSuggest: boolean }
	[SongEditType.RemoveRadioSong]: { url: string }
	[SongEditType.AutoSkip]: { autoSkip: boolean }
	[SongEditType.SetMainVolume]: { volume: number }
	/** 0 to 10 on a 0.01 step; queue 1 when `track` is left out */
	[SongEditType.SetSpeed]: { speed: number; track?: string }
	[SongEditType.AddMixTrack]: TrackSettings
	[SongEditType.RemoveMixTrack]: { track: string }
	[SongEditType.SetMixTrack]: TrackSettings & { track: string; dragging?: boolean }
	[SongEditType.SkipMixTrack]: { track: string; url?: string }
	[SongEditType.RemoveMixSong]: { track: string; index: number; url?: string }
}

/** Volume is linear, like the player's; what is left out stays as it is. */
export interface TrackSettings {
	volume?: number
	gapMs?: number
	loop?: boolean
	/** Hold or release just this queue; only for a queue already there */
	paused?: boolean
}

type DetailAction = keyof EditDetailMap
/** Actions that carry no detail payload. The slow mix actions have their own helpers below. */
export type PlainSongAction = Exclude<
	SongEditType,
	DetailAction | SongEditType.AddMixSong | SongEditType.MoveMixSong
>

export async function editSong<A extends DetailAction>(
	playerId: string,
	action: A,
	detail: EditDetailMap[A],
): Promise<boolean>
export async function editSong(
	playerId: string,
	action: PlainSongAction,
): Promise<boolean>
export async function editSong(
	playerId: string,
	action: SongEditType,
	detail?: EditDetailMap[DetailAction],
): Promise<boolean> {
	const res = await apiFetch("/api/song/edit", {
		method: "POST",
		body: { action, ...playerTarget(playerId), ...(detail ? { detail } : {}) },
	})
	await noteRefusal(res)
	return res.ok
}

/**
 * Add a video, which the bot may schedule instead of queueing: an upcoming
 * premiere cannot be played yet, so it is set to cut in when it starts (202).
 */
export async function addSong(
	playerId: string,
	url: string,
): Promise<"queued" | "scheduled" | "failed"> {
	const res = await apiFetch("/api/song/edit", {
		method: "POST",
		body: { action: SongEditType.AddSong, ...playerTarget(playerId), detail: { url } },
	})
	await noteRefusal(res)
	if (res.status === 202) return "scheduled"
	return res.ok ? "queued" : "failed"
}

export type MixError =
	| "not_connected"
	| "full"
	| "not_found"
	| "rejected"
	| "failed"

const MIX_ERRORS: Record<number, MixError> = {
	// The request itself was refused, such as a bot older than this dashboard
	400: "rejected",
	409: "not_connected",
	422: "full",
	404: "not_found",
}

/**
 * Queue a video on a mix track, or on a new track when `track` is left out.
 * Slow: the bot looks the video up before it answers.
 */
export async function addMixSong(
	playerId: string,
	url: string,
	track?: string,
): Promise<{ ok: true } | { error: MixError }> {
	const res = await apiFetch("/api/song/edit", {
		method: "POST",
		body: {
			action: SongEditType.AddMixSong,
			...playerTarget(playerId),
			detail: { url, ...(track ? { track } : {}) },
		},
	})
	if (res.ok) return { ok: true }
	return { error: MIX_ERRORS[res.status] ?? "failed" }
}

/**
 * Where a song sits: a queue by its number, "1" for the guild's first. As a
 * destination, `"new"` is a queue made for it, and a missing `index` is the
 * end.
 */
export interface MixPlace {
	track: string
	index?: number
	/**
	 * As a destination on a mix track: the silence before it, after whatever
	 * comes before it — where on the timeline it was dropped.
	 */
	gapMs?: number
}

/**
 * Move a queued song along its lane or onto another, the guild's queue
 * included. `url` is what was at `from` when the drag started, so a reorder
 * landing at the same moment cannot move the wrong song. Slow when it moves
 * a song off the queue, which the bot looks up first.
 */
export async function moveMixSong(
	playerId: string,
	from: { track: string; index: number },
	to: MixPlace,
	url: string,
): Promise<{ ok: true } | { error: MixError }> {
	const res = await apiFetch("/api/song/edit", {
		method: "POST",
		body: { action: SongEditType.MoveMixSong, ...playerTarget(playerId), detail: { from, to, url } },
	})
	if (res.ok) return { ok: true }
	return { error: MIX_ERRORS[res.status] ?? "failed" }
}

export async function getSong(playerId: string): Promise<SongReply | null> {
	const res = await apiFetch(`/api/song/get/${playerId}`)
	if (!res.ok) {
		// For an Undo that looks first, and has no action of its own to be refused
		await noteRefusal(res)
		return null
	}
	return receiveSong(await res.json())
}

/** How strong the bass, middle and high sounds of the playing song are, over one part of it */
export interface Levels {
	/** The song they are of */
	link: string | null
	partMs: number
	stepMs: number
	/** Base64 (lib/groove.ts); null when the bot cannot tell */
	levels: string | null
}

export async function getLevels(playerId: string, part: number): Promise<Levels> {
	const res = await apiFetch(`/api/song/levels/${playerId}?part=${part}`)
	if (!res.ok) throw new Error(`Levels answered ${res.status}`)
	return res.json()
}

const received = new WeakMap<SongReply, SongReply>()

/**
 * Times in a reply are as of when the bot made it; this notes when that was,
 * for them to be counted on from.
 */
export function receiveSong(reply: SongReply | null): SongReply | null {
	if (!reply) return null
	// Every part of the page that shows the player hands in the same live
	// message; one answer for all of them redraws the page once
	const noted = received.get(reply) ?? { ...reply, receivedAt: Date.now() }
	received.set(reply, noted)
	return noted
}

/** Whether the song is fetched as far as this, so that it can be moved to */
export const isFetched = ({ fetchedMs }: SongReply, seconds: number) => fetchedMs == null || seconds * 1000 < fetchedMs

export function songKey(playerId: string) {
	return `/api/song/get/${playerId}`
}
