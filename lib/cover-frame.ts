import { useSyncExternalStore } from "react"

/** A small picture of the moving cover that is shown, for the glow over it to take its colours from: another edition's may look nothing like the album's normal cover */
export interface CoverFrame {
	src: string
	image: HTMLCanvasElement
}

const SIZE = 64
let frame: CoverFrame | null = null
const listeners = new Set<() => void>()

/** Takes it from a video that plays, or takes it away */
export function setCoverFrame(src: string | null, video?: HTMLVideoElement) {
	const image = video && document.createElement("canvas")
	if (image) {
		image.width = image.height = SIZE
		const side = Math.min(video.videoWidth, video.videoHeight)
		image.getContext("2d")?.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, SIZE, SIZE)
	}
	frame = src && image ? { src, image } : null
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => void listeners.delete(listener)
}

export const useCoverFrame = () => useSyncExternalStore(subscribe, () => frame, () => null)
