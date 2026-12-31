"use client"
import { useEffect, useState } from "react"
import type { ArtistLogo } from "@/lib/api/types"

/** What a logo looks like, read from its picture once */
export interface LogoLook {
	src: string
	/** Its width by its height */
	ratio: number
	/** How thick its lines are, as a share of its width */
	line: number
	/** How much of its box is filled */
	filled: number
	/** `plain` is white, grey or black, so it can take on the colour of words. `partly` has colours beside white, which nobody would see on a light page */
	colours: "plain" | "partly" | "all"
	/** Its shape: for a plain one with its inner shades */
	shape: HTMLCanvasElement
	/** That, as a CSS mask */
	mask: string
	/** In shades of gray, as masks for one colour: on a dark page its light parts stand out, on a light page its dark ones. The same as `mask` for one that is all as light */
	gray: { dark: string; light: string }
	/** Whether `gray` has shades */
	shades: boolean
	/** Has black beside white, one of which its shape alone would fill up */
	mixed: boolean
}

/** Through the dashboard's server, so Apple never sees the viewer */
const addressOf = ({ path }: ArtistLogo) => `/api/cover/logo?src=${encodeURIComponent(path)}`

/** Read this wide (px) */
const WIDTH = 800
const KEPT = 20
/** The plain name is shown instead if it takes longer (ms) */
const LATE_MS = 3000

/** A logo has shades if its lightest and darkest parts are this far apart (0 to 255) */
const APART = 60
/** The share of a logo that counts as its lightest, and as its darkest */
const ENDS = 0.03
/** How much the parts that stand out least still show. More on a dark page, where faint ones are harder to see */
const FAINTEST = { dark: 0.5, light: 0.35 }

/** How light each pixel is within its logo, from 0 for its darkest parts to 1. Null if all are about the same */
export function shadesOf(pixels: Uint8ClampedArray): Float32Array | null {
	const count = pixels.length / 4
	const lightness = new Float32Array(count)
	const lights = new Array<number>(256).fill(0)
	let solid = 0
	for (let i = 0; i < count; i++) {
		lightness[i] = 0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2]
		if (pixels[i * 4 + 3] < 128) continue
		solid++
		lights[Math.round(lightness[i])]++
	}
	let [darkest, below, lightest, above] = [0, 0, 255, 0]
	while (darkest < 255 && (below += lights[darkest]) < solid * ENDS) darkest++
	while (lightest > 0 && (above += lights[lightest]) < solid * ENDS) lightest--
	if (lightest - darkest < APART) return null
	return lightness.map(own => Math.min(Math.max((own - darkest) / (lightest - darkest), 0), 1))
}

/** Reads the pixels of a picture (RGBA), and leaves only its shape in them */
export function readLogo(pixels: Uint8ClampedArray, width: number, height: number): Pick<LogoLook, "line" | "filled" | "colours"> & { shaded: boolean } {
	const count = width * height
	let [seen, light, coloured, solid] = [0, 0, 0, 0]
	const lights = new Array<number>(256).fill(0)
	/** How much of each pixel shows, dark parts less, so that lines within a coloured logo count too */
	const shows = new Float32Array(count)
	for (let i = 0; i < count; i++) {
		const [r, g, b, a] = [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2], pixels[i * 4 + 3] / 255]
		const own = (r + g + b) / 3
		seen += a
		light += a * own
		shows[i] = a * (0.25 + (0.75 * own) / 255)
		if (a < 0.5) continue
		solid++
		lights[Math.round(own)]++
		if (Math.max(r, g, b) - Math.min(r, g, b) > 40) coloured++
	}
	let edge = 0
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			const i = y * width + x
			if (x) edge += Math.abs(shows[i] - shows[i - 1])
			if (y) edge += Math.abs(shows[i] - shows[i - width])
		}
	const share = solid ? coloured / solid : 0
	const colours = share > 0.9 ? "all" : share > 0.05 ? "partly" : "plain"
	// The brightest parts of a plain one are all there, darker ones less. A black one is only its shape
	let [bright, above] = [255, 0]
	while (bright > 1 && (above += lights[bright]) < solid * 0.1) bright--
	const shaded = colours === "plain" && seen > 0 && light / seen > 90
	for (let i = 0; i < count; i++) {
		if (shaded) pixels[i * 4 + 3] *= Math.min((pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2]) / 3 / bright, 1)
		pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = 0
	}
	// Twice the area by the outline; steps of pixels make a slanting outline longer than it is
	return { line: edge ? (2 * seen) / (edge * 0.8) / width : 0, filled: seen / count, colours, shaded }
}

