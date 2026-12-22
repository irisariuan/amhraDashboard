import { keyboardHeight, keyboardShift, watchKeyboard } from "@/lib/keyboard"

/*
  The part of the window that can really be seen and used. Two things take away
  from it: an iPhone's notch and home bar, and, when the page is shown inside
  another one, whatever of it sticks out of the screen there. Only an
  IntersectionObserver can tell the second, so one watches an unseen element as
  large as the window.
*/

interface Box {
	top: number
	right: number
	bottom: number
	left: number
}

let probe: HTMLElement | null = null
/** How far (px) each side of the window is out of sight in the page around it */
let hidden: Box = { top: 0, right: 0, bottom: 0, left: 0 }
const listeners = new Set<() => void>()

function watch() {
	if (probe) return probe
	probe = document.createElement("div")
	probe.setAttribute("aria-hidden", "true")
	probe.style.cssText =
		"position:fixed;inset:0;visibility:hidden;pointer-events:none;box-sizing:border-box;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)"
	document.body.append(probe)
	new IntersectionObserver(
		(entries) => {
			const { boundingClientRect: all, intersectionRect: seen, isIntersecting } = entries[entries.length - 1]
			if (!isIntersecting || !seen.width || !seen.height) return
			hidden = {
				top: seen.top - all.top,
				right: all.right - seen.right,
				bottom: all.bottom - seen.bottom,
				left: seen.left - all.left,
			}
			listeners.forEach((tell) => tell())
		},
		{ threshold: Array.from({ length: 41 }, (_, i) => i / 40) },
	).observe(probe)
	return probe
}

/** How far (px) the usable part stays off each side of the window */
export function screenInsets(): Box {
	const pad = getComputedStyle(watch())
	return {
		top: Math.max(parseFloat(pad.paddingTop) || 0, hidden.top),
		right: Math.max(parseFloat(pad.paddingRight) || 0, hidden.right),
		bottom: Math.max(parseFloat(pad.paddingBottom) || 0, hidden.bottom),
		left: Math.max(parseFloat(pad.paddingLeft) || 0, hidden.left),
	}
}

/** The window as it is measured, all of it, also when only a part of it shows */
export const wholeWindow = () => watch().getBoundingClientRect()

/**
 * Where the window begins. That is 0 and 0, but for Safari zoomed in with two
 * fingers: it measures from the part that shows, and still places what is
 * `fixed` from the window. So take this off a measured place to put something there.
 */
export function windowOrigin() {
	const { left, top } = wholeWindow()
	return { left, top }
}

/** The part of the window that shows, zoomed in or not, with what lies under a phone's bars and keyboard */
export function shownWindow(): Box {
	const { left, top, right, bottom } = wholeWindow()
	const view = window.visualViewport
	if (!view) return { left, top, right, bottom }
	const [x, y] = [left + view.offsetLeft, top + view.offsetTop]
	return { left: x, top: y, right: x + view.width, bottom: y + view.height }
}

/** The usable part itself, above a phone's keyboard as well, also one that is on its way */
export function visibleScreen(): Box {
	const all = watch().getBoundingClientRect()
	const off = screenInsets()
	const view = window.visualViewport
	// Inside another page, that one may have moved up for the keyboard
	const top = all.top + (view?.offsetTop ?? 0) + keyboardShift()
	const left = all.left + (view?.offsetLeft ?? 0)
	return {
		top: Math.max(all.top + off.top, top),
		right: Math.min(all.right - off.right, left + (view?.width ?? Infinity)),
		bottom: Math.min(all.bottom - off.bottom, top + (view?.height ?? Infinity), top + all.height - keyboardHeight()),
		left: Math.max(all.left + off.left, left),
	}
}

/** Starts watching early, so the answer is there once something opens; `tell` hears of changes */
export function watchScreen(tell: () => void) {
	watch()
	const unwatch = watchKeyboard(tell)
	listeners.add(tell)
	return () => {
		unwatch()
		listeners.delete(tell)
	}
}
