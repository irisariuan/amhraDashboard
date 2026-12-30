"use client"
import { type AnimationPlaybackControls, animate, type Transition } from "framer-motion"
import { Component, type ReactNode, type RefObject } from "react"
import { runOf } from "./marquee"

interface Props {
	/** The element with the words, which has to be a block for it to move */
	of: RefObject<HTMLElement | null>
	/** Words move only as this changes, along with their looks */
	when: unknown
	/** The words themselves: other ones come in as the old ones blur away, also on the way */
	words?: string | null
	/** Other words do not move: they come in at their new place. For those that would cross others on their way */
	stays?: boolean
	transition: Transition
	children: ReactNode
}

interface Look {
	left: number
	top: number
	/** As it looks, so also halfway through a move */
	size: number
}

/** The words before a change: where they were, and a copy of them if others come */
interface Before {
	look: Look | null
	copy: HTMLElement | null
	box: DOMRect
	/** The others move */
	later: boolean
}

/** How words come and go (ms) */
const COME = 420
const GO = 300
/** Those that stay (`stays`) come once the others are nearly past them */
const LATER = 280
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches

function lookOf(el: HTMLElement): Look | null {
	const words = document.createRange()
	words.selectNodeContents(el)
	const line = words.getClientRects()[0]
	if (!line || !el.offsetWidth) return null
	return { left: line.left, top: line.top, size: parseFloat(getComputedStyle(el).fontSize) * (el.getBoundingClientRect().width / el.offsetWidth) }
}

/** A copy that looks the same wherever it is put, and is nothing but looks */
function copyOf(el: HTMLElement) {
	const copy = el.cloneNode(true) as HTMLElement
	// Rounded, it may be too narrow for the last word
	const width = el.offsetWidth + 1
	const { font, color, letterSpacing, textAlign, opacity, filter } = getComputedStyle(el)
	// Words that run stop where they are
	const line = copy.querySelector<HTMLElement>("[data-runs] > *")
	if (line) line.style.translate = `${runOf(el)?.at ?? 0}px`
	copy.inert = true
	copy.ariaHidden = "true"
	// For a box that changes its place to keep it where it is
	copy.dataset.leaving = ""
	copy.removeAttribute("title")
	Object.assign(copy.style, { font, color, letterSpacing, textAlign, opacity, filter, position: "absolute", margin: "0", width: `${width}px`, maxWidth: "none", transform: "", transition: "none", pointerEvents: "none" })
	return copy
}

/** With its own filter, such as a shadow, kept behind the blur */
const blurred = (filter: string, px: number) => `${filter === "none" ? "" : filter} blur(${px}px)`

/**
 * Moves words from their old place and size to the new ones. By the size of
 * the letters rather than of the box, as framer's `layout` does, which would
 * stretch them where the lines break differently. A class, since only one is told just before the
 * page changes.
 */
export class Morph extends Component<Props> {
	private move: AnimationPlaybackControls | null = null
	private coming: Animation | null = null

	getSnapshotBeforeUpdate(before: Props): Before | null {
		const el = this.props.of.current
		if (!el) return null
		const other = !!before.words && before.words !== this.props.words
		const later = other && !!this.props.stays && before.when !== this.props.when
		const moves = before.when !== this.props.when && !later
		const others = other && !still()
		if (!moves && !others) return null
		return { look: moves ? lookOf(el) : null, copy: others ? copyOf(el) : null, box: el.getBoundingClientRect(), later }
	}

	componentDidUpdate(_before: Props, _state: unknown, was: Before | null) {
		const el = this.props.of.current
		if (!el || !was) return
		if (was.look) this.go(el, was.look)
		if (was.copy) this.swap(el, was.copy, was)
	}

	private go(el: HTMLElement, was: Look) {
		this.move?.stop()
		el.style.transform = ""
		const now = still() ? null : lookOf(el)
		if (!now) return
		const box = el.getBoundingClientRect()
		el.style.transformOrigin = `${now.left - box.left}px ${now.top - box.top}px`
		const from = { x: was.left - now.left, y: was.top - now.top, scale: was.size / now.size }
		const draw = (left: number) => {
			el.style.transform = left ? `translate(${from.x * left}px, ${from.y * left}px) scale(${1 + (from.scale - 1) * left})` : ""
		}
		draw(1)
		this.move = animate(1, 0, { ...this.props.transition, restDelta: 5e-4, restSpeed: 5e-3, onUpdate: draw, onComplete: () => draw(0) } as Transition)
	}

	private swap(el: HTMLElement, copy: HTMLElement, { box, later }: Before) {
		const place = el.offsetParent
		if (!place) return
		this.coming?.cancel()
		const { left, top } = place.getBoundingClientRect()
		Object.assign(copy.style, { left: `${box.left - left}px`, top: `${box.top - top}px` })
		place.append(copy)
		const { filter, opacity } = copy.style
		const going = copy.animate({ opacity: [Number(opacity), 0], filter: [blurred(filter, 0), blurred(filter, 10)], translate: ["0 0", "0 -0.4em"] }, { duration: GO, easing: "ease-in", fill: "forwards" })
		going.onfinish = going.oncancel = () => copy.remove()
		const own = getComputedStyle(el).filter
		this.coming = el.animate({ opacity: [0, 1], filter: [blurred(own, 10), blurred(own, 0)], translate: ["0 0.4em", "0 0"] }, { duration: COME, delay: later ? LATER : GO / 3, easing: "ease-out", fill: "backwards" })
	}

	componentWillUnmount() {
		this.move?.stop()
	}

	render() {
		return this.props.children
	}
}
