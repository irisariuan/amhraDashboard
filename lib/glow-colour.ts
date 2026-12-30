import { type Lab, labToRgb, rgbToLab } from "@/lib/oklab"

/** How light it is around white words, and around dark ones: it has to shine, and leave the words readable */
const LIGHTNESS = { dark: 0.62, light: 0.76 }
/** How much colour it has: the cover's own and a bit more, but at least and at most this */
const COLOUR = { more: 1.3, least: 0.12, most: 0.19 }
/** Below the first a cover is grey, and so is its glow; from the second on it surely has a colour */
const GREY = [0.012, 0.035]
/** Colours this near (radians) to each other count as one */
const NEAR = 0.7

/**
 * The one colour that a cover glows in around the words over it: that which it
 * has the most of, from a few of its pixels as a canvas gives them. Its dark
 * parts have little say, as their colour is mostly chance.
 */
export function glowColour(pixels: Uint8ClampedArray, light: boolean) {
	const seen: { a: number; b: number; chroma: number; weight: number }[] = []
	for (let i = 0; i < pixels.length; i += 4) {
		const [l, a, b]: Lab = rgbToLab(pixels[i], pixels[i + 1], pixels[i + 2])
		const chroma = Math.hypot(a, b)
		seen.push({ a, b, chroma, weight: l * chroma })
	}
	let main = { a: 0, b: 0, chroma: 0, weight: 0 }
	for (const one of seen) {
		const sum = { a: 0, b: 0, chroma: 0, weight: 0 }
		for (const { a, b, chroma, weight } of seen) {
			if (a * one.a + b * one.b < Math.cos(NEAR) * chroma * one.chroma) continue
			sum.a += a * weight
			sum.b += b * weight
			sum.chroma += chroma * weight
			sum.weight += weight
		}
		if (sum.weight > main.weight) main = sum
	}
	const chroma = main.chroma / (main.weight || 1)
	const sure = Math.min(Math.max((chroma - GREY[0]) / (GREY[1] - GREY[0]), 0), 1)
	const colour = Math.min(Math.max(chroma * COLOUR.more, COLOUR.least), COLOUR.most) * sure
	const length = Math.hypot(main.a, main.b) || 1
	return `rgb(${labToRgb([light ? LIGHTNESS.light : LIGHTNESS.dark, (main.a / length) * colour, (main.b / length) * colour]).join(" ")})`
}
