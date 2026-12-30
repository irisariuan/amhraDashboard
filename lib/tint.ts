import { type Lab, labToRgb, rgbToLab } from "@/lib/oklab"

/**
 * The colour that the dashboard's controls have instead of Amhra's own: that
 * of the cover, while the player shows it. Its hue and how colourful it is count, not how light it
 * is: each control stays as light or dark as it was, and so as readable.
 */
let tint: { hue: number; chroma: number } | null = null

/** With this much colour, what is tinted is as colourful as it was */
const FULL = 0.12
/** How far (radians) the colours of a gradient stay apart, for it to still be one */
const APART = 0.25

/** One of Amhra's colours, in the tint if there is one */
export function tinted([l, a, b]: Lab): Lab {
	if (!tint) return [l, a, b]
	const hue = tint.hue + APART * Math.sin(Math.atan2(b, a))
	const chroma = Math.hypot(a, b) * Math.min(tint.chroma / FULL, 1)
	return [l, chroma * Math.cos(hue), chroma * Math.sin(hue)]
}

/** The four lights of a button's glow (--amhra-glow-a to -d in app/amhra-ui.css) */
const LIGHTS: Record<string, Lab> = { a: [0.55, -0.02, -0.2], b: [0.66, 0.12, 0.12], c: [0.75, -0.06, -0.09], d: [0.62, 0.13, -0.18] }

/** `null` for Amhra's own. The rest of it is in app/amhra-ui.css, under [data-tint] */
export function setTint(colour: [number, number, number] | null) {
	const root = document.documentElement
	const [, a, b] = colour ? rgbToLab(...colour) : [0, 0, 0]
	tint = colour && { hue: Math.atan2(b, a), chroma: Math.hypot(a, b) }
	const set = (name: string, value: string | null) => root.style.setProperty(name, value)
	set("--amhra-tint", colour && `rgb(${colour.join(" ")})`)
	for (const [name, light] of Object.entries(LIGHTS)) set(`--amhra-glow-${name}`, colour && labToRgb(tinted(light)).join(" "))
	if (colour) root.dataset.tint = colour.join(" ")
	else delete root.dataset.tint
}
