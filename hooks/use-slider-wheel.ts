import { useEffect, useEffectEvent, type RefObject } from "react"

// Events further apart than this (ms) belong to another scroll
const PAUSE = 160
// So long (ms) after the last one, the value counts as let go of
const DONE = 260
// How far (px) up and down goes from one end to the other. Sideways, it follows the fingers
const WHOLE = 1250
// With few steps, no more than this (px) is needed for one: sideways, and up and down
const STEP = [24, 100]

/**
 * Scrolling over a slider changes it: sideways at any time, up and down only
 * with the focus on it (a click gives it that), so that the page still
 * scrolls past. Which of them a scroll is, its beginning decides.
 */
export function useSliderWheel({
	root,
	length,
	step,
	share,
	disabled,
	onTurn,
	onEnd,
}: {
	root: RefObject<HTMLElement | null>
	/** How long the slider is, in px */
	length: () => number
	/** The smallest change, as a share of the whole. Without it, any */
	step?: number
	/** Where it is now, 0 to 1 */
	share: number
	disabled?: boolean
	/** The share it is scrolled to, between the steps too */
	onTurn: (share: number) => void
	onEnd?: () => void
}) {
	const begin = useEffectEvent((event: WheelEvent) => {
		if (disabled || event.ctrlKey) return "page"
		if (Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.5) return "side"
		return root.current!.contains(document.activeElement) ? "up" : "page"
	})
	const now = useEffectEvent(() => share)
	const turn = useEffectEvent((from: number, event: WheelEvent, side: boolean) => {
		const px = (side ? event.deltaX : event.deltaY) * (event.deltaMode === 1 ? 16 : 1)
		const whole = Math.min(side ? length() || 1 : WHOLE, step ? STEP[side ? 0 : 1] / step : Infinity)
		const to = Math.min(Math.max(from - px / whole, 0), 1)
		onTurn(to)
		return to
	})
	const end = useEffectEvent(() => onEnd?.())

	useEffect(() => {
		const el = root.current!
		let way = "page"
		let last = -Infinity
		let at: number | null = null
		let timer = 0
		const wheel = (event: WheelEvent) => {
			if (event.timeStamp - last > PAUSE) way = begin(event)
			last = event.timeStamp
			if (way === "page") return
			event.preventDefault()
			at = turn(at ?? now(), event, way === "side")
			clearTimeout(timer)
			timer = window.setTimeout(stop, DONE)
		}
		const stop = () => {
			clearTimeout(timer)
			if (at === null) return
			at = null
			end()
		}
		el.addEventListener("wheel", wheel, { passive: false })
		// Taken hold of or moved by a key meanwhile
		el.addEventListener("pointerdown", stop, true)
		el.addEventListener("keydown", stop, true)
		return () => {
			clearTimeout(timer)
			el.removeEventListener("wheel", wheel)
			el.removeEventListener("pointerdown", stop, true)
			el.removeEventListener("keydown", stop, true)
		}
	}, [root])
}
