// How long (ms) the light stays after a finger lifts, so that a quick tap shows it too
const LINGER = 350

export interface PointerPlace {
	x: number
	y: number
	finger: boolean
}

/**
 * Tells where the mouse is, or a finger that is down, and `null` when neither
 * is there. A finger is still followed while it scrolls the page, which
 * pointer events are not: they are cancelled as soon as the browser scrolls.
 */
export function watchPointer(tell: (place: PointerPlace | null) => void) {
	let timer = 0
	const at = (x: number, y: number, finger: boolean) => {
		clearTimeout(timer)
		tell({ x, y, finger })
	}
	const point = (event: PointerEvent) => event.pointerType !== "touch" && at(event.clientX, event.clientY, false)
	const touch = (event: TouchEvent) => at(event.touches[0].clientX, event.touches[0].clientY, true)
	const began = (event: TouchEvent) => {
		touch(event)
		// Taken off the page under the finger, only the part itself hears the end
		const { target } = event
		const done = new AbortController()
		const end = () => {
			done.abort()
			if (!(target as Node).isConnected) gone()
		}
		for (const type of ["touchend", "touchcancel"] as const) target?.addEventListener(type, end, { passive: true, signal: done.signal })
	}
	const gone = () => {
		clearTimeout(timer)
		timer = window.setTimeout(() => tell(null), LINGER)
	}
	const lift = (event: TouchEvent) => event.touches.length === 0 && gone()
	// Also for a finger whose part went away under it: its touch events go with the part
	const up = (event: PointerEvent) => event.pointerType !== "mouse" && event.isPrimary && gone()
	const penGone = (event: PointerEvent) => event.pointerType === "pen" && gone()
	const left = (event: PointerEvent) => event.pointerType === "mouse" && tell(null)
	const root = document.documentElement
	const stop = new AbortController()
	const passive = { passive: true, capture: true, signal: stop.signal }
	window.addEventListener("pointermove", point, passive)
	window.addEventListener("pointerdown", point, passive)
	window.addEventListener("pointerup", up, passive)
	window.addEventListener("pointercancel", penGone, passive)
	window.addEventListener("touchstart", began, passive)
	window.addEventListener("touchmove", touch, passive)
	window.addEventListener("touchend", lift, passive)
	window.addEventListener("touchcancel", lift, passive)
	root.addEventListener("pointerleave", left, { signal: stop.signal })
	return () => {
		clearTimeout(timer)
		stop.abort()
	}
}
