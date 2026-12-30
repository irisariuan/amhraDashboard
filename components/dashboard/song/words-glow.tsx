"use client"
import { useTheme } from "next-themes"
import { type RefObject, useEffect, useEffectEvent, useLayoutEffect, useRef } from "react"
import { CALM, DRIFT, useStrengths } from "@/hooks/use-strengths"
import { AROUND_WORDS, type GlowLetters, SCALE } from "@/hooks/use-word-masks"
import type { SongReply } from "@/lib/api/types"
import { readCoverNow } from "@/lib/cover-frame"
import { glowColours } from "@/lib/glow-colour"
import { rgbToLab } from "@/lib/oklab"
import { showReadable } from "@/lib/readable-picture"
import { runsAt } from "@/components/shared/marquee"
import { cn } from "@/lib/utils"

/** This many colours of the cover, across and down */
const COLOURS = 8
/** How much of the cover, across and down, is seen in the glow at once. It wanders over all of it */
const PART = { x: 0.5, y: 0.3 }
/** Seconds that it takes there and back, across and down */
const WANDER = { x: 19, y: 13 }
/** The colours are taken again this often (ms), as the cover moves, and go over to the new ones by this share each time they are drawn */
const AGAIN_MS = 1500
const OVER = 0.08
/** They are drawn this often (ms): slow and soft, they need no more */
const COLOURS_MS = 60
/** And the letters this often, about every other frame: enough for what is this soft, and light work for a phone */
const DRAW_MS = 28

/** How strong a letter glows with nothing to hear, and how much the music adds. What is over 1 is drawn on top once more */
const GLOW = { least: 0.15, more: 2.7 }
/** By this share it grows too */
const GROW = 0.14
/** Each letter follows the low, the middle or the high sounds, and by this share all of them together */
const TOGETHER = 0.15
/** Steps this wide from letter to letter never come near those of the neighbours, and never repeat: for which sounds it hears, and how loud they have to be */
const APART = { pitch: 0.618, ease: 0.414 }
/** From a letter that lights up with the softest sound to one that waits for a strong one */
const EASE = [0.7, 2.4]

/** How strong the letter at this place in its line is */
function strengthOf(index: number, bands: number[]) {
	const [bass, middle, high] = bands
	const all = bass * 0.6 + middle * 0.25 + high * 0.15
	if (index < 0) return all
	const own = bands[Math.floor(((index * APART.pitch) % 1) * bands.length)]
	const ease = EASE[0] + (EASE[1] - EASE[0]) * ((index * APART.ease) % 1)
	return all * TOGETHER + own ** ease * (1 - TOGETHER)
}

/** Light stands out more the darker it is around it: on a cover this dark (OKLab lightness, 0 to 1) it shows by this share, from this light on in full */
const DARK = { at: 0.15, shows: 0.4 }
const BRIGHT = 0.6
/** And in the light theme, where it is lighter, by this share of that */
const LIGHT = 0.7

/** At the ends of their place, letters that run through it come and go over this much of it (picture's own px) */
const ENDS = 6

/** How much of the glow shows on this picture: goes by its lower left, which is where the words are */
function showsOn(pixels: Uint8ClampedArray) {
	let [sum, count] = [0, 0]
	for (let y = COLOURS / 2; y < COLOURS; y++)
		for (let x = 0; x < COLOURS / 2; x++) {
			const i = (y * COLOURS + x) * 4
			sum += rgbToLab(pixels[i], pixels[i + 1], pixels[i + 2])[0]
			count++
		}
	const bright = Math.min(Math.max((sum / count - DARK.at) / (BRIGHT - DARK.at), 0), 1)
	return DARK.shows + (1 - DARK.shows) * bright
}

/** The glowing colours of a picture and how much they show on it, or null if the browser lets nobody read it */
function coloursOf(picture: HTMLImageElement | HTMLCanvasElement, light: boolean) {
	const small = document.createElement("canvas")
	small.width = small.height = COLOURS
	const ctx = small.getContext("2d")
	if (!ctx) return null
	ctx.imageSmoothingQuality = "high"
	ctx.drawImage(picture, 0, 0, COLOURS, COLOURS)
	try {
		const { data } = ctx.getImageData(0, 0, COLOURS, COLOURS)
		const shows = showsOn(data)
		glowColours(data, light)
		return { data, shows: light ? shows * LIGHT : shows }
	} catch {
		return null
	}
}

/**
 * The glow behind words over a moving cover, around each of their letters
 * (`words`, by hooks/use-word-masks.ts): a gradient of the cover's colours, which
 * wanders over the cover all the time. Each letter glows with its own part of the
 * music; `box`, that of the words, gets how strong all of it is, 0 to 1, as --beat.
 */
