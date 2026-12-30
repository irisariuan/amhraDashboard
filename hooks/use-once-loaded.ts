import { useEffect, useState } from "react"

/** Longer than this (ms) no picture is waited for, and less long where there is none: one may still be on its way */
const WAIT = 4000
const WAIT_NONE = 1200

/**
 * What to show, but only once its picture is there: until then what was shown
 * before, so that the one can go over into the other.
 */
export function useOnceLoaded<T extends { src?: string | null }>(wanted: T): T {
	const [shown, setShown] = useState(wanted)
	const { src } = wanted
	const changed = shown.src !== src
	useEffect(() => {
		if (!changed) return
		let over = false
		const show = () => {
			if (!over) setShown(wanted)
			over = true
		}
		if (src) {
			const image = new Image()
			image.src = src
			// One that fails has something else in its place
			image.decode().then(show, show)
		}
		const timer = setTimeout(show, src ? WAIT : WAIT_NONE)
		return () => {
			over = true
			clearTimeout(timer)
		}
		// Of `wanted` only the picture counts: the rest is new each time
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [src, changed])
	return changed ? shown : wanted
}
