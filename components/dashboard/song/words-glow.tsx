"use client"
import { useTheme } from "next-themes"
import { type RefObject, useEffect, useRef } from "react"
import { useStrengths } from "@/hooks/use-strengths"
import { AROUND_WORDS } from "@/hooks/use-word-masks"
import type { SongReply } from "@/lib/api/types"
import { readCoverNow } from "@/lib/cover-frame"
import { glowColours } from "@/lib/glow-colour"
import { showReadable } from "@/lib/readable-picture"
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
const DRAW_MS = 60

/** The glowing colours of a picture, or null if the browser lets nobody read it */
function coloursOf(picture: HTMLImageElement | HTMLCanvasElement, light: boolean) {
	const small = document.createElement("canvas")
	small.width = small.height = COLOURS
	const ctx = small.getContext("2d")
	if (!ctx) return null
	ctx.imageSmoothingQuality = "high"
	ctx.drawImage(picture, 0, 0, COLOURS, COLOURS)
	try {
		const { data } = ctx.getImageData(0, 0, COLOURS, COLOURS)
		glowColours(data, light)
		return data
	} catch {
		return null
	}
}

/**
 * The glow behind words over a moving cover, in the shape of their letters
 * (`mask`, by hooks/use-word-masks.ts): a gradient of the cover's colours, which
 * wanders over the cover all the time. It is stronger with the music; `box`, that of the words, gets how strong, 0 to 1, as --beat.
 */
export function WordsGlow({ playerId, data, picture, mask, box }: { playerId: string; data: SongReply; picture: { image: HTMLImageElement | HTMLCanvasElement } | null; mask: string; box: RefObject<HTMLElement | null> }) {
	const canvas = useRef<HTMLCanvasElement>(null)
	const light = useTheme().resolvedTheme === "light"
	const colours = useRef<{ now: Float32Array; to: Uint8ClampedArray; cover: HTMLCanvasElement } | null>(null)
	const drawn = useRef(0)
	const taken = useRef(0)

	const draw = (seconds: number) => {
		const ctx = canvas.current?.getContext("2d")
		const all = colours.current
		if (!ctx || !all) return
		const image = new ImageData(COLOURS, COLOURS)
		all.now.forEach((value, i) => (image.data[i] = all.now[i] = value + (all.to[i] - value) * OVER))
		all.cover.getContext("2d")?.putImageData(image, 0, 0)
		const wander = (way: "x" | "y") => ((Math.sin((seconds / WANDER[way]) * Math.PI * 2) + 1) / 2) * (1 - PART[way]) * (COLOURS - 1) + 0.5
		ctx.imageSmoothingQuality = "high"
		// From the middle of one colour to that of another, as past the edge there is none
		ctx.drawImage(all.cover, wander("x"), wander("y"), PART.x * (COLOURS - 1), PART.y * (COLOURS - 1), 0, 0, ctx.canvas.width, ctx.canvas.height)
	}
	const take = (image: HTMLImageElement | HTMLCanvasElement) => {
		const to = coloursOf(image, light)
		if (!to) return false
		if (colours.current) colours.current.to = to
		else {
			const cover = document.createElement("canvas")
			cover.width = cover.height = COLOURS
			colours.current = { now: Float32Array.from(to), to, cover }
			draw(0)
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

	useStrengths(box, playerId, data, true, ([bass, middle, high], seconds) => {
		// Mostly the bass, as that is the beat
		box.current?.style.setProperty("--beat", (bass * 0.6 + middle * 0.25 + high * 0.15).toFixed(2))
		const now = seconds * 1000
		if (now - drawn.current < DRAW_MS) return
		drawn.current = now
		if (now - taken.current > AGAIN_MS) {
			taken.current = now
			const cover = readCoverNow()
			if (cover) take(cover)
		}
		draw(seconds)
	})

	return (
		<div aria-hidden data-words-glow style={{ maskImage: mask, WebkitMaskImage: mask }} className={cn("pointer-events-none absolute -z-10 opacity-[calc(0.45+0.55*var(--beat,0.42))]", AROUND_WORDS)}>
			<canvas ref={canvas} width={32} height={16} className="absolute inset-0 h-full w-full" />
		</div>
	)
}
