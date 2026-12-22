import { apiFetch } from "./client"
import type { Guild, PlayerChoice, PlayerList } from "./types"

/**
 * The players the current account may open, the one in their voice channel
 * first: the main bot's and the helpers'. Throws when the bot can't say, so
 * the ones shown stay.
 */
export async function getPlayers(): Promise<PlayerList> {
	const res = await apiFetch("/api/players")
	if (res.ok) return res.json()
	if (res.status !== 404) throw new Error(`Players request failed (${res.status})`)
	// A bot from before helpers had a page lists servers, and knows of no channels
	const old = await apiFetch("/api/playingGuildIds")
	if (!old.ok) throw new Error(`Players request failed (${old.status})`)
	const { content }: { content: Guild[] } = await old.json()
	return {
		content: (content ?? []).map(({ id, name }): PlayerChoice => ({
			id,
			guildName: name,
			channelName: null,
			mine: false,
		})),
	}
}

/**
 * Names a player to the bot in a request's body. Its id is its server's, and
 * `.<helper>` after it for a helper bot's.
 */
export function playerTarget(playerId: string): { guildId: string; helperId?: string } {
	const [guildId, helperId] = playerId.split(".")
	return helperId ? { guildId, helperId } : { guildId }
}
