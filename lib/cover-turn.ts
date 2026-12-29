import { useSyncExternalStore } from "react"
import type { SongInfo } from "@/lib/api/types"

/**
 * An album's other editions often have covers of their own. A click on the cover
 * goes to the next one, and after the last back to the first. Kept for each
 * album while the page is open.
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

const keyOf = (info: SongInfo, kind: Kind) => `${kind} ${info.coverId ?? info.url}`

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => void listeners.delete(listener)
}

/** The one of `covers` that is turned to */
export function useTurned<T>(info: SongInfo | null | undefined, kind: Kind, covers: T[]): T | undefined {
	useSyncExternalStore(subscribe, () => changes, () => 0)
	return covers[(info ? (turns.get(keyOf(info, kind)) ?? 0) : 0) % covers.length]
}

export function turnCover(info: SongInfo, kind: Kind) {
	const key = keyOf(info, kind)
	turns.set(key, (turns.get(key) ?? 0) + 1)
	changes++
	for (const listener of listeners) listener()
}
