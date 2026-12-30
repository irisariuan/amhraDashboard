import { useSyncExternalStore } from "react"
import type { SongInfo } from "@/lib/api/types"

/**
 * An album's other editions often have covers of their own. A click on the cover
 * goes to the next one, and after the last back to the first. Kept for each
 * album while the page is open. The small cover also goes to the video's own picture.
 */
type Kind = "album" | "full"
const turns = new Map<string, number>()
const listeners = new Set<() => void>()
let changes = 0

/** All moving covers of a song's album, the usual one first */
export const movingCoversOf = (info: SongInfo | null | undefined) => (info?.movingCover ? [info.movingCover, ...(info.otherMovingCovers ?? [])] : [])

/** Where all normal covers of a song's album are, the usual one first. Through the dashboard's server, so no one else sees the viewer */
export const albumCoversOf = (info: SongInfo | null | undefined) =>
	info?.coverId ? [`/api/cover/${info.coverId}`, ...(info.otherCovers ?? []).map(path => `/api/cover/edition?src=${encodeURIComponent(path)}`)] : []

/**
 * With as many moving covers as normal ones they are of the same editions, in the same order: what one is
 * turned to, the other is too, so that a cover grows into its own moving one. Else each has its turns.
 */
const keyOf = (info: SongInfo, kind: Kind) => `${movingCoversOf(info).length === albumCoversOf(info).length ? "both" : kind} ${info.coverId ?? info.url}`

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => void listeners.delete(listener)
}

/** The one of `covers` that is turned to */
export function useTurned<T>(info: SongInfo | null | undefined, kind: Kind, covers: T[]): T | undefined {
	useSyncExternalStore(subscribe, () => changes, () => 0)
	return covers[(info ? (turns.get(keyOf(info, kind)) ?? 0) : 0) % covers.length]
}

function changed() {
	changes++
	for (const listener of listeners) listener()
}

export function turnCover(info: SongInfo, kind: Kind) {
	const key = keyOf(info, kind)
	turns.set(key, (turns.get(key) ?? 0) + 1)
	changed()
}

/** What a click on the small, square cover went to: the video's own picture or the album's. For that song alone, so the choice in the settings stays */
let square: { link: string; original: boolean } | null = null

/** Which of the two the square shows. `original` is what is chosen */
export function useSquare(link: string | undefined, info: SongInfo | null | undefined, original: boolean) {
	useSyncExternalStore(subscribe, () => changes, () => 0)
	return !info?.coverId || (square?.link === link ? square?.original : original) ? "original" : "album"
}

/** Goes on from what it shows: the album's covers one by one, then the video's own picture if it `has` one, and round again */
export function turnSquare(link: string, info: SongInfo, from: "original" | "album", has: boolean) {
	const key = keyOf(info, "album")
	const covers = albumCoversOf(info).length
	const next = from === "original" ? 0 : ((turns.get(key) ?? 0) % covers) + 1
	const original = next === covers && has
	// With the picture of the video it is back at the first
	turns.set(key, next % covers)
	square = { link, original }
	changed()
}

/** Back to what is chosen */
export function resetSquare() {
	square = null
	changed()
}
