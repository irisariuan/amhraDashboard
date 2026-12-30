import { useSyncExternalStore } from "react"
import type { SongInfo, TitleFont } from "@/lib/api/types"

/** What an admin tries out in the editor (look-editor.tsx): the player shows it at once, to them alone, until it is saved for everyone or dropped */
interface Draft {
	/** The song's link: it is for that one only */
	link: string
	/** `undefined` is as saved, null the automatic one */
	font?: TitleFont | null
	colour?: string | null
}

interface Editor {
	open: boolean
	draft: Draft | null
}

const CLOSED: Editor = { open: false, draft: null }
let now = CLOSED
const listeners = new Set<() => void>()

function set(next: Editor) {
	now = next
	for (const listener of listeners) listener()
}

export const openEditor = (open: boolean) => set(open ? { open, draft: null } : CLOSED)
export const tryLook = (draft: Draft | null) => set({ ...now, draft })

/** Done with these parts of what was tried out. What was changed since, also of another song, stays */
export function doneWith({ link, font, colour }: Draft) {
	const { draft } = now
	if (draft?.link !== link) return
	const left = { link, font: draft.font === font ? undefined : draft.font, colour: draft.colour === colour ? undefined : draft.colour }
	tryLook(left.font === undefined && left.colour === undefined ? null : left)
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => void listeners.delete(listener)
}

export const useLookEditor = () => useSyncExternalStore(subscribe, () => now, () => CLOSED)

/** How a song looks: what the bot says, and over it what is tried out */
export function lookFor(info: SongInfo | null | undefined, draft: Draft | null) {
	return {
		// Older bots have it with the logo
		font: draft?.font !== undefined ? draft.font && { ...draft.font, byHand: true } : (info?.titleFont ?? (info?.artistLogo?.font ? { ...info.artistLogo.font, byHand: false } : null)),
		colour: draft?.colour !== undefined ? draft.colour : (info?.colour ?? null),
	}
}
