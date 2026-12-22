import { wholeWindow } from "@/lib/visible-screen"

/** Whether it stays where it is while the page scrolls or is zoomed, as a dialog does */
function stays(el: Element | null) {
	for (let up = el; up && up !== document.body; up = up.parentElement) if (getComputedStyle(up).position === "fixed") return true
	return false
}

/**
 * Lays an empty layer over the window, for marks on the text in `under`. It is
 * fastened to the page like that text, so both move as one while two fingers
 * zoom, before any script hears of it. Gives the layer's place as it is
 * measured: marks go in at their measured place less this one.
 */
export function lieOver(layer: HTMLElement, under: Element | null) {
	const { style } = layer
	const fixed = stays(under)
	style.position = fixed ? "fixed" : "absolute"
	if (fixed) style.left = style.top = style.width = style.height = ""
	else {
		const page = document.documentElement.getBoundingClientRect()
		const { left, top, width, height } = wholeWindow()
		style.left = `${left - page.left}px`
		style.top = `${top - page.top}px`
		// Without the scrollbar's room, which 100vw takes in
		style.width = `${width}px`
		// Not past the page's end, which would make it longer
		style.height = `${Math.min(height, Math.max(page.bottom - top, document.documentElement.clientHeight))}px`
	}
	const at = layer.getBoundingClientRect()
	return { left: at.left, top: at.top }
}
