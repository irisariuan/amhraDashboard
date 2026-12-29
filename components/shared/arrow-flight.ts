import { animate, motionValue, type MotionValue } from "framer-motion"
import { runArrow } from "@/components/shared/arrow-run"
import { smear } from "@/components/shared/motion-blur"
import { FINE } from "@/components/shared/slide-highlight"

/*
  A clicked arrow or chevron flies off its button the way it points, and comes
  back in from the other side. Another click on the way adds a round to the one
  it is on. Those of back, undo and disconnect run along their own line instead
  (arrow-run.ts).
*/

/** Which way each arrow points: right and down count up */
const WAYS: [icons: string, x: number, y: number][] = [
	[".lucide-chevron-right, .lucide-arrow-right, .lucide-fast-forward, .lucide-skip-forward, .lucide-log-out, .lucide-redo-2, [data-icon=next], [data-icon=exit]", 1, 0],
	[".lucide-chevron-left, .lucide-arrow-left, .lucide-undo-2, [data-icon=undo]", -1, 0],
	[".lucide-chevron-up, .lucide-arrow-up", 0, -1],
	[".lucide-chevron-down, .lucide-arrow-down, .lucide-download", 0, 1],
	[".lucide-external-link, .lucide-square-arrow-out-up-right, [data-icon=external]", 1, -1],
]
/** Every icon that flies */
export const ARROWS = WAYS.map(([icons]) => icons).join(", ")
/** Those that turn over to show what is open, or which way a table is sorted, only do that */
const TURNS = "[data-turns]"

// Slower than the other springs, or it would be gone and back before it is seen
const FLIGHT = { type: "spring", stiffness: 170, damping: 23, ...FINE } as const
// Of the way in one frame, how much blurs together (motion-blur.tsx)
const SHUTTER = 0.26
// Room (px) around an icon beside words, which it may not fly over
const ROOM = 4
// Past the edge (px), so that its blur is gone as well
const PAST = 4

const flights = new WeakMap<Element, { rounds: MotionValue<number>; goal: number }>()

/** Around the icon as it lies: how far (px) it is to each edge that cuts it off */
export function roomOf(icon: SVGElement, button: Element) {
	const { width, height } = getComputedStyle(icon)
	const [w, h] = [parseFloat(width), parseFloat(height)]
	if (!button.matches(".amhra-icon-button")) return { w, h, top: ROOM, right: ROOM, bottom: ROOM, left: ROOM, round: "0px" }
	// By its middle, as it is drawn smaller while pressed
	const a = icon.getBoundingClientRect()
	const b = button.getBoundingClientRect()
	const [x, y] = [a.left + a.width / 2, a.top + a.height / 2]
	return {
		w,
		h,
		top: y - h / 2 - b.top - 1,
		right: b.right - x - w / 2 - 1,
		bottom: b.bottom - y - h / 2 - 1,
		left: x - w / 2 - b.left - 1,
		round: getComputedStyle(button).borderRadius,
	}
}

function fly(icon: SVGElement, button: Element, toX: number, toY: number) {
	let flight = flights.get(icon)
	if (!flight) {
		const room = roomOf(icon, button)
		const rounds = motionValue(0)
		// From its place to just past the edge ahead, and from the one behind back to its place
		const far = (ahead: boolean) => ({
			x: toX && (toX > 0 === ahead ? room.right : room.left) + room.w + PAST,
			y: toY && (toY > 0 === ahead ? room.bottom : room.top) + room.h + PAST,
		})
		const [ahead, behind] = [far(true), far(false)]
		rounds.on("change", (now) => {
			// From -0.5, just past the edge behind, to 0.5, just past the one ahead
			const way = now - Math.round(now)
			const { x, y } = way > 0 ? ahead : behind
			const [dx, dy] = [way * 2 * x * toX, way * 2 * y * toY]
			const speed = (Math.abs(rounds.getVelocity()) * 2 * SHUTTER) / 60
			icon.style.translate = `${dx}px ${dy}px`
			icon.style.filter = smear(Math.min(speed * x, room.w * 0.35), Math.min(speed * y, room.h * 0.35), false)
			// What cuts it off stays where it is while the icon moves
			icon.style.clipPath = `inset(${-(room.top + dy)}px ${-(room.right - dx)}px ${-(room.bottom - dy)}px ${-(room.left + dx)}px round ${room.round})`
		})
		flight = { rounds, goal: 0 }
		flights.set(icon, flight)
	}
	const goal = ++flight.goal
	animate(flight.rounds, goal, {
		...FLIGHT,
		onComplete: () => {
			if (flights.get(icon)?.goal !== goal) return
			flights.delete(icon)
			for (const style of ["translate", "filter", "clip-path"]) icon.style.removeProperty(style)
		},
	})
}

/** Lets the arrows in a clicked button or link fly */
export function flyArrows(button: Element) {
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
	const found = WAYS.flatMap(([icons, x, y]) => Array.from(button.querySelectorAll<SVGElement>(icons), (icon) => ({ icon, x, y })))
	if (!found.length) return
	// By then it is known whether the button is busy: its icon makes way for the loader instead (icon-swap.tsx)
	requestAnimationFrame(() => {
		if (button.getAttribute("aria-busy") === "true") return
		for (const { icon, x, y } of found) if (icon.isConnected && !icon.closest(TURNS) && !runArrow(icon, button)) fly(icon, button, x, y)
	})
}
