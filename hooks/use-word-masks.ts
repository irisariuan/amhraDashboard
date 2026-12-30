import { type RefObject, useLayoutEffect, useState } from "react"
import { flushSync } from "react-dom"
import { runOf } from "@/components/shared/marquee"

/** Around the box of words, room for what is soft (px): see AROUND_WORDS */
const AROUND = { x: 96, top: 88, bottom: 64 }
/** It is all soft, so a small picture will do */
export const SCALE = 0.25

/** The place of what lies around the words. On a computer less is below those at the end (`data-end`), or the page would scroll */
export const AROUND_WORDS = "-inset-x-24 -top-22 -bottom-16 lg:in-data-end:-bottom-5 mask-no-repeat mask-size-[100%_auto]"

/** For the blur, how far each step of it goes out from the lines of words, and how soft it ends (px): the nearer, the more blurred */
const STEPS = [
	{ away: 34, soft: 24 },
	{ away: 20, soft: 17 },
	{ away: 8, soft: 12 },
]
/** A logo is drawn this often for that */
const WIDER = 5
/** And for the glow around the letters themselves: close by, and wide */
const GLOWS = [6, 6, 16, 16, 28]
/** Room around a letter for its glow (px) */
const REACH = 64
/** The letters' glows lie in rows about this wide */
const SHEET = 1024
/** Letters that join into one shape glow as whole words */
const JOINED = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Mongolian}\p{Script=Nko}]/u

interface Box {
	left: number
	top: number
	width: number
	height: number
}

const shapes = new WeakMap<Element, HTMLCanvasElement>()
/** What a picture among the words (`data-words="logo"`) looks like, for its glow to have that shape */
export const showsAs = (el: Element | null, shape: HTMLCanvasElement) => void (el && shapes.set(el, shape))

/** Where `el` is laid out in `root`, whatever moves or scales it just now */
function placeOf(el: HTMLElement, root: HTMLElement) {
	let [left, top] = [0, 0]
	for (let at: HTMLElement | null = el; at && at !== root; at = at.offsetParent as HTMLElement | null) {
		left += at.offsetLeft
		top += at.offsetTop
	}
	return { left, top }
}

interface Letter extends Box {
	text: string
}

/** Words that run through their place (components/shared/marquee.tsx), as they are laid out before they do */
export interface Run {
	line: HTMLElement
	/** They come again this far behind themselves */
	way: number
	/** The place that they are seen in */
	left: number
	right: number
}

/** A line of words where it is laid out, or a thing among them, which has no letters */
interface Line extends Box {
	/** Of a logo, its shape */
	shape?: HTMLCanvasElement
	letters?: Letter[]
	font?: string
	run?: Run
}

/** An older Firefox cannot tell words or joined characters apart: there each character counts */
const segments = (granularity: "word" | "grapheme") => {
	const by = "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity }) : null
	return (text: string): { index: number; segment: string }[] => (by ? [...by.segment(text)] : [...text.matchAll(/[^]/gu)].map(({ index, 0: segment }) => ({ index, segment })))
}
const wordsOf = segments("word")
const charactersOf = segments("grapheme")

/** What a reader takes for one letter, be it several characters */
function* lettersOf(text: string) {
	for (const word of wordsOf(text))
		for (const { index, segment } of JOINED.test(word.segment) ? [{ index: 0, segment: word.segment }] : charactersOf(word.segment)) {
			const from = word.index + index
			yield { from, to: from + segment.length, text: segment }
		}
}

