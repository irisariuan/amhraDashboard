"use client"
import { useTheme } from "next-themes"
import { useEffect, useRef } from "react"
import { CALM, DRIFT, useStrengths } from "@/hooks/use-strengths"
import type { SongReply } from "@/lib/api/types"
import { followLight, NEAR_CURSOR } from "@/lib/cursor-light"
import { showReadable } from "@/lib/readable-picture"
import { cn } from "@/lib/utils"
import { vivid } from "@/lib/vivid"

/** Pixels across each part of the glow; it is all soft, so the browser stretches it */
const SIZE = 72
/** How few colours are left of the cover: this many across. Even, for half of it beside the cover */
const COLOURS = 6

/**
 * Where each band glows, as soft spots [x, y, radius] on a square twice as wide
 * as the cover: bass below, the middle at both sides, high sounds above. They
 * overlap, so the glow is one.
 */
const PARTS: [x: number, y: number, radius: number][][] = [
	[[0.5, 0.7, 0.3], [0.32, 0.68, 0.28], [0.68, 0.68, 0.28]],
	[[0.28, 0.46, 0.28], [0.72, 0.46, 0.28]],
	[[0.5, 0.29, 0.28], [0.35, 0.33, 0.24], [0.65, 0.33, 0.24]],
]

/** How strong a part looks at least, and what the music adds: a glow, not a lamp */
const LEAST = 0.08
const MOST = 0.4
/** How much larger the music makes a part */
const SWELL = 0.13

function canvas(size: number) {
	const el = document.createElement("canvas")
	el.width = el.height = size
	return el
}

/**
 * The cover's colours, blurred to a few, on a square twice as wide as the
 * cover: in the middle where they are on it, and around that those of its
 * nearest edge. Those too dim or dull to glow are lifted (lib/vivid.ts), but
 * the browser lets nobody read a picture from another site: `raw` is then true.
 */
function coloursOf(picture: HTMLImageElement, light: boolean) {
	const colours = canvas(COLOURS)
	const ctx = colours.getContext("2d")
	if (!ctx) return null
	// The square of it that shows
	const { naturalWidth: width, naturalHeight: height } = picture
	const side = Math.min(width, height)
	ctx.imageSmoothingQuality = "high"
	ctx.drawImage(picture, (width - side) / 2, (height - side) / 2, side, side, 0, 0, COLOURS, COLOURS)
	if (!light) {
		// Light shines on a dark page; a dark cover would not
		ctx.globalCompositeOperation = "lighter"
		ctx.globalAlpha = 0.3
		ctx.drawImage(colours, 0, 0)
	}
	let raw = false
	try {
		const read = ctx.getImageData(0, 0, COLOURS, COLOURS)
		vivid(read.data)
		ctx.putImageData(read, 0, 0)
	} catch {
		raw = true
		// At least a little more vivid
		ctx.globalCompositeOperation = "saturation"
		ctx.globalAlpha = 0.3
		ctx.fillStyle = "#f00"
		ctx.fillRect(0, 0, COLOURS, COLOURS)
	}
	const around = canvas(COLOURS * 2)
	const wide = around.getContext("2d")
	if (!wide) return null
	wide.imageSmoothingEnabled = false
	const thirds = [[0, 1, 0, COLOURS / 2], [0, COLOURS, COLOURS / 2, COLOURS], [COLOURS - 1, 1, COLOURS * 1.5, COLOURS / 2]]
	for (const [x, w, toX, toW] of thirds) for (const [y, h, toY, toH] of thirds) wide.drawImage(colours, x, y, w, h, toX, toY, toW, toH)
	return { around, raw }
}

function paint(part: HTMLCanvasElement, spots: (typeof PARTS)[number], colours: HTMLCanvasElement) {
	const ctx = part.getContext("2d")
	if (!ctx) return
	ctx.globalCompositeOperation = "source-over"
	ctx.clearRect(0, 0, SIZE, SIZE)
	for (const [x, y, radius] of spots) {
		const spot = ctx.createRadialGradient(x * SIZE, y * SIZE, 0, x * SIZE, y * SIZE, radius * SIZE)
		// Eased, so that no edge shows
		for (const [at, alpha] of [[0, 0.9], [0.35, 0.66], [0.6, 0.32], [0.8, 0.1], [1, 0]]) spot.addColorStop(at, `rgb(0 0 0 / ${alpha})`)
		ctx.fillStyle = spot
		ctx.fillRect(0, 0, SIZE, SIZE)
	}
	ctx.globalCompositeOperation = "source-in"
	ctx.imageSmoothingQuality = "high"
	ctx.drawImage(colours, 0, 0, SIZE, SIZE)
}

/**
 * A glow around the cover, in its colours. Its parts get stronger and weaker
 * with the bass, the middle and the high sounds of the song, and drift slowly.
 * It stands still where motion is reduced. Goes in the cover's (positioned)
 * box, behind all there is in the player's (isolated) one.
 */
export function CoverGlow({ playerId, data, picture }: { playerId: string; data: SongReply; picture: { image: HTMLImageElement } | null }) {
	const box = useRef<HTMLDivElement>(null)
	const light = useTheme().resolvedTheme === "light"

	useEffect(() => {
		if (!picture) return
		return showReadable(picture.image, image => {
			const colours = coloursOf(image, light)
			if (colours) box.current?.querySelectorAll("canvas").forEach((part, band) => paint(part, PARTS[band] ?? PARTS.flat(), colours.around))
			return !colours?.raw
		})
	}, [picture, light])

	useStrengths(box, playerId, data, true, (shown, seconds) => {
		box.current?.querySelectorAll("canvas").forEach((part, band) => {
			if (band >= shown.length) return
			const turn = (seconds / DRIFT[band]) * Math.PI * 2
			part.style.opacity = String(LEAST + MOST * shown[band])
			part.style.transform = `translate(${(Math.sin(turn) * 2.5).toFixed(2)}%, ${(Math.cos(turn * 0.8) * 2).toFixed(2)}%) scale(${(0.95 + SWELL * shown[band]).toFixed(4)})`
		})
	})

	// Near the cursor it is brighter, as all that is colourful here
	useEffect(() => (box.current ? followLight(box.current) : undefined), [])

	return (
		<div
			ref={box}
			aria-hidden
			data-cover-glow
			className={cn("pointer-events-none absolute -inset-1/2 transition-opacity duration-700 motion-reduce:transition-none", !picture && "opacity-0")}
		>
			{PARTS.map((_, band) => (
				<canvas key={band} width={SIZE} height={SIZE} style={{ opacity: LEAST + MOST * CALM }} className="absolute inset-0 h-full w-full will-change-[opacity,transform]" />
			))}
			<canvas width={SIZE} height={SIZE} style={NEAR_CURSOR} className="absolute inset-0 h-full w-full opacity-35" />
		</div>
	)
}
