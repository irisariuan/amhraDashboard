import { hexToLab, type Lab, labToRgb, rgbToLab } from "@/lib/oklab"

/** How light it is around white words, and around dark ones: it has to shine, and leave the words readable */
const LIGHTNESS = { dark: 0.62, light: 0.76 }
/** How much colour it has: the cover's own and a bit more, but at least and at most this */
const COLOUR = { more: 1.3, least: 0.12, most: 0.19 }
/** Below the first a cover is grey, and so is its glow; from the second on it surely has a colour */
const GREY = [0.012, 0.035]
/** Colours this near (radians) to each other count as one */
const NEAR = 0.7

/** A place this bright and colourful (lightness times colour) glows in its own colour, a dull or dark one in the cover's main one */
const OWN = 0.05

/** The colour, without its lightness, that a cover has the most of. Its dark parts have little say, as their colour is mostly chance */
function mainOf(labs: Lab[]) {
	const seen = labs.map(([l, a, b]) => ({ a, b, chroma: Math.hypot(a, b), weight: l * Math.hypot(a, b) }))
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
	const length = Math.hypot(main.a, main.b) || 1
	const colour = Math.min(Math.max(chroma * COLOUR.more, COLOUR.least), COLOUR.most) * sure
	return { a: (main.a / length) * colour, b: (main.b / length) * colour, colour }
}

function labsOf(pixels: Uint8ClampedArray) {
	const labs: Lab[] = []
	for (let i = 0; i < pixels.length; i += 4) labs.push(rgbToLab(pixels[i], pixels[i + 1], pixels[i + 2]))
	return labs
}

/** The one colour of a cover, from a few of its pixels as a canvas gives them */
export function glowColour(pixels: Uint8ClampedArray, light: boolean) {
	const { a, b } = mainOf(labsOf(pixels))
	return labToRgb([light ? LIGHTNESS.light : LIGHTNESS.dark, a, b])
}

/**
 * Makes those pixels glow, each in its own colour, in place. All are as light as each other, so that no patch
 * stands out and the words over them stay readable.
 */
export function glowColours(pixels: Uint8ClampedArray, light: boolean) {
	const labs = labsOf(pixels)
	const main = mainOf(labs)
	labs.forEach(([l, a, b], i) => {
		const chroma = Math.hypot(a, b) || 1
		const own = Math.min((l * chroma) / OWN, 1) ** 2
		const much = Math.min(Math.max(chroma * COLOUR.more, main.colour * 0.9), COLOUR.most)
		pixels.set(labToRgb([light ? LIGHTNESS.light : LIGHTNESS.dark, main.a + ((a / chroma) * much - main.a) * own, main.b + ((b / chroma) * much - main.b) * own]), i * 4)
	})
}

/** A colour someone picked, as light and at most as strong as those of covers, so that words stay readable on it */
export function glowOf(hex: string, light: boolean) {
	const [, a, b] = hexToLab(hex)
	const much = Math.min(1, COLOUR.most / (Math.hypot(a, b) || 1))
	return labToRgb([light ? LIGHTNESS.light : LIGHTNESS.dark, a * much, b * much])
}
