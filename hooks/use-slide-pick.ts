import { useEffect, useRef } from "react"

// Held still this long (ms), a finger slides over the options instead of
// scrolling; moved further than this (px), it is no longer still
const HOLD = 220
const STILL = 6
// This near the top or bottom of a long menu (px), sliding scrolls it, at most
// this fast (px a frame)
const EDGE = 30
const SCROLL = 9

/**
 * Sliding over the options of an open menu with a finger or held mouse:
 * letting go picks the one below. Options carry their value in `data-value`,
 * and the first element in the menu is the one that scrolls.
 */
export function useSlidePick({
	list,
	setActive,
	pick,
}: {
	list: React.RefObject<HTMLElement | null>
	setActive: (value: string | null) => void
	pick: (value: string) => void
}) {
	// Now sliding, so nothing may scroll
	const slidingRef = useRef(false)
	const slidRef = useRef(-Infinity)
	const endSlide = useRef<() => void>(undefined)
	useEffect(() => () => endSlide.current?.(), [])

	/** Follows a press until it is let go. `opens` is for one on the menu's button, which opens the menu when held */
	function slide(event: React.PointerEvent, opens?: () => void) {
		endSlide.current?.()
		const { pointerId, pointerType, clientX, clientY } = event
		let at = { x: clientX, y: clientY }
		let moved = false
		let frame = 0
		const scroller = () => list.current?.firstElementChild as HTMLElement | null | undefined
		const box = scroller()
		// In a menu that fits there is nothing to scroll, so no need to hold first
		let on = !opens && (pointerType === "mouse" || !box || box.scrollHeight <= box.clientHeight + 1)
		slidingRef.current = on
		const timer = on
			? undefined
			: setTimeout(() => {
					on = true
					slidingRef.current = true
					opens?.()
					// In the menu, the option held lights up to say that it can be moved now
					if (!opens) follow()
				}, HOLD)

		const option = () => {
			const el = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>('[data-value]:not([aria-disabled="true"])')
			return el && list.current?.contains(el) ? el.dataset.value! : null
		}
		const follow = () => setActive(option())
		const along = () => {
			const el = scroller()
			if (el) {
				const { top, bottom } = el.getBoundingClientRect()
				const into = at.y < top + EDGE ? at.y - top - EDGE : at.y > bottom - EDGE ? at.y - bottom + EDGE : 0
				const was = el.scrollTop
				el.scrollBy(0, Math.min(Math.max(into / EDGE, -1), 1) * SCROLL)
				if (el.scrollTop !== was) follow()
			}
			frame = requestAnimationFrame(along)
		}
		const move = (next: PointerEvent) => {
			if (next.pointerId !== pointerId) return
			at = { x: next.clientX, y: next.clientY }
			const far = Math.hypot(at.x - clientX, at.y - clientY) > STILL
			// Moved before it was held long enough: it scrolls
			if (!on) return far ? end() : undefined
			if (!moved && !far) return
			if (!moved) {
				moved = true
				frame = requestAnimationFrame(along)
			}
			follow()
		}
		const up = (next: PointerEvent) => {
			if (next.pointerId !== pointerId) return
			const to = option()
			// Without a move it is a click, which the option hears of by itself
			const picks = on && moved && next.type === "pointerup"
			end()
			if (!picks) return
			slidRef.current = performance.now()
			if (to !== null) pick(to)
		}
		function end() {
			clearTimeout(timer)
			cancelAnimationFrame(frame)
			slidingRef.current = false
			window.removeEventListener("pointermove", move)
			window.removeEventListener("pointerup", up)
			window.removeEventListener("pointercancel", up)
			endSlide.current = undefined
		}
		endSlide.current = end
		window.addEventListener("pointermove", move)
		window.addEventListener("pointerup", up)
		window.addEventListener("pointercancel", up)
	}

	return {
		slide,
		slidingRef,
		/** Whether a slide has just picked: the click after it does nothing */
		justSlid: () => performance.now() - slidRef.current < 400,
	}
}

/** While a finger slides over the options, the page and the menu stay where they are */
export function useNoScroll(ref: React.RefObject<HTMLElement | null>, slidingRef: React.RefObject<boolean>) {
	useEffect(() => {
		const el = ref.current
		// React's own listener cannot hold the page still
		const still = (event: TouchEvent) => {
			if (slidingRef.current && event.cancelable) event.preventDefault()
		}
		el?.addEventListener("touchmove", still, { passive: false })
		return () => el?.removeEventListener("touchmove", still)
	}, [ref, slidingRef])
}
