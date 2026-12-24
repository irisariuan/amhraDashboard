import { apiFetch } from "./client"
import type { ServerId } from "./servers"

/**
 * Song bans and AI song review, as amhra's lib/server/songBanRoutes.ts and
 * lib/server/aiReviewRoutes.ts serve them (docs/SONG_BANS.md in amhra).
 */

export interface SongBan {
	id: string
	kind: "video" | "name"
	/** The video id, or the name pattern as typed */
	value: string
	/** A video ban's song title, when it could be looked up */
	title?: string
	/** Epoch ms it ends; null for good */
	until: number | null
	reason?: string
	/** Left out of every-server entries shown on a server's page */
	by?: string
	createdAt: number
	editedBy?: string
	editedAt?: number
}

export interface SongBansView {
	id: ServerId
	canEdit: boolean
	max: number
	bans: SongBan[]
	/** Every-server bans, shown read-only on a server's page */
	global: SongBan[]
}

/** Thrown when the bot predates song bans */
export class FeatureUnsupported extends Error {}

/** Thrown when this person may not see it */
export class Forbidden extends Error {}

async function read<T>(res: Response, what: string): Promise<T> {
	if (res.status === 404) throw new FeatureUnsupported(what)
	if (res.status === 403) throw new Forbidden(what)
	if (!res.ok) throw new Error(`${what} ${res.status}`)
	return res.json()
}

async function result<T>(res: Response): Promise<{ view: T } | { error: string }> {
	if (res.ok) return { view: await res.json() }
	const body: { error?: string } | null = await res.json().catch(() => null)
	return { error: body?.error ?? `${res.status}` }
}

export async function getSongBans(id: ServerId): Promise<SongBansView> {
	return read(await apiFetch(`/api/servers/${id}/bans`), "bans")
}

export interface SongBanInput {
	kind?: "video" | "name"
	value?: string
	until?: number | null
	reason?: string | null
}

export async function addSongBan(id: ServerId, ban: SongBanInput) {
	return result<SongBansView>(await apiFetch(`/api/servers/${id}/bans`, { method: "POST", body: ban }))
}

export async function editSongBan(id: ServerId, banId: string, change: SongBanInput) {
	return result<SongBansView>(
		await apiFetch(`/api/servers/${id}/bans/${encodeURIComponent(banId)}`, { method: "POST", body: change }),
	)
}

export async function removeSongBan(id: ServerId, banId: string) {
	return result<SongBansView>(
		await apiFetch(`/api/servers/${id}/bans/${encodeURIComponent(banId)}`, { method: "DELETE" }),
	)
}

/** An admin's own answer for one song: it always plays, or never */
export interface AiOverride {
	videoId: string
	title?: string
	allow: boolean
	/** Left out of every-server entries shown on a server's page */
	by?: string
	at: number
}

export interface RecentReview {
	videoId: string
	title: string
	allow: boolean
	reason?: string
	at: number
}

export interface AiReviewView {
	id: ServerId
	scope: "global" | "server"
	/** The bot has a model to ask; without one, review lets every song through */
	modelReady: boolean
	/** A server's own allow switch; null when it follows the every-server one */
	allowed: boolean | null
	allowedForAll: boolean
	effectiveAllowed: boolean
	/** Null on the every-server level, which has no switch of its own */
	enabled: boolean | null
	/** Queued songs reviewed ahead of time: null when never set, or on the every-server level. Missing on older bots, as the two below */
	ahead?: number | null
	defaultAhead?: number
	maxAhead?: number
	rules: string[]
	/** Every-server rules, shown read-only on a server's page */
	globalRules: string[]
	/** Songs an admin decided on, over the AI. Missing on bots from before this */
	overrides?: AiOverride[]
	/** Those set for every server, shown read-only on a server's page */
	globalOverrides?: AiOverride[]
	maxOverrides?: number
	/** What the AI decided lately in this server, one per song, newest first */
	recent?: RecentReview[]
	/** Holds the AiReview web admin flag */
	canAllow: boolean
	canEdit: boolean
}

export async function getAiReview(id: ServerId): Promise<AiReviewView> {
	return read(await apiFetch(`/api/servers/${id}/ai-review`), "ai-review")
}

export async function saveAiReview(
	id: ServerId,
	change: { allowed?: boolean | null; enabled?: boolean; ahead?: number; rules?: string[] },
) {
	return result<AiReviewView>(await apiFetch(`/api/servers/${id}/ai-review`, { method: "POST", body: change }))
}

/** Make one song always or never play, by link or video id */
export async function setAiOverride(id: ServerId, video: string, allow: boolean) {
	return result<AiReviewView>(
		await apiFetch(`/api/servers/${id}/ai-review/overrides`, { method: "POST", body: { video, allow } }),
	)
}

/** Let the AI decide on a song again */
export async function removeAiOverride(id: ServerId, videoId: string) {
	return result<AiReviewView>(
		await apiFetch(`/api/servers/${id}/ai-review/overrides/${encodeURIComponent(videoId)}`, { method: "DELETE" }),
	)
}

export interface AiVerdict {
	allow: boolean
	rule?: number
	reason?: string
}

export async function testAiReview(id: ServerId, song: { title: string; channel?: string }) {
	return result<{ verdict: AiVerdict; rules: string[] }>(
		await apiFetch(`/api/servers/${id}/ai-review/test`, { method: "POST", body: song }),
	)
}

export interface PlayLimit {
	id: string
	kind: "video" | "name" | "topic"
	value: string
	title?: string
	max: number
	periodMs: number
	countIn: "channel" | "server" | "global"
	reason?: string
	/** Left out of every-server entries shown on a server's page */
	by?: string
	createdAt: number
	editedBy?: string
	editedAt?: number
}

export interface PlayLimitsView {
	id: ServerId
	canEdit: boolean
	max: number
	/** Topic limits ask the AI, which a web admin must allow for the server */
	topicsAllowed: boolean
	modelReady: boolean
	limits: PlayLimit[]
	global: PlayLimit[]
}

export type PlayLimitInput = Pick<PlayLimit, "kind" | "value" | "max" | "periodMs" | "countIn"> & { reason?: string | null }

export async function getPlayLimits(id: ServerId): Promise<PlayLimitsView> {
	return read(await apiFetch(`/api/servers/${id}/limits`), "limits")
}

export async function savePlayLimit(id: ServerId, limitId: string | null, limit: PlayLimitInput) {
	const path = limitId ? `/api/servers/${id}/limits/${encodeURIComponent(limitId)}` : `/api/servers/${id}/limits`
	return result<PlayLimitsView>(await apiFetch(path, { method: "POST", body: limit }))
}

export async function removePlayLimit(id: ServerId, limitId: string) {
	return result<PlayLimitsView>(
		await apiFetch(`/api/servers/${id}/limits/${encodeURIComponent(limitId)}`, { method: "DELETE" }),
	)
}
