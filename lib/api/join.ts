import { apiFetch } from "./client"

export interface ChannelCategory {
	id: string
	name: string
}

/** A voice channel without a bot that the account may send one to */
export interface JoinableChannel {
	guildId: string
	guildName: string
	channelId: string
	channelName: string
	/** The category it is under in Discord. Older bots do not say */
	category?: ChannelCategory | null
	/** They are in it */
	mine: boolean
	/** People in it, bots left out */
	people: number
}

/** The channels the account may send a bot to, theirs first; none on a bot from before this. */
export async function getJoinable(): Promise<JoinableChannel[]> {
	const res = await apiFetch("/api/joinable")
	if (res.status === 404) return []
	if (!res.ok) throw new Error(`Joinable channels request failed (${res.status})`)
	return (await res.json()).content
}

const ERRORS = ["other-channel", "blocked", "command-off", "no-channel", "no-access", "busy", "no-voice", "failed"] as const
export type JoinError = (typeof ERRORS)[number]

/** Sends a bot to a voice channel; answers once it is in, with its player's id. */
export async function joinChannel(guildId: string, channelId: string): Promise<{ id: string } | { error: JoinError }> {
	try {
		const res = await apiFetch("/api/join", { method: "POST", body: { guildId, channelId } })
		const body = await res.json().catch(() => null)
		if (res.ok && body?.id) return { id: body.id }
		return { error: ERRORS.find(error => error === body?.error) ?? "failed" }
	} catch {
		return { error: "failed" }
	}
}
