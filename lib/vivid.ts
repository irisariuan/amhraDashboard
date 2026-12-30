/** The least a colour of a glow has of each, in HSL (0 to 1): below that it looks like dirt or a shadow, not light */
const LEAST = { saturation: 0.6, lightness: 0.5 }
/** And this share of what is missing to a full colour: those of a glow are averages, which are dull */
const MORE = 0.3
/** Black and grey get only lighter, and not as much: they have no colour that could shine */
const LEAST_GREY = 0.4
/** How far apart a pixel's strongest and weakest channel are, for it to be grey, and for it to surely have a colour */
const GREY = 0.03
const COLOURED = 0.09

/**
 * Lifts colours that are too dark or too dull to glow to that least, in place.
 * All keep their hue, and black, white and grey stay without one. `pixels` as a canvas
 * gives them: red, green, blue and alpha.
 */
export function vivid(pixels: Uint8ClampedArray) {
	for (let i = 0; i < pixels.length; i += 4) {
		const rgb = [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255]
		const top = Math.max(...rgb)
		const chroma = top - Math.min(...rgb)
		const lightness = top - chroma / 2
		const saturation = chroma && chroma / (1 - Math.abs(2 * lightness - 1))
		// Bit by bit, as a near-black's little colour is mostly chance
		const coloured = Math.min(Math.max((chroma - GREY) / (COLOURED - GREY), 0), 1)
		const light = Math.max(lightness, LEAST_GREY + (LEAST.lightness - LEAST_GREY) * coloured)
		// A near-black's own saturation can be high by chance too, so it counts only as far as it has a colour
		const strong = coloured * Math.max(saturation + (1 - saturation) * MORE, LEAST.saturation) + (1 - coloured) * Math.min(saturation, chroma)
		if (light === lightness && strong === saturation) continue
		const reach = strong * (1 - Math.abs(2 * light - 1))
		// Where each channel is between the weakest and the strongest is the hue
		rgb.forEach((channel, c) => {
			const at = chroma ? (channel - (top - chroma)) / chroma : 0.5
			pixels[i + c] = Math.round((light + (at - 0.5) * reach) * 255)
		})
	}
}
