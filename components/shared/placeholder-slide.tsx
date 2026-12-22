"use client"
import { useEffect } from "react"
import { useReducedMotion } from "framer-motion"

const INPUTS = "input[placeholder]"
// The words a drop-down shows while nothing is chosen
const WORDS = "[data-placeholder-text]"
// How fast it slides (px a second), and how long (ms) it rests at each end
const SPEED = 38
const REST = 1600
// Room (px) left after the last letter, clear of the fade
const TAIL = 10

let pen: CanvasRenderingContext2D | null = null

/** How far (px) a placeholder runs past the end of its field; 0 when it fits */
function overflow(el: HTMLElement): number {
	if (!(el instanceof HTMLInputElement)) return el.scrollWidth - el.clientWidth
	if (!el.placeholder || !el.clientWidth) return 0
	const style = getComputedStyle(el)
	pen ??= document.createElement("canvas").getContext("2d")
	if (!pen) return 0
	pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
	const room = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
	return pen.measureText(el.placeholder).width - room
}

/**
 * Lets placeholders that are too long for their field slide to their end and
 * back, so all of it can be read. Only the placeholder moves, never what is
 * typed or the caret. Put once on the page; it finds the fields by itself.
 */
export function PlaceholderSlide() {
	const reduce = useReducedMotion()
	useEffect(() => {
		// With less motion they end in "…" as usual
		if (reduce) return
		const running = new Map<HTMLElement, { by: number; run: Animation }>()
		const inView = new Set<HTMLElement>()

		function check(el: HTMLElement) {
			const empty = el instanceof HTMLInputElement ? el.value === "" : true
			const by = inView.has(el) && empty ? Math.max(Math.ceil(overflow(el)), 0) : 0
			const now = running.get(el)
			if ((now?.by ?? 0) === by) return
			now?.run.cancel()
			running.delete(el)
			el.toggleAttribute("data-placeholder-slides", by > 0)
			if (!by) return
			const way = ((by + TAIL) / SPEED) * 1000
			const whole = REST * 2 + way * 2
			const at = (ms: number) => ms / whole
			const start = { "--amhra-slide": "0px", "--amhra-slide-from": "0px" }
			const end = { "--amhra-slide": `${-by - TAIL}px`, "--amhra-slide-from": "14px" }
			const run = el.animate(
				[
					{ ...start, offset: 0 },
					{ ...start, offset: at(REST), easing: "ease-in-out" },
					{ ...end, offset: at(REST + way) },
					{ ...end, offset: at(REST * 2 + way), easing: "ease-in-out" },
					{ ...start, offset: 1 },
				],
				{ duration: whole, iterations: Infinity },
			)
			running.set(el, { by, run })
		}

		const sizes = new ResizeObserver(entries => entries.forEach(entry => check(entry.target as HTMLElement)))
		const views = new IntersectionObserver(entries => {
			for (const entry of entries) {
				const el = entry.target as HTMLElement
				if (entry.isIntersecting) inView.add(el)
				else inView.delete(el)
				check(el)
			}
		})
		const known = new Set<HTMLElement>()
		function look() {
			for (const el of known) {
				if (el.isConnected && el.matches(`${INPUTS}, ${WORDS}`)) continue
				known.delete(el)
				inView.delete(el)
				sizes.unobserve(el)
				views.unobserve(el)
				check(el)
			}
			for (const el of document.querySelectorAll<HTMLElement>(`${INPUTS}, ${WORDS}`)) {
				if (known.has(el)) continue
				known.add(el)
				sizes.observe(el)
				views.observe(el)
			}
		}
		// Once a frame at most, however much of the page changes
		let frame = 0
		const later = () => {
			frame ||= requestAnimationFrame(() => {
				frame = 0
				look()
				known.forEach(check)
			})
		}
		const changes = new MutationObserver(later)
		changes.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["placeholder"] })
		document.addEventListener("input", later)
		document.fonts?.ready.then(later)
		look()
		return () => {
			cancelAnimationFrame(frame)
			changes.disconnect()
			sizes.disconnect()
			views.disconnect()
			document.removeEventListener("input", later)
			for (const [el, { run }] of running) {
				run.cancel()
				el.removeAttribute("data-placeholder-slides")
			}
		}
	}, [reduce])
	return null
}
