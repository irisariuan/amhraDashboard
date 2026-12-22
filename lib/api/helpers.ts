import { apiFetch } from "./client"

/**
 * The helper bots, as GET /api/admin/helpers serves them (amhra). Admins only.
 * A helper is an extra bot account that plays in another voice channel of a
 * server while the main bot plays in one. Tokens go in, never come out.
 */
export interface HelperSeat {
	guildId: string
	guildName: string | null
	channelId: string
	channelName: string | null
	ready: boolean
	nowPlaying: string | null
	/** That song's link; absent on older bots */
	nowPlayingUrl?: string | null
}

export interface Helper {
	id: string
	label: string | null
	enabled: boolean
	state: "connecting" | "online" | "failed" | "offline"
	error: string | null
	userId: string | null
	username: string | null
	avatarUrl: string | null
	/** Adds it to a server the person picks */
	inviteUrl: string | null
	serverCount: number
	seats: HelperSeat[]
}

export interface HelpersReply {
	/** HELPER_TOKEN_KEY is set in the bot's .env; without it nothing can be added */
	keySet: boolean
	/** USE_RUST_VOICE is on and its binaries are built */
	rustVoice: boolean
	/** The amhra-fleet binary is built */
	fleetBuilt: boolean
	running: boolean
	helpers: Helper[]
}

/** Thrown when the bot predates helpers (404), or this admin may not manage them (403). */
export class HelpersUnsupported extends Error {
	constructor(readonly reason: "old-bot" | "forbidden") {
		super(reason)
	}
}

export async function getHelpers(): Promise<HelpersReply> {
	const res = await apiFetch("/api/admin/helpers")
	if (res.status === 404) throw new HelpersUnsupported("old-bot")
	if (res.status === 403) throw new HelpersUnsupported("forbidden")
	if (!res.ok) throw new Error(`helpers ${res.status}`)
	return res.json()
}

export type AddHelperError =
	| "not-a-bot-token"
	| "already-added"
	| "main-bot"
	| "no-key"
	| "failed"

const ADD_ERRORS: Record<string, AddHelperError> = {
	"not-a-bot-token": "not-a-bot-token",
	"already-added": "already-added",
	"main-bot": "main-bot",
	"no-key": "no-key",
}

export async function addHelper(token: string, label: string): Promise<{ ok: true } | { error: AddHelperError }> {
	const res = await apiFetch("/api/admin/helpers", {
		method: "POST",
		body: { token, ...(label.trim() ? { label: label.trim() } : {}) },
	})
	if (res.ok) return { ok: true }
	const body = await res.json().catch(() => ({}))
	return { error: ADD_ERRORS[(body as { error?: string }).error ?? ""] ?? "failed" }
}

export async function removeHelper(id: string): Promise<boolean> {
	const res = await apiFetch(`/api/admin/helpers/${encodeURIComponent(id)}`, { method: "DELETE" })
	return res.ok
}

export async function setHelperEnabled(id: string, enabled: boolean): Promise<boolean> {
	const res = await apiFetch(`/api/admin/helpers/${encodeURIComponent(id)}`, {
		method: "POST",
		body: { enabled },
	})
	return res.ok
}
