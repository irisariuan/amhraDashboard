import { animate, motionValue, type MotionValue } from "framer-motion"
import { SPRING } from "@/components/shared/slide-highlight"

/*
  The plus of a clicked icon button turns into a tick, and back a moment later.
  This is for Lucide's icons, whose click is all there is to it. A button that
  has to wait for the bot shows the tick itself once it went through (`useAdded`
  in icons.tsx).
*/

type Line = readonly [x1: number, y1: number, x2: number, y2: number]
interface Plus {
	plus: readonly [Line, Line]
	tick: readonly [Line, Line]
	/** Which parts of the icon are the plus */
	parts: string
}
const PLUSES: Record<string, Plus> = {
	".lucide-plus": {
		plus: [[5, 12, 19, 12], [12, 19, 12, 5]],
		tick: [[4, 12, 9, 17], [9, 17, 20, 6]],
		parts: "path",
	},
	".lucide-user-plus": {
		plus: [[16, 11, 22, 11], [19, 14, 19, 8]],
		tick: [[16, 11, 18, 13], [18, 13, 22, 9]],
		parts: "line",
	},
}
const ENDS = ["x1", "y1", "x2", "y2"] as const
/** How long (ms) the tick stays */
export const TICKED = 1600
const SVG = "http://www.w3.org/2000/svg"

interface Shown {
	way: MotionValue<number>
	timer?: ReturnType<typeof setTimeout>
	end: () => void
}
const shown = new WeakMap<Element, Shown>()

function start(icon: SVGElement, { plus, tick, parts }: Plus): Shown {
	const own = Array.from(icon.querySelectorAll<SVGElement>(parts))
	const drawn = document.createElementNS(SVG, "g")
	// The tick stands upright, whatever the plus does under the mouse
	drawn.setAttribute("style", "rotate: none; scale: none; transform: none; transition: none")
	const lines = plus.map(() => drawn.appendChild(document.createElementNS(SVG, "line")))
	const way = motionValue(0)
	const draw = (now: number) => {
		lines.forEach((line, i) => ENDS.forEach((end, j) => line.setAttribute(end, String(plus[i][j] + (tick[i][j] - plus[i][j]) * now))))
	}
	draw(0)
	way.on("change", draw)
	for (const part of own) part.style.visibility = "hidden"
	icon.append(drawn)
	return {
		way,
		end() {
			drawn.remove()
			for (const part of own) part.style.removeProperty("visibility")
		},
	}
}

/** Turns the plus in a clicked icon button into a tick for a moment */
export function tickPlus(button: Element) {
	const spring = matchMedia("(prefers-reduced-motion: reduce)").matches ? { duration: 0 } : SPRING
	for (const [selector, plus] of Object.entries(PLUSES)) {
		for (const icon of button.querySelectorAll<SVGElement>(selector)) {
			const now = shown.get(icon) ?? start(icon, plus)
			shown.set(icon, now)
			clearTimeout(now.timer)
			animate(now.way, 1, spring)
			now.timer = setTimeout(() => {
				animate(now.way, 0, {
					...spring,
					onComplete: () => {
						shown.delete(icon)
						now.end()
					},
				})
			}, TICKED)
		}
	}
}