/** Each letter's place says which line it is in, as only the browser knows where the lines break */
function linesOf(el: HTMLElement, root: HTMLElement): Line[] {
	const all = el.getBoundingClientRect()
	if (!all.width) return []
	const place = placeOf(el, root)
	const scale = el.offsetWidth / all.width
	const running = runOf(el)
	const boxOf = ({ left, top, width, height }: DOMRect) => ({ left: place.left + (left - all.left) * scale - (running?.at ?? 0), top: place.top + (top - all.top) * scale, width: width * scale, height: height * scale })
	if (el.dataset.words === "thing") return [boxOf(all)]
	if (el.dataset.words === "logo") return [{ ...boxOf(all), shape: shapes.get(el) }]
	const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(el)
	const font = `${fontStyle} ${fontWeight} ${parseFloat(fontSize) * SCALE}px ${fontFamily}`
	const lines: Line[] = []
	const range = document.createRange()
	const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
	for (let node = nodes.nextNode() as Text | null; node; node = nodes.nextNode() as Text | null)
		for (const { from, to, text } of lettersOf(node.data)) {
			range.setStart(node, from)
			range.setEnd(node, to)
			const box = boxOf(range.getBoundingClientRect())
			const letter = { ...box, text }
			const last = lines.at(-1)
			if (last && Math.abs(last.top - box.top) < box.height / 2) {
				last.letters?.push(letter)
				const right = Math.max(last.left + last.width, box.left + box.width)
				last.left = Math.min(last.left, box.left)
				last.width = right - last.left
			} else if (box.width) lines.push({ ...box, letters: [letter], font })
		}
	// Not what is cut off
	const end = place.left + el.offsetWidth
	const run = running ? { line: running.line, way: running.way, left: place.left, right: end } : undefined
	return lines
		.filter(({ top, height }) => top + height / 2 < place.top + el.offsetHeight)
		.map(line => ({ ...line, run, width: Math.min(line.width, end - line.left), letters: line.letters?.filter(({ left, width, text }) => text.trim() && (run || left + width / 2 < end)) }))
}

/** The glow of one letter: where it is on the sheet, and where its middle goes on the picture around the words */
export interface GlowLetter {
	from: { x: number; y: number }
	width: number
	height: number
	x: number
	y: number
	/** Which one it is in its line; -1 for a thing */
	index: number
	run?: Run
}

/** The glows of all letters, each by itself. Sizes are in the picture's own pixels */
export interface GlowLetters {
	sheet: HTMLCanvasElement
	letters: GlowLetter[]
	width: number
	height: number
}

export interface WordMasks {
	/** From the widest to the nearest */
	blurs: string[]
	glow: GlowLetters
}

/** Only the shadow of what `paint` draws is seen, as Safari has no blur here: the thing itself has to be drawn `aside` */
function shadows(width: number, height: number, paint: (ctx: CanvasRenderingContext2D, aside: number) => void) {
	const canvas = document.createElement("canvas")
	canvas.width = Math.ceil(width)
	canvas.height = Math.ceil(height)
	const ctx = canvas.getContext("2d")
	if (ctx) {
		ctx.shadowColor = "#000"
		ctx.shadowOffsetX = canvas.width
		paint(ctx, -canvas.width)
	}
	return canvas
}

