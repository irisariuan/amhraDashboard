"use client"
import { useEffect } from "react"

// How far (px) the cursor lights a border up, as in app/amhra-ui.css
const REACH = 150
const EDGES = ".amhra-ring, .amhra-edge-focus"
const AT = ["--amhra-at-x", "--amhra-at-y", "--amhra-lit"]
const NEAR = ["--amhra-near-x", "--amhra-near-y"]

/**
 * Tells every colourful border near the cursor, or a finger that is down,
 * where that is, so that its colours are brighter and more vivid there. The
 * button under the mouse also hears it as --amhra-near-x and -y from -1 to 1,
 * so that its colourful shadow (.amhra-ring-flow) is brighter on that side.
 */
export function EdgeGlow() {
	useEffect(() => {
		const cursor = { x: 0, y: 0, on: false }
		let lit = 0
		let frame = 0
		let near = new Set<HTMLElement>()
		let button: HTMLElement | null = null
		const drop = (el: HTMLElement | null, names: string[]) => names.forEach((name) => el?.style.removeProperty(name))

		function light() {
			frame = 0
			lit += ((cursor.on ? 1 : 0) - lit) * 0.25
			if (Math.abs((cursor.on ? 1 : 0) - lit) < 0.01) lit = cursor.on ? 1 : 0
			// All read first, then all written, so the page is laid out once
			const found: [HTMLElement, number, number][] = []
			if (lit)
				for (const el of document.querySelectorAll<HTMLElement>(EDGES)) {
					const { left, top, right, bottom } = el.getBoundingClientRect()
					const off = Math.hypot(Math.max(left - cursor.x, cursor.x - right, 0), Math.max(top - cursor.y, cursor.y - bottom, 0))
					if (off < REACH && right > left) found.push([el, cursor.x - left, cursor.y - top])
				}
			const now = new Set(found.map(([el]) => el))
			for (const el of near) if (!now.has(el)) drop(el, AT)
			near = now
			for (const [el, x, y] of found) {
				el.style.setProperty(AT[0], `${Math.round(x)}px`)
				el.style.setProperty(AT[1], `${Math.round(y)}px`)
				el.style.setProperty(AT[2], lit.toFixed(2))
			}
			if (lit !== (cursor.on ? 1 : 0)) wake()
		}
		const wake = () => void (frame ||= requestAnimationFrame(light))

		const move = (event: PointerEvent) => {
			Object.assign(cursor, { x: event.clientX, y: event.clientY, on: true })
			wake()
			if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return
			const over = event.target.closest<HTMLElement>(".amhra-ring-flow")
			if (over !== button) drop(button, NEAR)
			button = over
			if (!button) return
			const box = button.getBoundingClientRect()
			button.style.setProperty(NEAR[0], (((event.clientX - box.left) / box.width) * 2 - 1).toFixed(2))
			button.style.setProperty(NEAR[1], (((event.clientY - box.top) / box.height) * 2 - 1).toFixed(2))
		}
		const leave = () => {
			cursor.on = false
			wake()
		}
		const lift = (event: PointerEvent) => event.pointerType !== "mouse" && leave()
		const scroll = () => cursor.on && wake()
		const passive = { passive: true, capture: true }
		window.addEventListener("pointermove", move, passive)
		window.addEventListener("pointerdown", move, passive)
		window.addEventListener("pointerup", lift, passive)
		window.addEventListener("pointercancel", lift, passive)
		window.addEventListener("scroll", scroll, passive)
		document.documentElement.addEventListener("pointerleave", leave)
		return () => {
			cancelAnimationFrame(frame)
			window.removeEventListener("pointermove", move, passive)
			window.removeEventListener("pointerdown", move, passive)
			window.removeEventListener("pointerup", lift, passive)
			window.removeEventListener("pointercancel", lift, passive)
			window.removeEventListener("scroll", scroll, passive)
			document.documentElement.removeEventListener("pointerleave", leave)
			near.forEach((el) => drop(el, AT))
			drop(button, NEAR)
		}
	}, [])
	return null
}
