import { useSyncExternalStore } from "react"

/**
 * The <video>s that moving covers play in, used again for each song. In Low
 * Power Mode an iPhone plays only a video that was started or loaded during a
 * tap, and goes by the element: one of its own for each song would stay still.
 */

/** One song's comes over the last one's, and one more for when songs are skipped faster than that */
const AT_ONCE = 3
const free: HTMLVideoElement[] = []
const all = new Set<HTMLVideoElement>()

function make() {
	const video = document.createElement("video")
	// No sound, said before it loads, and not to be put in picture-in-picture or
	// sent to a TV: it must never get in the way of one the person is watching.
	// iPhones go by the attributes
	video.defaultMuted = true
	video.muted = true
	video.loop = true
	video.playsInline = true
	video.disablePictureInPicture = true
	video.disableRemotePlayback = true
	video.preload = "auto"
	video.tabIndex = -1
	all.add(video)
	return video
}

/** An empty one. Give it back once it is no longer shown */
export const takeVideo = () => free.pop() ?? make()

export function giveBack(video: HTMLVideoElement) {
	// Lets go of the decoder at once
	video.pause()
	video.removeAttribute("src")
	video.load()
	video.removeAttribute("style")
	if (free.length < AT_ONCE) free.push(video)
	else all.delete(video)
}

/** Within a tap: from now on they may play by themselves, whatever song comes */
export function unlockVideos() {
	while (all.size < AT_ONCE) free.push(make())
	for (const video of all) {
		// Harmless to one that plays already
		if (!video.src) video.load()
		else if (!document.hidden) video.play().catch(() => {})
	}
}

/** Whether it may play, told without downloading anything */
export async function mayPlay(video: HTMLVideoElement) {
	// Empty, it only waits; what is not allowed is refused at once
	const refused = await Promise.race([
		video.play().then(
			() => false,
			(error: DOMException) => error.name === "NotAllowedError",
		),
		new Promise<false>(done => setTimeout(() => done(false), 60)),
	])
	return !refused
}

/**
 * Whether the browser refuses to play videos by themselves. Then none is
 * downloaded until something that may have changed it: the next song, the page
 * is come back to, or the moving cover is chosen.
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
