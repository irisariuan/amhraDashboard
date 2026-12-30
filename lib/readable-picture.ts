import { getImageProps } from "next/image"

/**
 * Gives `show` a picture to take colours from. It answers if it could read it:
 * the browser lets nobody read one from another site, and then `show` gets a tiny
 * one from this site too. That may fetch YouTube's pictures only (next.config.mjs),
 * without a query, so others stay as they are. Returns what stops it.
 */
export function showReadable(image: HTMLImageElement, show: (image: HTMLImageElement) => boolean) {
	if (show(image)) return
	const { origin, pathname } = new URL(image.src)
	if (origin !== "https://i.ytimg.com") return
	const own = new Image()
	own.onload = () => show(own)
	own.src = getImageProps({ src: origin + pathname, alt: "", width: 64, height: 64 }).props.src
	return () => {
		own.onload = null
	}
}
