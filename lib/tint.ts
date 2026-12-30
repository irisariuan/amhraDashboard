import { type AnimationPlaybackControls, animate } from "framer-motion"
import { type Lab, labToRgb, rgbToLab } from "@/lib/oklab"

/** What is seen just now: a colour, and how far it is from Amhra's black and white (0) to that (1) */
let shown: { lab: Lab; share: number } = { lab: [0, 0, 0], share: 0 }
let moving: AnimationPlaybackControls | null = null

function write() {
	const root = document.documentElement
	const { lab, share } = shown
	const there = share > 0
	root.toggleAttribute("data-tint", there)
	root.style.setProperty("--amhra-tint", there ? `rgb(${labToRgb(lab).join(" ")})` : null)
	root.style.setProperty("--amhra-tinted", there ? `${(share * 100).toFixed(1)}%` : null)
}

/**
 * Has the page's black, or white in the light theme, go over to a colour, or with
 * `null` back, from whatever is seen now: app/amhra-ui.css says how, under
 * [data-tint]. Step by step from here, as not every browser hands a
 * transition of one colour on to those made of it.
 */
export function setTint(colour: [number, number, number] | null) {
	if (!colour && !shown.share && !moving) return
	const lab = colour ? rgbToLab(...colour) : shown.lab
	moving?.stop()
	// Out of black it has no other colour to come from
	const from = { lab: shown.share ? shown.lab : lab, share: shown.share }
	const to = colour ? 1 : 0
	const go = (at: number) => {
		shown = { lab: lab.map((v, i) => from.lab[i] + (v - from.lab[i]) * at) as Lab, share: from.share + (to - from.share) * at }
		write()
	}
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return go(1)
	moving = animate(0, 1, { duration: 0.6, ease: "easeInOut", onUpdate: go })
}
