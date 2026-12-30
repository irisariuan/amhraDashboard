import { useSyncExternalStore } from "react"

/** A small picture of the moving cover that is shown, for the glow over it to take its colours from: another edition's may look nothing like the album's normal cover */
export interface CoverFrame {
	src: string
	image: HTMLCanvasElement
}

const SIZE = 64
let frame: CoverFrame | null = null
const listeners = new Set<() => void>()

/** Taken once more after this long: what a video begins with may be all black */
const AGAIN_MS = 700
let asked = 0
let playing: HTMLVideoElement | null = null

/** What the moving cover shows at this moment, small; null while there is none */
export const readCoverNow = () => (playing && !playing.paused && playing.readyState >= 2 ? read(playing) : null)

/** Takes it from a video that plays, or takes it away */
export function setCoverFrame(src: string | null, video?: HTMLVideoElement) {
	const own = ++asked
	playing = video ?? null
	if (!src || !video) return show(null)
	// Each of its own turn, as another cover may be asked for before
	const take = () => own === asked && show({ src, image: read(video) })
	// The <video>s are used again for each song, and as one starts to play, Safari
	// may still give the last song's picture. From a frame that is shown, it does not
	if (!video.requestVideoFrameCallback) take()
	else video.requestVideoFrameCallback(take)
	setTimeout(() => own === asked && !video.paused && take(), AGAIN_MS)
}

function show(now: CoverFrame | null) {
	frame = now
	for (const listener of listeners) listener()
}

function read(video: HTMLVideoElement) {
	const image = document.createElement("canvas")
	image.width = image.height = SIZE
	const side = Math.min(video.videoWidth, video.videoHeight)
	image.getContext("2d")?.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, SIZE, SIZE)
	return image
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => void listeners.delete(listener)
}

export const useCoverFrame = () => useSyncExternalStore(subscribe, () => frame, () => null)
