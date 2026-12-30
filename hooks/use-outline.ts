import { type RefObject, useLayoutEffect, useState } from "react"

/** How far the outline stands off the words (px), and how soft its edge is */
const AWAY = { x: 16, y: 8 }
const SOFT = 16
/** What is around the box of words in the mask, for the soft edge: see OUTLINED */
const AROUND = { x: 64, top: 48, bottom: 40 }
/** It is all soft, so a small picture will do */
const SCALE = 0.25

/** The place of what the mask is for, around the box of words. On a computer less is below, or the page would scroll */
export const OUTLINED = "-inset-x-16 -top-12 -bottom-10 lg:-bottom-5 mask-no-repeat mask-size-[100%_auto]"

interface Box {
	left: number
	top: number
	width: number
	height: number
}

/** Where `el` is laid out in `root`, whatever moves or scales it just now */
function placeOf(el: HTMLElement, root: HTMLElement) {
	let [left, top] = [0, 0]
	for (let at: HTMLElement | null = el; at && at !== root; at = at.offsetParent as HTMLElement | null) {
		left += at.offsetLeft
		top += at.offsetTop
	}
	return { left, top }
}

/** The boxes of an element's lines of text, or of the things in it */
function linesOf(el: HTMLElement, root: HTMLElement): Box[] {
	const all = el.getBoundingClientRect()
	if (!all.width) return []
	const place = placeOf(el, root)
	const scale = el.offsetWidth / all.width
	const words = document.createRange()
	words.selectNodeContents(el)
	const parts = el.dataset.words === "row" ? [...el.children].map(child => child.getBoundingClientRect()) : [...words.getClientRects()]
	return (
		parts
			.map(({ left, top, width, height }) => ({ left: place.left + (left - all.left) * scale, top: place.top + (top - all.top) * scale, width: width * scale, height: height * scale }))
			// Not the lines that are cut off
			.filter(({ width, height, top }) => width && height && top + height / 2 < place.top + el.offsetHeight)
	)
}

function draw(root: HTMLElement) {
	const canvas = document.createElement("canvas")
	const width = root.offsetWidth + AROUND.x * 2
	canvas.width = Math.ceil(width * SCALE)
	canvas.height = Math.ceil((root.offsetHeight + AROUND.top + AROUND.bottom) * SCALE)
	const ctx = canvas.getContext("2d")
	if (!ctx) return null
	// All in one, so that they melt into one outline. Only the shadow of it is seen, as Safari has no blur here
	const shape = new Path2D()
	for (const words of root.querySelectorAll<HTMLElement>("[data-words]"))
		for (const { left, top, width, height } of linesOf(words, root))
			shape.roundRect((left + AROUND.x - AWAY.x) * SCALE - canvas.width, (top + AROUND.top - AWAY.y) * SCALE, (width + AWAY.x * 2) * SCALE, (height + AWAY.y * 2) * SCALE, 12 * SCALE)
	ctx.shadowColor = "#000"
	ctx.shadowOffsetX = canvas.width
	ctx.shadowBlur = SOFT * 2 * SCALE
	ctx.fill(shape)
	return `url(${canvas.toDataURL()})`
}

/**
 * A mask with the outline of the words in a box: those marked with `data-words`,
 * line by line, or as one for a "row" of things. For what lies there with OUTLINED.
 */
export function useOutline(box: RefObject<HTMLElement | null>, on: boolean) {
	const [mask, setMask] = useState<string | null>(null)
	useLayoutEffect(() => {
		const root = on && box.current
		if (!root) return
		const update = () => setMask(draw(root))
		// Also once it is watched, and before it is painted
		const resized = new ResizeObserver(update)
		const watch = () => {
			resized.disconnect()
			for (const el of [root, ...root.querySelectorAll("[data-words], [data-words=row] > *")]) resized.observe(el)
		}
		// Another song may bring other elements
		const changed = new MutationObserver(watch)
		changed.observe(root, { childList: true, subtree: true, characterData: true })
		watch()
		return () => {
			resized.disconnect()
			changed.disconnect()
		}
	}, [box, on])
	return mask
}