/** Where a logo stands: over a moving cover on a computer or a phone, upright or held sideways (`low`), or as the artist's name under a square cover */
export type LogoPlace = "full" | "phone" | "low" | "name"

/** What it needs in each place (px): `area` by how strong it looks, how thick its lines are if there is room and at least, and its room */
const PLACES: Record<LogoPlace, { area: number; line: number; least: number; width: number; height: number }> = {
	full: { area: 11800, line: 6.3, least: 1.5, width: 420, height: 140 },
	phone: { area: 4700, line: 4, least: 1, width: 236, height: 84 },
	low: { area: 4200, line: 3.8, least: 1, width: 236, height: 64 },
	name: { area: 2950, line: 3.2, least: 1, width: 230, height: 64 },
}

/** The width (px) at which a logo is well seen there. Null if its lines would be too fine even then */
export function logoWidth({ ratio, line, filled }: Pick<LogoLook, "ratio" | "line" | "filled">, place: LogoPlace) {
	const room = PLACES[place]
	// Those that are filled less get larger, so that all look equally strong
	const strong = Math.sqrt(room.area * ratio * Math.sqrt(0.3 / Math.max(filled, 0.05)))
	const width = Math.min(Math.max(strong, room.line / line), room.width, room.height * ratio)
	return width * line < room.least ? null : Math.round(width)
}

async function read(logo: ArtistLogo): Promise<LogoLook | null> {
	const src = addressOf(logo)
	const image = new Image()
	image.src = src
	await image.decode()
	const shape = document.createElement("canvas")
	const ratio = image.naturalWidth / image.naturalHeight
	shape.width = WIDTH
	shape.height = Math.max(Math.round(WIDTH / ratio), 1)
	const ctx = shape.getContext("2d", { willReadFrequently: true })
	if (!ctx) return null
	ctx.drawImage(image, 0, 0, shape.width, shape.height)
	const pixels = ctx.getImageData(0, 0, shape.width, shape.height)
	const shades = shadesOf(pixels.data)
	const seen = pixels.data.filter((_, i) => i % 4 === 3)
	const { shaded, ...looks } = readLogo(pixels.data, shape.width, shape.height)
	if (!looks.line) return null
	ctx.putImageData(pixels, 0, 0)
	const mask = `url(${shape.toDataURL()})`
	const grayOn = (page: "dark" | "light") => {
		const least = FAINTEST[page]
		if (!shades) return mask
		const canvas = document.createElement("canvas")
		canvas.width = shape.width
		canvas.height = shape.height
		const print = new ImageData(shape.width, shape.height)
		for (let i = 0; i < seen.length; i++) print.data[i * 4 + 3] = seen[i] * (least + (1 - least) * (page === "dark" ? shades[i] : 1 - shades[i]))
		canvas.getContext("2d")!.putImageData(print, 0, 0)
		return `url(${canvas.toDataURL()})`
	}
	return { src, ratio, ...looks, shape, mask, gray: { dark: grayOn("dark"), light: grayOn("light") }, shades: !!shades, mixed: !!shades && looks.colours === "plain" && !shaded }
}

const looks = new Map<string, Promise<LogoLook | null>>()
/** Those that are there already, to be shown at once */
const ready = new Map<string, LogoLook | null>()

function look(logo: ArtistLogo) {
	const known = looks.get(logo.path)
	if (known) return known
	const asked = read(logo).then(
		found => {
			ready.set(logo.path, found)
			return found
		},
		() => {
			// Tried again the next time
			looks.delete(logo.path)
			return null
		},
	)
	looks.set(logo.path, asked)
	const oldest = looks.keys().next().value
	if (looks.size > KEPT && oldest !== undefined) {
		looks.delete(oldest)
		ready.delete(oldest)
	}
	return asked
}

/** The look of an artist's logo: undefined while it is on its way, null if there is none to show. `next` is fetched ahead */
export function useLogoLook(logo: ArtistLogo | null, next: ArtistLogo | null): LogoLook | null | undefined {
	const [found, setFound] = useState<{ path: string; look: LogoLook | null } | null>(null)
	const [path, nextPath] = [logo?.path, next?.path]
	useEffect(() => {
		if (!logo) return
		let here = true
		const tell = (look: LogoLook | null) => here && setFound({ path: logo.path, look })
		const late = setTimeout(() => tell(null), LATE_MS)
		void look(logo).then(look => {
			clearTimeout(late)
			tell(look)
		})
		return () => {
			here = false
			clearTimeout(late)
		}
		// The bot sends it anew each time
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [path])
	useEffect(() => {
		if (next) void look(next)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [nextPath])
	if (!logo) return null
	return found?.path === logo.path ? found.look : ready.get(logo.path)
}