export function WordsGlow({ playerId, data, picture, words, box }: { playerId: string; data: SongReply; picture: { image: HTMLImageElement | HTMLCanvasElement } | null; words: GlowLetters; box: RefObject<HTMLElement | null> }) {
	const canvas = useRef<HTMLCanvasElement>(null)
	const light = useTheme().resolvedTheme === "light"
	const colours = useRef<{ now: Float32Array; to: Uint8ClampedArray; cover: HTMLCanvasElement; shows: number; toShow: number } | null>(null)
	const bands = useRef<number[]>(DRIFT.map(() => CALM))
	const drawn = useRef({ colours: 0, letters: 0, taken: 0 })

	/** One step on towards the colours last taken */
	const mix = () => {
		const all = colours.current
		if (!all) return
		const image = new ImageData(COLOURS, COLOURS)
		all.now.forEach((value, i) => (image.data[i] = all.now[i] = value + (all.to[i] - value) * OVER))
		all.cover.getContext("2d")?.putImageData(image, 0, 0)
		all.shows += (all.toShow - all.shows) * OVER
		if (canvas.current) canvas.current.style.opacity = all.shows.toFixed(2)
	}
	const draw = (seconds: number) => {
		const ctx = canvas.current?.getContext("2d")
		const cover = colours.current?.cover
		if (!ctx || !cover) return
		const { width, height } = ctx.canvas
		ctx.globalCompositeOperation = "source-over"
		ctx.clearRect(0, 0, width, height)
		const runs = new Map([...new Set(words.letters.map(({ run }) => run?.line))].map(line => [line, line ? runsAt(line) * SCALE : 0]))
		for (const { from, y, index, run, ...size } of words.letters) {
			// One that runs is in its place, or its second self is, or neither
			let [x, seen] = [size.x, 1]
			if (run) {
				x += runs.get(run.line) ?? 0
				if (x < run.left) x += run.way
				seen = Math.min((x - run.left) / ENDS + 1, (run.right - x) / ENDS, 1)
				if (seen <= 0) continue
			}
			const strength = strengthOf(index, bands.current)
			const [w, h] = [size.width * (1 + GROW * strength), size.height * (1 + GROW * strength)]
			for (let glow = GLOW.least + GLOW.more * strength; glow > 0; glow--) {
				ctx.globalAlpha = Math.min(glow, 1) * seen
				ctx.drawImage(words.sheet, from.x, from.y, size.width, size.height, x - w / 2, y - h / 2, w, h)
			}
		}
		// And all of it in the colours
		ctx.globalAlpha = 1
		ctx.globalCompositeOperation = "source-in"
		const wander = (way: "x" | "y") => ((Math.sin((seconds / WANDER[way]) * Math.PI * 2) + 1) / 2) * (1 - PART[way]) * (COLOURS - 1) + 0.5
		// From the middle of one colour to that of another, as past the edge there is none
		ctx.drawImage(cover, wander("x"), wander("y"), PART.x * (COLOURS - 1), PART.y * (COLOURS - 1), 0, 0, width, height)
	}
	const take = (image: HTMLImageElement | HTMLCanvasElement) => {
		const taken = coloursOf(image, light)
		if (!taken) return false
		const { data: to, shows } = taken
		if (colours.current) Object.assign(colours.current, { to, toShow: shows })
		else {
			const cover = document.createElement("canvas")
			cover.width = cover.height = COLOURS
			colours.current = { now: Float32Array.from(to), to, cover, shows, toShow: shows }
			mix()
			draw(performance.now() / 1000)
		}
		return true
	}

	useEffect(() => {
		if (!picture) return
		if (picture.image instanceof HTMLImageElement) return showReadable(picture.image, take)
		take(picture.image)
		// `take` is made anew each time, of nothing but what is said here
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [picture, light])

	// Other words empty the canvas. Before it is painted, and also where nothing moves
	const redraw = useEffectEvent(() => draw(performance.now() / 1000))
	useLayoutEffect(() => redraw(), [words])

	useStrengths(box, playerId, data, true, (strengths, seconds) => {
		box.current?.style.setProperty("--beat", strengthOf(-1, strengths).toFixed(2))
		bands.current = strengths
		const now = seconds * 1000
		const last = drawn.current
		if (now - last.taken > AGAIN_MS) {
			last.taken = now
			const cover = readCoverNow()
			if (cover) take(cover)
		}
		if (now - last.colours > COLOURS_MS) {
			last.colours = now
			mix()
		}
		if (now - last.letters < DRAW_MS) return
		last.letters = now
		draw(seconds)
	}, "lively")

	return (
		<div aria-hidden data-words-glow className={cn("pointer-events-none absolute -z-10 overflow-hidden", AROUND_WORDS)}>
			<canvas ref={canvas} width={words.width} height={words.height} className="block h-auto w-full" />
		</div>
	)
}
