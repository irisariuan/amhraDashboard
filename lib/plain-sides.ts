/** The picture is read at this size: a square in its middle is as wide as it is high, and starts right at a pixel */
const WIDE = 64
const HIGH = 36
const SIDE = (WIDE - HIGH) / 2
/** How far (of 255) a colour may be from that of the corner to still be plain, as a JPEG is never quite */
const NEAR = 16

/**
 * Whether a wide picture is a square one between plain bars, as YouTube makes them of an album's cover for songs without
 * a video. `pixels` are RGBA, WIDE by HIGH. The bars have to end where the square starts, on one side at least: a small
 * logo on a plain ground is a picture of its own.
 */
export function plainSides(pixels: Uint8ClampedArray) {
	const plain = (x: number, corner: number) => {
		for (let y = 0; y < HIGH; y++) {
			for (let c = 0; c < 3; c++) if (Math.abs(pixels[(y * WIDE + x) * 4 + c] - pixels[corner * 4 + c]) > NEAR) return false
		}
		return true
	}
	// Not the last column of a bar, which the square bleeds into
	for (let x = 0; x < SIDE - 1; x++) if (!plain(x, 0) || !plain(WIDE - 1 - x, WIDE - 1)) return false
	return !plain(SIDE + 1, 0) || !plain(WIDE - 2 - SIDE, WIDE - 1)
}

/** The same of a picture that has loaded. Null if the browser does not let it be read */
export function hasPlainSides(image: HTMLImageElement): boolean | null {
	if (Math.abs(image.naturalWidth / image.naturalHeight - 16 / 9) > 0.03) return false
	const small = document.createElement("canvas")
	small.width = WIDE
	small.height = HIGH
	const ctx = small.getContext("2d")
	if (!ctx) return null
	ctx.imageSmoothingQuality = "high"
	ctx.drawImage(image, 0, 0, WIDE, HIGH)
	try {
		return plainSides(ctx.getImageData(0, 0, WIDE, HIGH).data)
	} catch {
		return null
	}
}
