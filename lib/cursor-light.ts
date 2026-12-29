import { watchPointer } from "./pointer-place"

/** How far (px) the cursor lights a picture or glow up, as it does the meshes (components/shared/mesh-canvas.tsx) */
const REACH = 190

/** For what is lit near the cursor: only there it shows, softly, as strong as the light is */
export const NEAR_CURSOR = mask("transparent")
/** For what covers something that is lit: near the cursor it lets more of that through */
export const BUT_NEAR_CURSOR = mask("#000", "rgb(0 0 0 / calc(1 - 0.6 * var(--light, 0)))")

function mask(away: string, near = "rgb(0 0 0 / var(--light, 0))") {
	const image = `radial-gradient(circle ${REACH}px at var(--light-x, 0) var(--light-y, 0), ${near}, ${away})`
	return { maskImage: image, WebkitMaskImage: image }
}

/**
 * Tells an element where the cursor, or a finger that is down, is in it (--light-x
 * and -y), a little behind, and how strong its light is (--light, 0 to 1).
 */
export function followLight(el: HTMLElement) {
	const cursor = { x: 0, y: 0, on: 0 }
	const light = { x: 0, y: 0, power: 0 }
	let frame = 0
	function step() {
		frame = 0
		light.x += (cursor.x - light.x) * 0.25
		light.y += (cursor.y - light.y) * 0.25
		light.power += (cursor.on - light.power) * 0.12
		const near = Math.abs(cursor.x - light.x) + Math.abs(cursor.y - light.y) < 0.5 && Math.abs(cursor.on - light.power) < 0.01
		if (near) Object.assign(light, { x: cursor.x, y: cursor.y, power: cursor.on })
		const { left, top } = el.getBoundingClientRect()
		el.style.setProperty("--light-x", `${(light.x - left).toFixed(1)}px`)
		el.style.setProperty("--light-y", `${(light.y - top).toFixed(1)}px`)
		el.style.setProperty("--light", light.power.toFixed(3))
		if (!near) wake()
	}
	const wake = () => void (frame ||= requestAnimationFrame(step))
	const unwatch = watchPointer(place => {
		cursor.on = place ? 1 : 0
		if (place) {
			cursor.x = place.x
			cursor.y = place.y
			// It comes up where the cursor is, not from where it was last
			if (light.power < 0.02) Object.assign(light, { x: place.x, y: place.y })
		}
		wake()
	})
	// What it lights moves under it
	const scroll = () => cursor.on && wake()
	window.addEventListener("scroll", scroll, { passive: true, capture: true })
	return () => {
		unwatch()
		cancelAnimationFrame(frame)
		window.removeEventListener("scroll", scroll, { capture: true })
	}
}
