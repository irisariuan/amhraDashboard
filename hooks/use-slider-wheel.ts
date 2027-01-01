import { useEffect, useEffectEvent, type RefObject } from "react"
import { DragPace } from "@/lib/drag-pace"

// Events further apart than this (ms) belong to another scroll
const PAUSE = 160
// So long (ms) after the last one, the value counts as let go of
const DONE = 260
// How far (px) up and down goes from one end to the other. Sideways, it follows the fingers
const WHOLE = 1250
// With few steps, no more than this (px) is needed for one: sideways, and up and down
const STEP = [24, 100]
// Up and down scrolls of a trackpad often begin with a little (px) sideways
const SLIP = 4

/**
 * Scrolling over a slider changes it: sideways at any time, up and down only
 * once it was clicked or got the focus, and until the mouse leaves it, so that
 * the page still scrolls past. A sideways scroll that turns out to go up or
 * down goes back to the value from before, and on to the page. So does Escape.
 */
export function useSliderWheel({
	root,
	length,
	step,
	share,
	disabled,
	focused,
	onTurn,
	onEnd,
	onCancel,
}: {
	root: RefObject<HTMLElement | null>
	/** How long the slider is, in px */
	length: () => number
	/** The smallest change, as a share of the whole. Without it, any */
	step?: number
	/** Where it is now, 0 to 1 */
	share: number
	disabled?: boolean
	/** Sideways too only then, for one in a box that scrolls sideways itself */
	focused?: boolean
	/** The share it is scrolled to, between the steps too; `side`: sideways, along with the fingers; `snaps`: not slowly, so it lands on the steps that show */
	onTurn: (share: number, side: boolean, snaps: boolean) => void
	onEnd?: () => void
	/** It counts for nothing: back to the share from before */
	onCancel: (before: number) => void
}) {
	const begin = useEffectEvent((event: WheelEvent, engaged: boolean) => {
		const mine = engaged && root.current!.contains(document.activeElement)
		if (Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.5) return mine || !focused ? "side" : "page"
		return mine ? "up" : "page"
	})
	const now = useEffectEvent(() => share)
	const turn = useEffectEvent((from: number, event: WheelEvent, side: boolean, snaps: boolean) => {
		const px = (side ? event.deltaX : event.deltaY) * (event.deltaMode === 1 ? 16 : 1)
		const whole = Math.min(side ? length() || 1 : WHOLE, step ? STEP[side ? 0 : 1] / step : Infinity)
		const to = Math.min(Math.max(from - px / whole, 0), 1)
		onTurn(to, side, snaps)
		return to
	})
	const end = useEffectEvent(() => onEnd?.())
	const cancel = useEffectEvent((before: number) => onCancel(before))
	const off = useEffectEvent(() => !!disabled)

	useEffect(() => {
		const el = root.current!
		let way = "page"
		let last = -Infinity
		// How far this scroll has gone, both ways
		let x = 0
		let y = 0
		let at: number | null = null
		let before = 0
		let timer = 0
		const pace = new DragPace(true)
		// Clicked or given the focus, and not left by the mouse since
		let engaged = false
		let pressed = false
		const wheel = (event: WheelEvent) => {
			if (event.timeStamp - last > PAUSE) {
				way = begin(event, engaged)
				x = y = 0
			}
			last = event.timeStamp
			if (off()) {
				back()
				way = "page"
			} else if (event.ctrlKey) {
				stop()
				way = "page"
			}
			if (way === "page") return
			x += event.deltaX
			y += event.deltaY
			if (way === "side" && Math.abs(y) > Math.abs(x)) {
				back()
				way = "page"
				return
			}
			event.preventDefault()
			if (pressed || (way === "side" && at === null && Math.abs(x) < SLIP)) return
			const px = event.deltaMode === 1 ? 16 : 1
			if (at === null) {
				before = now()
				pace.press((x - event.deltaX) * px, (y - event.deltaY) * px, event.timeStamp)
			}
			pace.move(x * px, y * px, event.timeStamp)
			at = turn(at ?? before, event, way === "side", pace.snaps)
			clearTimeout(timer)
			timer = window.setTimeout(stop, DONE)
		}
		const stop = () => {
			clearTimeout(timer)
			if (at === null) return
			at = null
			end()
		}
		const back = () => {
			clearTimeout(timer)
			if (at === null) return
			at = null
			cancel(before)
		}
		// Taken hold of or moved by a key meanwhile
		const press = () => {
			engaged = pressed = true
			stop()
		}
		const key = (event: KeyboardEvent) => {
			engaged = true
			if (event.key !== "Escape" || at === null) return stop()
			// Only drops the scroll, without also closing a dialog around it
			event.preventDefault()
			event.stopPropagation()
			way = "page"
			back()
		}
		const focus = () => {
			engaged = true
		}
		const leave = () => {
			engaged = false
		}
		const release = () => {
			pressed = false
		}
		el.addEventListener("wheel", wheel, { passive: false })
		el.addEventListener("pointerdown", press, true)
		el.addEventListener("keydown", key, true)
		el.addEventListener("focusin", focus)
		el.addEventListener("pointerleave", leave)
		window.addEventListener("pointerup", release, true)
		window.addEventListener("pointercancel", release, true)
		return () => {
			clearTimeout(timer)
			el.removeEventListener("wheel", wheel)
			el.removeEventListener("pointerdown", press, true)
			el.removeEventListener("keydown", key, true)
			el.removeEventListener("focusin", focus)
			el.removeEventListener("pointerleave", leave)
			window.removeEventListener("pointerup", release, true)
			window.removeEventListener("pointercancel", release, true)
		}
	}, [root])
}
