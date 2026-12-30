import { type RefObject, useLayoutEffect, useState } from "react"

/** Around the box of words, room for what is soft (px): see AROUND_WORDS */
const AROUND = { x: 96, top: 88, bottom: 64 }
/** It is all soft, so a small picture will do */
const SCALE = 0.25

/** The place of what the masks are for. On a computer less is below, or the page would scroll */
export const AROUND_WORDS = "-inset-x-24 -top-22 -bottom-16 lg:-bottom-5 mask-no-repeat mask-size-[100%_auto]"

/** For the blur, how far each step of it goes out from the lines of words, and how soft it ends (px): the nearer, the more blurred */
const STEPS = [
	{ away: 34, soft: 24 },
	{ away: 20, soft: 17 },
	{ away: 8, soft: 12 },
]
/** And for the glow around the letters themselves: close by, and wide */
const GLOWS = [6, 6, 16, 16, 28]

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

/** A line of words where it is laid out, or a thing among them, which has no text */
interface Line extends Box {
	text?: string
	font?: string
}

/** Each letter's place says which line it is in, as only the browser knows where the lines break */
function linesOf(el: HTMLElement, root: HTMLElement): Line[] {
	const all = el.getBoundingClientRect()
	if (!all.width) return []
	const place = placeOf(el, root)
	const scale = el.offsetWidth / all.width
	const boxOf = ({ left, top, width, height }: DOMRect) => ({ left: place.left + (left - all.left) * scale, top: place.top + (top - all.top) * scale, width: width * scale, height: height * scale })
	if (el.dataset.words === "thing") return [boxOf(all)]
	const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(el)
	const font = `${fontStyle} ${fontWeight} ${parseFloat(fontSize) * SCALE}px ${fontFamily}`
	const lines: Line[] = []
	const letters = document.createRange()
	const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
	for (let node = nodes.nextNode() as Text | null; node; node = nodes.nextNode() as Text | null)
		for (let i = 0; i < node.length; i++) {
			letters.setStart(node, i)
			letters.setEnd(node, i + 1)
			const box = boxOf(letters.getBoundingClientRect())
			const last = lines.at(-1)
			if (last && Math.abs(last.top - box.top) < box.height / 2) {
				last.text += node.data[i]
				last.width = Math.max(last.width, box.left + box.width - last.left)
			} else if (box.width) lines.push({ ...box, text: node.data[i], font })
		}
	// Not what is cut off
	return lines
		.filter(({ top, height }) => top + height / 2 < place.top + el.offsetHeight)
		.map(line => ({ ...line, width: Math.min(line.width, place.left + el.offsetWidth - line.left) }))
}

export interface WordMasks {
	/** From the widest to the nearest */
	blurs: string[]
	glow: string
}

function draw(root: HTMLElement): WordMasks {
	const lines = [...root.querySelectorAll<HTMLElement>("[data-words]")].flatMap(words => linesOf(words, root))
	// Only the shadow of what is drawn is seen, as Safari has no blur here: the thing itself is beside the canvas
	const mask = (paint: (ctx: CanvasRenderingContext2D, aside: number) => void) => {
		const canvas = document.createElement("canvas")
		canvas.width = Math.ceil((root.offsetWidth + AROUND.x * 2) * SCALE)
		canvas.height = Math.ceil((root.offsetHeight + AROUND.top + AROUND.bottom) * SCALE)
		const ctx = canvas.getContext("2d")
		if (!ctx) return "none"
		ctx.shadowColor = "#000"
		ctx.shadowOffsetX = canvas.width
		paint(ctx, -canvas.width)
		return `url(${canvas.toDataURL()})`
	}
	const at = ({ left, top }: Box, away: number, aside: number) => [(left + AROUND.x - away) * SCALE + aside, (top + AROUND.top - away * 0.6) * SCALE] as const
	return {
		blurs: STEPS.map(({ away, soft }) =>
			mask((ctx, aside) => {
				// All in one, so that they melt into one
				const shape = new Path2D()
				for (const line of lines) shape.roundRect(...at(line, away, aside), (line.width + away * 2) * SCALE, (line.height + away * 1.2) * SCALE, (away + 6) * SCALE)
				ctx.shadowBlur = soft * 2 * SCALE
				ctx.fill(shape)
			}),
		),
		glow: mask((ctx, aside) => {
			ctx.textBaseline = "middle"
			for (const soft of GLOWS) {
				ctx.shadowBlur = soft * SCALE * 2
				for (const line of lines) {
					const [x, y] = at(line, 0, aside)
					const [width, height] = [line.width * SCALE, line.height * SCALE]
					if (line.text && line.font) {
						ctx.font = line.font
						// As wide as on the page, whatever the letters' spacing
						ctx.fillText(line.text, x, y + height / 2, width)
					} else {
						ctx.beginPath()
						ctx.roundRect(x, y, width, height, height / 2)
						ctx.fill()
					}
				}
			}
		}),
	}
}

/**
 * Masks in the shape of the words in a box: of those marked with `data-words`,
 * or as a "thing", such as a chip. For what lies there with AROUND_WORDS.
 */
export function useWordMasks(box: RefObject<HTMLElement | null>, on: boolean) {
	const [masks, setMasks] = useState<WordMasks | null>(null)
	useLayoutEffect(() => {
		const root = on && box.current
		if (!root) return
		const update = () => setMasks(draw(root))
		// Also once it is watched, and before it is painted
		const resized = new ResizeObserver(update)
		const watch = () => {
			resized.disconnect()
			for (const el of [root, ...root.querySelectorAll("[data-words]")]) resized.observe(el)
		}
		// Another song may bring other elements
		const changed = new MutationObserver(watch)
		changed.observe(root, { childList: true, subtree: true, characterData: true })
		watch()
		// In their own font, which may come later
		document.fonts?.ready.then(() => root.isConnected && update())
		return () => {
			resized.disconnect()
			changed.disconnect()
		}
	}, [box, on])
	return masks
}
