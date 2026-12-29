import { animate, motionValue, type MotionValue } from "framer-motion"
import { roomOf } from "@/components/shared/arrow-flight"
import { FINE } from "@/components/shared/slide-highlight"

/*
  A clicked arrow with a line of its own to follow runs along it: round the bend
  for back and undo, out of the door for disconnect. It leaves the button at its
  tip, and the next one comes in behind it, tail last. Another click on the way
  sends one more.
*/

interface Line {
	/** From the tail to the tip, in the icon's own units */
	d: string
	/** How long the two lines of its tip are */
	wing: number
	/** What of the icon is the arrow. The rest stays, such as the door */
	arrow: string
}
const LINES: Record<string, Line> = {
	".lucide-undo-2": { d: "M11 20H14.5A5.5 5.5 0 0 0 20 14.5A5.5 5.5 0 0 0 14.5 9H4", wing: 7.07, arrow: "path" },
	".lucide-redo-2": { d: "M13 20H9.5A5.5 5.5 0 0 1 4 14.5A5.5 5.5 0 0 1 9.5 9H20", wing: 7.07, arrow: "path" },
	".lucide-log-out": { d: "M9 12H21", wing: 7.07, arrow: "path:nth-child(-n + 2)" },
	"[data-icon=undo]": { d: "M5 12.5H9A4 4 0 0 0 13 8.5A4 4 0 0 0 9 4.5H2.5", wing: 2.83, arrow: "path" },
	"[data-icon=exit]": { d: "M6.5 7.5H14.5", wing: 3.18, arrow: "[data-part=arrow]" },
}

const RUN = { type: "spring", stiffness: 95, damping: 18, ...FINE } as const
// Between two points of the line, in units
const STEP = 0.75
const SVG = "http://www.w3.org/2000/svg"

type Point = readonly [x: number, y: number]
const runs = new WeakMap<Element, { rounds: MotionValue<number>; goal: number; end: () => void }>()

function start(icon: SVGSVGElement, button: Element, { d, wing, arrow }: Line) {
	const line = document.createElementNS(SVG, "path")
	line.setAttribute("d", d)
	const length = line.getTotalLength()
	const at = (far: number): Point => {
		const { x, y } = line.getPointAtLength(far)
		return [x, y]
	}
	const [tail, tip] = [at(0), at(length)]
	const [first, last] = [at(0.1), at(length - 0.1)]
	// All of them start and end level, so these are 1 or -1
	const [inwards, outwards] = [Math.sign(first[0] - tail[0]), Math.sign(tip[0] - last[0])]
	/** Before its tail and past its tip, the way goes straight on */
	const along = (far: number): Point => (far < 0 ? [tail[0] + far * inwards, tail[1]] : far > length ? [tip[0] + (far - length) * outwards, tip[1]] : at(far))

	const room = roomOf(icon, button)
	const size = icon.viewBox.baseVal.width || 24
	const unit = size / room.w
	const [left, right] = [-room.left * unit, size + room.right * unit]
	// So far apart that one is out of sight while the other lies still
	const apart = length + Math.max(inwards > 0 ? tail[0] - left : right - tail[0], outwards > 0 ? right - tip[0] : tip[0] - left) + 3

	const own = Array.from(icon.querySelectorAll<SVGElement>(arrow))
	const drawn = document.createElementNS(SVG, "g")
	// It leans under the mouse just as the arrow it stands in for (app/amhra-ui.css)
	drawn.dataset.part = "arrow"
	const lines = [0, 1].map(() => drawn.appendChild(document.createElementNS(SVG, "path")))
	const looks = getComputedStyle(own[0])
	if (looks.stroke === "none") {
		drawn.setAttribute("stroke", "currentColor")
		drawn.setAttribute("stroke-linecap", "round")
		drawn.setAttribute("stroke-linejoin", "round")
	}
	drawn.setAttribute("fill", "none")
	for (const part of own) part.style.visibility = "hidden"
	icon.append(drawn)
	icon.style.clipPath = `inset(${-room.top}px ${-room.right}px ${-room.bottom}px ${-room.left}px round ${room.round})`

	const shape = (from: number) => {
		const count = Math.ceil(length / STEP)
		const points = Array.from({ length: count + 1 }, (_, i) => along(from + (length * i) / count))
		const end = points[count]
		const before = along(from + length - 0.2)
		const ahead = Math.atan2(end[1] - before[1], end[0] - before[0])
		const side = (turn: number) => `${end[0] - wing * Math.cos(ahead + turn)} ${end[1] - wing * Math.sin(ahead + turn)}`
		return `M${points.map((point) => point.join(" ")).join("L")}M${side(Math.PI / 4)}L${end.join(" ")}L${side(-Math.PI / 4)}`
	}
	const rounds = motionValue(0)
	rounds.on("change", (now) => {
		const way = (now - Math.floor(now)) * apart
		lines[0].setAttribute("d", shape(way))
		lines[1].setAttribute("d", shape(way - apart))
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

/** Lets the arrow of an icon run along its line, if it has one. False if not */
export function runArrow(icon: SVGElement, button: Element): boolean {
	const known = Object.keys(LINES).find((selector) => icon.matches(selector))
	if (!known) return false
	const run = runs.get(icon) ?? start(icon as SVGSVGElement, button, LINES[known])
	runs.set(icon, run)
	const goal = ++run.goal
	animate(run.rounds, goal, {
		...RUN,
		onComplete: () => {
			if (run.goal !== goal) return
			runs.delete(icon)
			run.end()
		},
	})
	return true
}
