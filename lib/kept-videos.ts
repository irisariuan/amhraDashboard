import { useSyncExternalStore } from "react"

/**
 * Moving covers this page has downloaded, to be shown again without asking for
 * them again. Browsers do not keep what a <video> loads by itself, as they ask
 * for it in parts.
 */
interface Kept {
	/** Where the whole of it is, in memory */
	address: Promise<string>
	loaded: string | null
	/** How many show it or wait for it */
	users: number
	stop: AbortController
}

/** Of about 7 MB each. More only while that many are shown */
const MOST = 3
/** After this long with nobody waiting for it, a download is stopped */
const UNWANTED_MS = 5000
/** The one used last at the end */
const videos = new Map<string, Kept>()

async function load(src: string, signal: AbortSignal) {
	const res = await fetch(src, { signal })
	if (!res.ok) throw new Error(`The video answered ${res.status}`)
	return URL.createObjectURL(await res.blob())
}

function tidy() {
	for (const [src, kept] of videos) {
		if (videos.size <= MOST) return
		if (kept.users || !kept.loaded) continue
		URL.revokeObjectURL(kept.loaded)
		videos.delete(src)
	}
}

/** Whether it can be shown at once */
export const isKept = (src: string) => !!videos.get(src)?.loaded

/** The video at `src`, downloaded only if it is not kept. `release` it once it is no longer shown */
export function keepVideo(src: string) {
	let kept = videos.get(src)
	if (!kept) {
		const stop = new AbortController()
		const made: Kept = { address: load(src, stop.signal), loaded: null, users: 0, stop }
		made.address.then(
			address => {
				made.loaded = address
				tidy()
			},
			// So that the next one tries again
			() => videos.get(src) === made && videos.delete(src),
		)
		kept = made
	}
	const used = kept
	used.users++
	videos.delete(src)
	videos.set(src, used)
	return {
		address: used.address,
		release() {
			used.users--
			tidy()
			// The next song's is let go of for a moment as it becomes the playing one's
			setTimeout(() => {
				if (used.users || used.loaded || videos.get(src) !== used) return
				videos.delete(src)
				used.stop.abort()
			}, UNWANTED_MS)
		},
	}
}

/**
 * Whether the browser refuses to play videos by themselves, as iPhones do in
 * Low Power Mode. Then none is downloaded, for any song, until something that
 * may have changed it: the page is come back to, or the moving cover is chosen.
 */
let refused = false
const listeners = new Set<() => void>()

export function setRefused(now: boolean) {
	if (refused === now) return
	refused = now
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	const back = () => document.hidden || setRefused(false)
	listeners.add(listener)
	document.addEventListener("visibilitychange", back)
	return () => {
		listeners.delete(listener)
		document.removeEventListener("visibilitychange", back)
	}
}

export const useRefused = () => useSyncExternalStore(subscribe, () => refused, () => false)
