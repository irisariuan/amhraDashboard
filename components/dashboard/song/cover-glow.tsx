"use client"
import { getImageProps } from "next/image"
import { useTheme } from "next-themes"
import { useEffect, useEffectEvent, useRef } from "react"
import { useGroove } from "@/hooks/use-groove"
import { playbackSeconds } from "@/hooks/use-player"
import type { SongReply } from "@/lib/api/types"
import { followLight, NEAR_CURSOR } from "@/lib/cursor-light"
import { BANDS, follow, strengthAt } from "@/lib/groove"
import { cn } from "@/lib/utils"
import { vivid } from "@/lib/vivid"
import { waitingFor } from "./waiting"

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

/** The same around words, all over their box: there the outline of the words is what ends it */
const FULL: typeof PARTS = [
	[[0.15, 0.8, 0.6], [0.5, 0.85, 0.6], [0.85, 0.8, 0.6]],
	[[0.1, 0.5, 0.65], [0.9, 0.5, 0.65]],
	[[0.15, 0.2, 0.6], [0.5, 0.15, 0.6], [0.85, 0.2, 0.6]],
]

/** Seconds each part takes to drift there and back */
const DRIFT = [17, 23, 13]

/** How strong a part looks at least, and what the music adds: a glow, not a lamp */
const LEAST = 0.08
const MOST = 0.4
/** How much larger the music makes a part */
const SWELL = 0.13

/** Behind words over a moving cover, which has those colours itself: only a strong beat shows there */
const STRONG = { most: 0.92, swell: 0.5 }

/** With nothing to follow, it breathes slowly around this */
const CALM = 0.42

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
function coloursOf(picture: HTMLImageElement | HTMLCanvasElement, light: boolean) {
	const colours = canvas(COLOURS)
	const ctx = colours.getContext("2d")
	if (!ctx) return null
	// The square of it that shows
	const [width, height] = picture instanceof HTMLImageElement ? [picture.naturalWidth, picture.naturalHeight] : [picture.width, picture.height]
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
 * box, behind all there is in the player's (isolated) one. Also behind the words
 * over a moving cover, `strong` there, and `className` gives it its size.
 * `onBeat` hears how strong the music is as it glows, 0 to 1, at each frame.
 */
export function CoverGlow({ playerId, data, picture, strong = false, className, onBeat }: { playerId: string; data: SongReply; picture: { image: HTMLImageElement | HTMLCanvasElement } | null; strong?: boolean; className?: string; onBeat?: (strength: number) => void }) {
	const { most, swell } = strong ? STRONG : { most: MOST, swell: SWELL }
	const box = useRef<HTMLDivElement>(null)
	const light = useTheme().resolvedTheme === "light"
	const grooveAt = useGroove(playerId, data)

	useEffect(() => {
		if (!picture) return
		const show = (image: HTMLImageElement | HTMLCanvasElement) => {
			const colours = coloursOf(image, light)
			const spots = strong ? FULL : PARTS
			if (colours) box.current?.querySelectorAll("canvas").forEach((part, band) => paint(part, spots[band] ?? spots.flat(), colours.around))
			return colours?.raw
		}
		if (!show(picture.image) || !(picture.image instanceof HTMLImageElement)) return
		// A tiny one from this site can be read. It may fetch YouTube's pictures only (next.config.mjs), without a query: others stay as they are
		const { origin, pathname } = new URL(picture.image.src)
		if (origin !== "https://i.ytimg.com") return
		const own = new Image()
		own.onload = () => show(own)
		own.src = getImageProps({ src: origin + pathname, alt: "", width: 64, height: 64 }).props.src
		return () => {
			own.onload = null
		}
	}, [picture, light, strong])

	const wantedAt = useEffectEvent((seconds: number): (number | null)[] => {
		if (data.paused || waitingFor(data)) return PARTS.map(() => null)
		const ms = playbackSeconds(data, Date.now()) * 1000
		const part = grooveAt(ms)
		return PARTS.map((_, band) => part && strengthAt(part.groove, band, ms - part.from)).map(
			(strength, band) => strength ?? CALM + 0.14 * Math.sin((seconds / DRIFT[band]) * 9 + band * 2),
		)
	})

	const tell = useEffectEvent((strength: number) => onBeat?.(strength))
	useEffect(() => {
		const el = box.current
		if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
		const parts = [...el.querySelectorAll("canvas")].slice(0, BANDS)
		const shown = new Array<number>(BANDS).fill(CALM)
		let frame = 0
		let last = performance.now()
		const step = (now: number) => {
			frame = requestAnimationFrame(step)
			const seconds = now / 1000
			const wanted = wantedAt(seconds)
			parts.forEach((part, band) => {
				// Paused or waiting: it dies down, but not out
				shown[band] = follow(shown[band], wanted[band] ?? 0.12, Math.min(now - last, 100))
				const turn = (seconds / DRIFT[band]) * Math.PI * 2
				part.style.opacity = String(LEAST + most * shown[band])
				part.style.transform = `translate(${(Math.sin(turn) * 2.5).toFixed(2)}%, ${(Math.cos(turn * 0.8) * 2).toFixed(2)}%) scale(${(0.95 + swell * shown[band]).toFixed(4)})`
			})
			// Mostly the bass, as that is the beat
			tell(shown[0] * 0.6 + shown[1] * 0.25 + shown[2] * 0.15)
			last = now
		}
		// Only while it can be seen; a hidden page gets no frames anyway
		const seen = new IntersectionObserver(([entry]) => {
			cancelAnimationFrame(frame)
			last = performance.now()
			if (entry.isIntersecting) frame = requestAnimationFrame(step)
		})
		seen.observe(el)
		return () => {
			seen.disconnect()
			cancelAnimationFrame(frame)
		}
	}, [most, swell])

	// Near the cursor it is brighter, as all that is colourful here
	useEffect(() => (box.current ? followLight(box.current) : undefined), [])

	return (
		<div
			ref={box}
			aria-hidden
			data-cover-glow
			className={cn("pointer-events-none absolute -inset-1/2 transition-opacity duration-700 motion-reduce:transition-none", strong && "brightness-120", !picture && "opacity-0", className)}
		>
			{PARTS.map((_, band) => (
				<canvas key={band} width={SIZE} height={SIZE} style={{ opacity: LEAST + most * CALM }} className="absolute inset-0 h-full w-full will-change-[opacity,transform]" />
			))}
			<canvas width={SIZE} height={SIZE} style={NEAR_CURSOR} className="absolute inset-0 h-full w-full opacity-35" />
		</div>
	)
}
