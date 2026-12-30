import { useTheme } from "next-themes"
import { type RefObject, useEffect, useState } from "react"
import { useStrengths } from "@/hooks/use-strengths"
import type { SongReply } from "@/lib/api/types"
import { glowColour } from "@/lib/glow-colour"
import { showReadable } from "@/lib/readable-picture"

/** This many pixels across are enough to tell a cover's colour */
const ACROSS = 12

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

/** The colour a cover glows in, once it is known. Without a picture the last one's, as the next is on its way */
export function useCoverColour(picture: { image: HTMLImageElement | HTMLCanvasElement } | null) {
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
		if (picture.image instanceof HTMLImageElement) return showReadable(picture.image, show)
		show(picture.image)
	}, [picture, light])
	return colour
}

/**
 * Gives the box of words over a moving cover what their shadows are made of
 * (.amhra-words in app/amhra-ui.css): the cover's colour as --amhra-word-glow, and
 * how strong the music is, 0 to 1, as --beat.
 */
export function useWordsGlow(box: RefObject<HTMLElement | null>, playerId: string, data: SongReply, colour: Colour | null, on: boolean) {
	useEffect(() => {
		box.current?.style.setProperty("--amhra-word-glow", on && colour ? `rgb(${colour.join(" ")})` : null)
	}, [box, colour, on])
	// Mostly the bass, as that is the beat
	useStrengths(box, playerId, data, on, ([bass, middle, high]) => box.current?.style.setProperty("--beat", (bass * 0.6 + middle * 0.25 + high * 0.15).toFixed(2)))
}
