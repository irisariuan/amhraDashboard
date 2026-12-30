import { videoPicture } from "@/lib/video-picture"

/**
 * Gives `show` a picture to take colours from. It answers if it could read it:
 * the browser lets nobody read one from another site, and then `show` gets the
 * same from this site. Only YouTube's can be had that way (app/api/cover/video).
 * `none` is told if there is no way to read it. Returns what stops it.
 */
export function showReadable(image: HTMLImageElement, show: (image: HTMLImageElement) => boolean, none?: () => void) {
	if (show(image)) return
	const url = videoPicture(image.src)
	if (!url) return none?.()
	const own = new Image()
	own.onload = () => show(own) || none?.()
	own.onerror = () => none?.()
	own.src = `/api/cover/video?src=${encodeURIComponent(url)}`
	return () => {
		own.onload = own.onerror = null
	}
}
