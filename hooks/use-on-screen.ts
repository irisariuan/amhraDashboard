import { useEffect, useLayoutEffect } from "react"

import { keyboardHeight } from "@/lib/keyboard"
import { visibleScreen, watchScreen, windowOrigin } from "@/lib/visible-screen"

/** Gap (px) a popup keeps to the edges of the screen; for Radix `collisionPadding` too */
export const SCREEN_GAP = 12
// Gap between a popup and what it belongs to
const NEAR = 8

/**
 * Keeps an open popup inside the screen. It sits under its anchor, or above
 * where there is more room, and moves sideways off the edges. With too little
 * room either way it covers the page around it, the anchor too; with `clear`
 * it gets shorter and scrolls instead, for an anchor you are typing in.
 *
 * Give the popup `popover="manual"` and the classes `fixed inset-auto m-0`:
 * the browser then draws it above everything, so nothing around it cuts it off.
 */
export function useOnScreen({
	open,
	anchor,
	popup,
	clear,
	wide,
	end,
	middle,
	over,
	tallest = Infinity,
}: {
	open: boolean
	anchor: React.RefObject<HTMLElement | null>
	popup: React.RefObject<HTMLElement | null>
	clear?: boolean
	/** As wide as the anchor, or at least that wide */
	wide?: "same" | "least"
	/** Line up with the right edge of the anchor instead of the left */
	end?: boolean
	/** Centred on the anchor */
	middle?: boolean
	/** Above the anchor, unless there is no room */
	over?: boolean
	/** Height (px) after which it scrolls even where there is more room */
	tallest?: number
}) {
	useEffect(() => watchScreen(() => {}), [])
	useLayoutEffect(() => {
		const by = anchor.current
		const el = popup.current
		if (!open || !by || !el) return
		if (el.showPopover && !el.matches(":popover-open")) el.showPopover()

		// The side is picked once, so it does not jump over while you scroll, and
		// again when a keyboard comes or goes, or the browser moves what it leaves
		// free over to the field that is typed in
		let above: boolean | undefined
		let free = ""
		let typing = keyboardHeight() > 0
		const place = () => {
			if (typing !== keyboardHeight() > 0) {
				typing = !typing
				above = undefined
			}
			// Never over the field that is typed in
			const beside = clear || (typing && by.contains(document.activeElement))
			const view = visibleScreen()
			const top = view.top + SCREEN_GAP
			const bottom = view.bottom - SCREEN_GAP
			const left = view.left + SCREEN_GAP
			const right = view.right - SCREEN_GAP
			const at = by.getBoundingClientRect()
			const now = `${Math.round(view.top)} ${Math.round(view.bottom)}`
			if (typing && now !== free) above = undefined
			free = now

			el.style.setProperty("max-width", `${right - left}px`)
			if (wide) el.style.setProperty(wide === "same" ? "width" : "min-width", `${Math.min(at.width, right - left)}px`)
			const whole = Math.min(bottom - top, tallest)
			if (above === undefined) el.style.setProperty("max-height", `${whole}px`)
			const upper = at.top - NEAR - top
			const under = bottom - at.bottom - NEAR
			above ??= over ? upper >= el.offsetHeight : under < el.offsetHeight && upper > under
			const room = beside ? Math.min(Math.max(above ? upper : under, 96), whole) : whole
			el.style.setProperty("max-height", `${room}px`)

			const height = el.offsetHeight
			const from = windowOrigin()
			const y = above ? at.top - NEAR - height : at.bottom + NEAR
			el.style.setProperty("top", `${Math.max(Math.min(y, bottom - height), top) - from.top}px`)
			const x = middle ? at.left + (at.width - el.offsetWidth) / 2 : end ? at.right - el.offsetWidth : at.left
			el.style.setProperty("left", `${Math.max(Math.min(x, right - el.offsetWidth), left) - from.left}px`)
			el.style.setProperty("transform-origin", `${above ? "bottom" : "top"} ${middle ? "center" : end ? "right" : "left"}`)
			// Not in sight yet: the browser is about to scroll to it
			if (typing && (at.bottom > view.bottom || at.top < view.top)) above = undefined
		}
		place()
		const sizes = new ResizeObserver(place)
		sizes.observe(el)
		sizes.observe(by)
		const unwatch = watchScreen(place)
		const view = window.visualViewport
		window.addEventListener("scroll", place, { capture: true, passive: true })
		window.addEventListener("resize", place)
		view?.addEventListener("resize", place)
		view?.addEventListener("scroll", place)
		return () => {
			sizes.disconnect()
			unwatch()
			window.removeEventListener("scroll", place, { capture: true })
			window.removeEventListener("resize", place)
			view?.removeEventListener("resize", place)
			view?.removeEventListener("scroll", place)
		}
	}, [open, anchor, popup, clear, wide, end, middle, over, tallest])
}
