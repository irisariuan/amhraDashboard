import { canvasPath, restingShape, shapeAt, shownBy, SPAN } from "@/components/shared/loader-shape"

/*
  Flying through the loading icon. From whatever shape it has at that moment it
  opens into Amhra's logo and grows from a point in the empty middle, faster
  and faster, until its lines have passed the edges of the box that cuts it
  off. Backwards, it comes in from there and settles at its size.

  Drawn on a canvas, as its shape stays sharp at any size that way. The motion
  blur is each frame drawn a few times between where the icon was and where it
  is, with the results averaged: no blur filters, which are slow in Safari.
*/

// The point in the logo's empty middle it is flown through, and the room around it
const HOLE = { x: 0, y: 34 }
const ROOM = 22
// Part of the way in which the shape opens into the logo
const OPEN = 0.34
// Part of the way in which the shadow under the icon fades
const SHADOW = 0.3
// How often each frame is drawn for its blur, and how long (s) the blur's shutter is open
const LAYERS = 9
const SHUTTER = 0.022
// The most pixels a canvas gets; past that it is drawn coarser
const PIXELS = 1.2e6

/** How far through each icon is flown right now, for an end that comes before the start is over */
const reached = new WeakMap<Element, number>()
export const flownTo = (icon: Element) => reached.get(icon) ?? 0

/**
 * Sets up a flight in `place`, which cuts it off. `at` is where the icon lies in it.
 * Returns what draws it: 0 is the icon at its size, 1 is past the edges.
 */
export function iconFlight(place: HTMLElement, icon: HTMLElement, at: { x: number; y: number; size: number }, seconds: number) {
	const width = place.clientWidth
	const height = place.clientHeight
	const canvas = document.createElement("canvas")
	const pen = canvas.getContext("2d")
	const fine = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXELS / Math.max(width * height, 1)))
	canvas.width = Math.ceil(width * fine)
	canvas.height = Math.ceil(height * fine)
	Object.assign(canvas.style, { position: "absolute", left: "0", top: "0", width: `${width}px`, height: `${height}px`, pointerEvents: "none" })
	place.append(canvas)

	const unit = at.size / SPAN
	const x = at.x + HOLE.x * unit
	const y = at.y + HOLE.y * unit
	const farthest = Math.hypot(Math.max(x, width - x), Math.max(y, height - y))
	// Grows by the same share each moment, as things do when flown towards
	const whole = Math.log(Math.max(farthest / (ROOM * unit), 1.5)) + 0.15
	const sizeAt = (way: number) => Math.exp(whole * Math.max(way, 0) ** 1.5)
	// White on a loading box, otherwise in the colours the icon has
	const colours = icon.querySelector("canvas")
	const loader = icon.querySelector("[data-loader]")

	/** The icon's own way round to the logo, which each round starts and ends with, only faster */
	function shapeNow(way: number) {
		const { shape, since } = (loader && shownBy(loader)) ?? { shape: restingShape(), since: 0 }
		const now = ((performance.now() - since) / 1000 / shape.seconds) % 1
		const open = Math.min(Math.max(way / OPEN, 0), 1)
		// On to the end of the round, or back when it has only just begun
		const to = now < 0.3 ? 0 : 1
		const at = now + (to - now) * open * open * (3 - 2 * open)
		return canvasPath(at >= 1 ? shape.frames[0] : shapeAt(shape, at * shape.seconds), shape.lines)
	}

	return {
		paint(way: number) {
			reached.set(icon, way)
			if (!pen) return
			icon.style.opacity = way > 0 ? "0" : ""
			pen.setTransform(1, 0, 0, 1, 0, 0)
			pen.globalCompositeOperation = "source-over"
			pen.globalAlpha = 1
			pen.clearRect(0, 0, canvas.width, canvas.height)
			if (way <= 0 || way >= 1) return
			const shape = shapeNow(way)
			const draw = (size: number, shape: Path2D) => {
				const scale = size * unit * fine
				pen.setTransform(scale, 0, 0, scale, x * fine - HOLE.x * scale, y * fine - HOLE.y * scale)
				pen.fill(shape)
			}
			const now = sizeAt(way)
			const start = way - SHUTTER / seconds
			const before = sizeAt(start)
			if (!colours && way < SHADOW) {
				// The shadow the white icon has (spinner.tsx), alone: the icon itself is cut out again
				pen.shadowColor = `rgb(0 0 0 / ${0.55 * (1 - way / SHADOW)})`
				pen.shadowBlur = 16 * fine
				pen.shadowOffsetY = 3 * fine
				draw(now, shape)
				pen.shadowColor = "transparent"
				pen.globalCompositeOperation = "destination-out"
				draw(now, shape)
			}
			// Adding up layers of a share each gives their average
			pen.globalCompositeOperation = "lighter"
			pen.globalAlpha = 1 / LAYERS
			pen.fillStyle = "#fff"
			for (let i = 0; i < LAYERS; i++) {
				const part = i / (LAYERS - 1)
				// While it opens, its turning blurs as well
				draw(before + (now - before) * part, start < OPEN ? shapeNow(start + (way - start) * part) : shape)
			}
			if (!colours) return
			pen.setTransform(1, 0, 0, 1, 0, 0)
			pen.globalAlpha = 1
			pen.globalCompositeOperation = "source-in"
			pen.drawImage(colours, 0, 0, canvas.width, canvas.height)
		},
		/** `goesOn` when another flight has taken over the icon */
		remove(goesOn = false) {
			canvas.remove()
			if (goesOn) return
			reached.delete(icon)
			icon.style.opacity = ""
		},
	}
}
