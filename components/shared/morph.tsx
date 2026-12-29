"use client"
import { type AnimationPlaybackControls, animate, type Transition } from "framer-motion"
import { Component, type ReactNode, type RefObject } from "react"

interface Props {
	/** The element with the words, which has to be a block for it to move */
	of: RefObject<HTMLElement | null>
	/** Words move only as this changes, along with their looks */
	when: unknown
	transition: Transition
	children: ReactNode
}

interface Look {
	left: number
	top: number
	/** As it looks, so also halfway through a move */
	size: number
}

function lookOf(el: HTMLElement): Look | null {
	const words = document.createRange()
	words.selectNodeContents(el)
	const line = words.getClientRects()[0]
	if (!line || !el.offsetWidth) return null
	return { left: line.left, top: line.top, size: parseFloat(getComputedStyle(el).fontSize) * (el.getBoundingClientRect().width / el.offsetWidth) }
}

/**
 * Moves words from their old place and size to the new ones. By the size of
 * the letters rather than of the box, as framer's `layout` does, which would
 * stretch them where the lines break differently. A class, since only one is told just before the
 * page changes.
 */
export class Morph extends Component<Props> {
	private move: AnimationPlaybackControls | null = null

	getSnapshotBeforeUpdate(before: Props) {
		const el = this.props.of.current
		return el && before.when !== this.props.when ? lookOf(el) : null
	}

	componentDidUpdate(_before: Props, _state: unknown, was: Look | null) {
		const el = this.props.of.current
		if (!el || !was) return
		this.move?.stop()
		el.style.transform = ""
		const now = matchMedia("(prefers-reduced-motion: reduce)").matches ? null : lookOf(el)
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

	componentWillUnmount() {
		this.move?.stop()
	}

	render() {
		return this.props.children
	}
}