function glowOf(lines: Line[], width: number, height: number): GlowLetters {
	const reach = REACH * SCALE
	const all = lines.flatMap<Letter & Pick<Line, "font" | "run" | "shape"> & { index: number }>(line => (line.letters ? line.letters.map((letter, index) => ({ ...letter, index, font: line.font, run: line.run })) : [{ ...line, index: -1, text: "", font: undefined }]))
	// Row by row, a new one where the last is full
	let [x, y, row, wide] = [0, 0, 0, 1]
	const letters = all.map((letter): GlowLetter => {
		const size = { width: Math.ceil(letter.width * SCALE + reach * 2), height: Math.ceil(letter.height * SCALE + reach * 2) }
		if (x && x + size.width > SHEET) [x, y, row] = [0, y + row, 0]
		const from = { x, y }
		x += size.width
		row = Math.max(row, size.height)
		wide = Math.max(wide, x)
		return { from, ...size, x: (letter.left + letter.width / 2 + AROUND.x) * SCALE, y: (letter.top + letter.height / 2 + AROUND.top) * SCALE, index: letter.index, run: letter.run && { ...letter.run, way: letter.run.way * SCALE, left: (letter.run.left + AROUND.x) * SCALE, right: (letter.run.right + AROUND.x) * SCALE } }
	})
	const plain = document.createElement("canvas")
	plain.width = wide
	plain.height = Math.max(y + row, 1)
	const ctx = plain.getContext("2d")
	if (ctx) {
		ctx.textBaseline = "middle"
		ctx.textAlign = "center"
		letters.forEach(({ from, ...size }, i) => {
			const { text, font, shape, ...box } = all[i]
			const [middleX, middleY] = [from.x + size.width / 2, from.y + size.height / 2]
			const [width, height] = [box.width * SCALE, box.height * SCALE]
			if (font) {
				ctx.font = font
				ctx.fillText(text, middleX, middleY)
			} else if (shape) {
				ctx.drawImage(shape, middleX - width / 2, middleY - height / 2, width, height)
			} else {
				ctx.beginPath()
				ctx.roundRect(middleX - width / 2, middleY - height / 2, width, height, height / 2)
				ctx.fill()
			}
		})
	}
	// All letters at once, as each shadow takes a while
	const sheet = shadows(plain.width, plain.height, (ctx, aside) => {
		for (const soft of GLOWS) {
			ctx.shadowBlur = soft * SCALE * 2
			ctx.drawImage(plain, aside, 0)
		}
	})
	return { sheet, letters, width, height }
}

function draw(root: HTMLElement): WordMasks {
	const lines = [...root.querySelectorAll<HTMLElement>("[data-words]")].flatMap(words => linesOf(words, root))
	const width = Math.ceil((root.offsetWidth + AROUND.x * 2) * SCALE)
	const height = Math.ceil((root.offsetHeight + AROUND.top + AROUND.bottom) * SCALE)
	return {
		blurs: STEPS.map(({ away, soft }) => {
			const mask = shadows(width, height, (ctx, aside) => {
				// All in one, so that they melt into one
				const shape = new Path2D()
				for (const line of lines) if (!line.shape) shape.roundRect((line.left + AROUND.x - away) * SCALE + aside, (line.top + AROUND.top - away * 0.6) * SCALE, (line.width + away * 2) * SCALE, (line.height + away * 1.2) * SCALE, (away + 6) * SCALE)
				ctx.shadowBlur = soft * 2 * SCALE
				ctx.fill(shape)
				// A logo has no lines, so it is its own shape that gets wider. One time alone would be too faint
				ctx.shadowBlur = (away + soft) * SCALE
				for (const line of lines) for (let i = 0; line.shape && i < WIDER; i++) ctx.drawImage(line.shape, (line.left + AROUND.x) * SCALE + aside, (line.top + AROUND.top) * SCALE, line.width * SCALE, line.height * SCALE)
			})
			return `url(${mask.toDataURL()})`
		}),
		glow: glowOf(lines, width, height),
	}
}

/**
 * The shape of the words in a box, as masks and letter by letter: of those marked with
 * `data-words`, or as a "thing", such as a chip, or a "logo" (`showsAs`). For what lies there with AROUND_WORDS.
 */
export function useWordMasks(box: RefObject<HTMLElement | null>, on: boolean) {
	const [masks, setMasks] = useState<WordMasks | null>(null)
	useLayoutEffect(() => {
		const root = on && box.current
		if (!root) return
		const update = () => setMasks(draw(root))
		// Also once it is watched. Before it is painted, or the old shape would show in the new size
		const resized = new ResizeObserver(() => flushSync(update))
		const watch = () => {
			resized.disconnect()
			for (const el of [root, ...root.querySelectorAll("[data-words]")]) resized.observe(el)
		}
		// Another song may bring other elements, or words begin to run
		const changed = new MutationObserver(watch)
		changed.observe(root, { childList: true, subtree: true, characterData: true, attributeFilter: ["data-way"] })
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
