import { useTheme } from "next-themes"
import { useEffect, useMemo, useState } from "react"
import { readCoverNow } from "@/lib/cover-frame"
import { glowColour, glowOf } from "@/lib/glow-colour"
import { rgbToLab } from "@/lib/oklab"
import { showReadable } from "@/lib/readable-picture"

/** This many pixels across are enough to tell a cover's colour */
const ACROSS = 12
/** A moving cover is looked at again this often (ms) */
const AGAIN_MS = 1500
/** Colours nearer to each other than this (OKLab) are the same scene, with something moving in it */
const SAME = 0.04

function colourOf(picture: HTMLImageElement | HTMLCanvasElement, light: boolean) {
	const small = document.createElement("canvas")
	small.width = small.height = ACROSS
	const ctx = small.getContext("2d")
	if (!ctx) return null
	ctx.imageSmoothingQuality = "high"
	ctx.drawImage(picture, 0, 0, ACROSS, ACROSS)
	try {
		return glowColour(ctx.getImageData(0, 0, ACROSS, ACROSS).data, light)
	} catch {
		return null
	}
}

type Colour = [number, number, number]

const near = (one: Colour, other: Colour) => {
	const [a, b] = [rgbToLab(...one), rgbToLab(...other)]
	return Math.hypot(...a.map((value, i) => value - b[i])) < SAME
}

/**
 * The colour a cover glows in, once it is known. Without a picture the last one's, as the next is on its way;
 * none if it cannot be read, as the last one's would be wrong.
 * While the `moving` cover is shown it goes along with that from scene to scene. A colour set `byHand` is in place of it.
 */
export function useCoverColour(picture: { image: HTMLImageElement | HTMLCanvasElement } | null, moving: boolean, byHand: string | null) {
	const light = useTheme().resolvedTheme === "light"
	const [colour, setColour] = useState<Colour | null>(null)
	useEffect(() => {
		if (!picture) return
		const show = (image: HTMLImageElement | HTMLCanvasElement) => {
			const now = colourOf(image, light)
			// The same again is no change
			if (now) setColour(last => (last?.join() === now.join() ? last : now))
			return !!now
		}
		if (picture.image instanceof HTMLImageElement) return showReadable(picture.image, show, () => setColour(null))
		show(picture.image)
	}, [picture, light])
	useEffect(() => {
		if (!moving || byHand) return
		let before: Colour | null = null
		const timer = setInterval(() => {
			const cover = readCoverNow()
			const now = cover && colourOf(cover, light)
			// Seen twice, so that no flash or cut between two scenes counts
			if (now && before && near(now, before)) setColour(last => (last && near(last, now) ? last : now))
			before = now
		}, AGAIN_MS)
		return () => clearInterval(timer)
	}, [moving, light, byHand])
	const own = useMemo(() => byHand && glowOf(byHand, light), [byHand, light])
	return own || colour
}
