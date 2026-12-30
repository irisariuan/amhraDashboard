import { useSyncExternalStore } from "react"
import type { SongInfo } from "@/lib/api/types"
import { resetSquare } from "@/lib/cover-turn"
import { setRefused, unlockVideos } from "@/lib/cover-videos"

/** What the player shows of a song: the video's own picture, the album's cover, or its moving cover over the whole page */
export const COVERS = ["original", "album", "full"] as const
export type Cover = (typeof COVERS)[number]

/** What this browser likes to see, kept in localStorage */
const KEY = "amhra-cover"
/** Also remembered here, for browsers that block localStorage */
let picked: Cover | null = null
const listeners = new Set<() => void>()

function choice(): Cover {
	if (picked) return picked
	try {
		const kept = localStorage.getItem(KEY)
		return COVERS.find(cover => cover === kept) ?? "full"
	} catch {
		return "full"
	}
}

export function chooseCover(cover: Cover) {
	picked = cover
	resetSquare()
	if (cover === "full") {
		unlockVideos()
		setRefused(false)
	}
	try {
		localStorage.setItem(KEY, cover)
	} catch {
		// Blocked or full: remembered until the page is reloaded
	}
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	// Chosen in another tab
	const elsewhere = (event: StorageEvent) => {
		if (event.key !== KEY && event.key !== null) return
		picked = null
		listener()
	}
	listeners.add(listener)
	window.addEventListener("storage", elsewhere)
	return () => {
		listeners.delete(listener)
		window.removeEventListener("storage", elsewhere)
	}
}

export function useCoverChoice() {
	return useSyncExternalStore(subscribe, choice, () => "full" as const)
}

/** Browsers' own switch for people who pay for their data; not in Safari or Firefox */
const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true

/** The covers there are for a song. `still`: motion is reduced */
export function coversOf(info: SongInfo | null | undefined, still: boolean | null): Cover[] {
	const moving = info?.movingCover
	return COVERS.filter(cover => cover === "original" || (cover === "album" ? !!info?.coverId : !!(moving?.square ?? moving?.tall) && !still && !savesData()))
}

/** The chosen cover, or the next best where the song has none such */
export const coverShown = (choice: Cover, covers: Cover[]) => covers.findLast(cover => COVERS.indexOf(cover) <= COVERS.indexOf(choice)) ?? "original"
