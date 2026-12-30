import { useEffect, type RefObject } from "react"

/** How far (px) the blur reaches past the box: the `inset` of `.amhra-bare::before` */
const REACH = 18
/** Drawn this much smaller. It is all soft, so nobody can tell */
const SMALL = 4
/** The current line's words are this much larger (`text-base` and bold against `text-sm`) */
const LARGER = 1.18
/** Lines growing and shrinking move the box by less than this (px), which needs no new drawing */
const SLACK = 6

/** Draws the lines of words in `box` as soft black shapes, each as long as its words */
function draw(box: HTMLElement) {
	const at = box.getBoundingClientRect()
	const canvas = document.createElement("canvas")
	const width = Math.ceil((at.width + 2 * REACH) / SMALL)
	const height = Math.ceil((at.height + 2 * REACH) / SMALL)
	canvas.width = width
	canvas.height = height
	const pen = canvas.getContext("2d")
	if (!pen || !at.width || !at.height) return null
	// Only the shadows are seen: Safari has no other blur here
	pen.shadowColor = "#000"
	pen.shadowBlur = 22 / SMALL
	pen.shadowOffsetX = 2 * width
	const range = document.createRange()
	const texts = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
	while (texts.nextNode()) {
		range.selectNodeContents(texts.currentNode)
		// Room for the words once their line is the current one
		const line = texts.currentNode.parentElement?.closest("[data-line]")
		const grown = line && !line.ariaCurrent ? LARGER : 1
		for (const words of range.getClientRects()) {
			if (!words.width) continue
			const x = (px: number) => (px - at.left + REACH) / SMALL
			const left = x(words.left - 8)
			const full = x(words.right + 6)
			const end = Math.max(Math.min(x(words.left + words.width * grown + 20), width - 12 / SMALL), full + 1)
			const fade = pen.createLinearGradient(full - 2 * width, 0, end - 2 * width, 0)
			fade.addColorStop(0, "#000")
			fade.addColorStop(1, "transparent")
			pen.fillStyle = fade
			// Up to the next line, so that the lines are one shape
			pen.fillRect(left - 2 * width, (words.top - 4 - at.top + REACH) / SMALL, end - left, (words.height + 8) / SMALL)
		}
	}
	return { url: canvas.toDataURL(), size: `${width * SMALL}px ${height * SMALL}px` }
}

/**
 * Gives the blur behind loose words over a cover (`.amhra-bare`) the shape of
 * the words, for many lines of different lengths: without this it is a box as
 * wide as the longest one. `words` is what is in it, to notice when it changes.
 */
export function useWordsShape(ref: RefObject<HTMLElement | null>, words: unknown) {
	useEffect(() => {
		const box = ref.current
		if (!box) return
		let drawn = { width: 0, height: 0 }
		let latest = 0
		const shape = async () => {
			const { offsetWidth: width, offsetHeight: height } = box
			if (Math.abs(width - drawn.width) < SLACK && Math.abs(height - drawn.height) < SLACK) return
			drawn = { width, height }
			const turn = ++latest
			const shown = draw(box)
			if (!shown) return
			// Ready before it is used, or the blur would be gone for a moment
			const image = new Image()
			image.src = shown.url
			await image.decode().catch(() => {})
			if (turn !== latest) return
			box.style.setProperty("--words", `url(${shown.url})`)
			box.style.setProperty("--words-size", shown.size)
			box.dataset.words = ""
		}
		// Hears of the first size too, and of fonts that arrive
		const sizes = new ResizeObserver(() => void shape())
		sizes.observe(box)
		return () => {
			latest = -1
			sizes.disconnect()
		}
	}, [ref, words])
}
