import { animate, motionValue, type MotionValue } from "framer-motion"
import { roomOf } from "@/components/shared/arrow-flight"
import { FINE } from "@/components/shared/slide-highlight"

/*
  A clicked cross comes apart: its four sticks shoot into the four corners of
  the button, then a new cross grows from the middle. Another click on the way
  adds a round to the one it is on.
*/

export const CROSSES = ".lucide-x, [data-icon=x]"
// No swing: past its goal, the next round would begin
const BURST = { type: "spring", stiffness: 170, damping: 28, ...FINE } as const
// The end of a stick follows this much of the way behind, which draws it long while it is fast
const LAG = 0.22
const CORNERS = [
	[-1, -1],
	[1, -1],
	[1, 1],
	[-1, 1],
] as const

const bursts = new WeakMap<Element, { rounds: MotionValue<number>; goal: number; end: () => void }>()

function start(icon: SVGSVGElement, button: Element) {
	const room = roomOf(icon, button)
	const size = icon.viewBox.baseVal.width || 24
	const unit = size / room.w
	const middle = size / 2
	// Lucide's cross reaches 6 of 24 from the middle, Radix's 4 of 15
	const lucide = icon.matches(".lucide")
	const arm = lucide ? 6 : 3.9

	const drawn = document.createElementNS("http://www.w3.org/2000/svg", "g")
	// It takes no part in how the icon turns under the mouse
	drawn.setAttribute("style", "rotate: none; scale: none; transition: none")
	drawn.setAttribute("stroke", "currentColor")
	drawn.setAttribute("stroke-linecap", "round")
	if (!lucide) drawn.setAttribute("stroke-width", "1.15")
	const sticks = CORNERS.map(() => drawn.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "line")))
	const own = Array.from(icon.children) as SVGElement[]
	for (const part of own) part.style.visibility = "hidden"
	icon.append(drawn)
	icon.style.clipPath = `inset(${-room.top}px ${-room.right}px ${-room.bottom}px ${-room.left}px round ${room.round})`

	const rounds = motionValue(0)
	rounds.on("change", (now) => {
		const way = now - Math.floor(now)
		CORNERS.forEach(([x, y], i) => {
			let from = [0, 0]
			let to = [arm * x, arm * y]
			if (way < 0.5) {
				// Until its end, too, is past the corner
				const far = [(x > 0 ? room.right : room.left) * unit + arm + 2, (y > 0 ? room.bottom : room.top) * unit + arm + 2]
				const head = way * 2
				const tail = Math.max((head - LAG) / (1 - LAG), 0)
				from = [far[0] * tail * x, far[1] * tail * y]
				to = [(arm + far[0] * head) * x, (arm + far[1] * head) * y]
			} else {
				const grown = way * 2 - 1
				to = [arm * grown * x, arm * grown * y]
			}
			const at = { x1: from[0], y1: from[1], x2: to[0], y2: to[1] }
			for (const [name, value] of Object.entries(at)) sticks[i].setAttribute(name, String(middle + value))
		})
	})
	return {
		rounds,
		goal: 0,
		end() {
			drawn.remove()
			for (const part of own) part.style.removeProperty("visibility")
			icon.style.removeProperty("clip-path")
		},
	}
}

/** Lets the cross in a clicked icon button come apart */
export function burstCross(button: Element) {
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
	const icon = button.querySelector<SVGSVGElement>(CROSSES)
	if (!icon) return
	requestAnimationFrame(() => {
		if (!icon.isConnected || button.getAttribute("aria-busy") === "true") return
		const burst = bursts.get(icon) ?? start(icon, button)
		bursts.set(icon, burst)
		const goal = ++burst.goal
		animate(burst.rounds, goal, {
			...BURST,
			onComplete: () => {
				if (burst.goal !== goal) return
				bursts.delete(icon)
				burst.end()
			},
		})
	})
}
