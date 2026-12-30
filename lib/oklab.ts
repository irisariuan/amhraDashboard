/** Lightness, green to red, and blue to yellow: as far apart in numbers as they look */
export type Lab = [number, number, number]

/** `r`, `g` and `b` from 0 to 255 */
export function rgbToLab(red: number, green: number, blue: number): Lab {
	const [r, g, b] = [red, green, blue].map(c => {
		const v = c / 255
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
	})
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	]
}

export function hexToLab(hex: string): Lab {
	const n = parseInt(hex.slice(1), 16)
	return rgbToLab((n >> 16) & 255, (n >> 8) & 255, n & 255)
}

export function labToRgb([L, A, B]: Lab): [number, number, number] {
	const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
	const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
	const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
	const out = [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	].map(v => {
		const c = Math.min(1, Math.max(0, v))
		return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))
	})
	return out as [number, number, number]
}
