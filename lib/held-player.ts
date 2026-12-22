import type { PlayerList } from "@/lib/api/types"

/** Which player the page shows, and why */
export interface HeldPlayer {
	id: string | null
	/** They picked it; otherwise the page follows their voice channel */
	picked: boolean
	/** Its bot has left. It stays closed even if it comes back, perhaps to another channel */
	gone: boolean
}

export const NO_HELD_PLAYER: HeldPlayer = { id: null, picked: false, gone: false }

/**
 * The player to show once the list has changed: theirs while they have not
 * picked one, and otherwise the one already shown. Never another of its own
 * accord, as their next click would land on a bot they did not choose. Gives
 * back `held` itself when nothing changes.
 */
export function holdPlayer(held: HeldPlayer, { content, voice }: PlayerList): HeldPlayer {
	if (!held.picked) {
		const mine = content.find(player => player.mine)
		if (mine) return mine.id === held.id && !held.gone ? held : { id: mine.id, picked: false, gone: false }
		// In a channel without a bot: what they add elsewhere would play to others
		if (voice) return held.id === null && !held.gone ? held : NO_HELD_PLAYER
	}
	if (held.gone) {
		// With none left to pick from, their own channel's opens again when it has one
		return held.picked && !content.length ? { ...held, picked: false } : held
	}
	if (held.id !== null) return content.some(player => player.id === held.id) ? held : { ...held, gone: true }
	return content.length ? { id: content[0].id, picked: false, gone: false } : held
}
