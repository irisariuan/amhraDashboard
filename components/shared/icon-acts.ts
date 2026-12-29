import { animate, motionValue, type MotionValue } from "framer-motion"
import { ARROWS } from "@/components/shared/arrow-flight"
import { CROSSES } from "@/components/shared/cross-burst"
import { FINE } from "@/components/shared/slide-highlight"

/*
  What a clicked icon does, apart from arrows and crosses. This only counts how
  far along it is, `--go` from 0 to 1 on the icon; what moves is in
  app/amhra-ui.css, "Icon buttons", "On a click". 1 looks like 0, so another
  click on the way adds a round to the one it is on.
*/

const ICONS = ".lucide, [data-icon]"
const OTHERS = `${ARROWS}, ${CROSSES}, [data-turns]`
/** These go round beside words as well */
const LOOPS = ".lucide-refresh-cw, .lucide-rotate-cw, .lucide-rotate-ccw, [data-icon=loop]"
const ACT = { type: "spring", stiffness: 110, damping: 17, ...FINE } as const

const acts = new WeakMap<Element, { rounds: MotionValue<number>; goal: number }>()

/** Lets the icons in a clicked button do their thing */
export function actIcons(button: Element) {
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
	const icons = Array.from(button.querySelectorAll<SVGElement>(button.matches(".amhra-icon-button") ? ICONS : LOOPS)).filter((icon) => !icon.matches(OTHERS))
	if (!icons.length) return
	requestAnimationFrame(() => {
		if (button.getAttribute("aria-busy") === "true") return
		for (const icon of icons) if (icon.isConnected) act(icon)
	})
}

function act(icon: SVGElement) {
	let known = acts.get(icon)
	if (!known) {
		const rounds = motionValue(0)
		const loop = icon.matches("[data-icon=loop]")
		rounds.on("change", (now) => {
			const go = now - Math.floor(now)
			if (loop) runRound(icon, go)
			else icon.style.setProperty("--go", String(go))
		})
		known = { rounds, goal: 0 }
		acts.set(icon, known)
	}
	const goal = ++known.goal
	animate(known.rounds, goal, {
		...ACT,
		onComplete: () => {
			if (acts.get(icon)?.goal !== goal) return
			acts.delete(icon)
			if (icon.matches("[data-icon=loop]")) runRound(icon, 0)
			else icon.style.removeProperty("--go")
		},
	})
}

// The two arrows of the loop icon, which lie on a track with round ends
const [LEFT, RIGHT, TOP, BOTTOM, ROUND] = [5.5, 9.5, 3.5, 11.5, 4]
const STRAIGHT = RIGHT - LEFT
const BEND = Math.PI * ROUND
const TRACK = 2 * (STRAIGHT + BEND)
// From the middle of one end up to the tip of the arrow, 1 from the edge
const LENGTH = BEND / 2 + RIGHT - 1
const POINTS = 18

type Point = readonly [x: number, y: number]

/** A place on the track, from the middle of the right end on, against the clock */
function onTrack(at: number): Point {
	let left = ((at % TRACK) + TRACK) % TRACK
	const bend = (x: number, from: number, by: number): Point => [x + ROUND * Math.cos(from + by / ROUND), (TOP + BOTTOM) / 2 - ROUND * Math.sin(from + by / ROUND)]
	if (left < BEND / 2) return bend(RIGHT, 0, left)
	left -= BEND / 2
	if (left < STRAIGHT) return [RIGHT - left, TOP]
	left -= STRAIGHT
	if (left < BEND) return bend(LEFT, Math.PI / 2, left)
	left -= BEND
	if (left < STRAIGHT) return [LEFT + left, BOTTOM]
	return bend(RIGHT, -Math.PI / 2, left - STRAIGHT)
}
/** At rest its front goes straight on, out of the bend */
const atRest = (at: number): Point => (at < BEND / 2 ? onTrack(at) : [RIGHT - (at - BEND / 2), TOP])

const round = (value: number) => Number(value.toFixed(2))

/** Both arrows of the loop icon, `go` of a round further on */
export function loopArrows(go: number): string[] {
	// How much they are on the track, rather than as they rest
	const on = Math.min(Math.sin(Math.PI * go) * 3, 1)
	return [false, true].map((second) => {
		const line = Array.from({ length: POINTS }, (_, i): Point => {
			const at = (LENGTH * i) / (POINTS - 1)
			const [rx, ry] = atRest(at)
			const [tx, ty] = onTrack(at + go * TRACK)
			const [x, y] = [rx + (tx - rx) * on, ry + (ty - ry) * on]
			// The other one is the same, turned half round
			return second ? [15 - x, 15 - y] : [x, y]
		})
		const [tip, before] = [line[POINTS - 1], line[POINTS - 2]]
		const ahead = Math.atan2(tip[1] - before[1], tip[0] - before[0])
		const wing = (turn: number) => `${round(tip[0] - 2.83 * Math.cos(ahead + turn))} ${round(tip[1] - 2.83 * Math.sin(ahead + turn))}`
		return `M${line.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}M${wing(Math.PI / 4)}L${round(tip[0])} ${round(tip[1])}L${wing(-Math.PI / 4)}`
	})
}

function runRound(icon: Element, go: number) {
	const paths = icon.querySelectorAll("path")
	loopArrows(go).forEach((d, i) => paths[i]?.setAttribute("d", d))
}
