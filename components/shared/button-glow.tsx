"use client"
import { useEffect } from "react"

/**
 * Tells the button under the mouse where the mouse is in it, as
 * --amhra-near-x and -y from -1 to 1, so that its colourful shadow
 * (.amhra-ring-flow) is brighter on that side.
 */
export function ButtonGlow() {
	useEffect(() => {
		let last: HTMLElement | null = null
		const clear = () => {
			last?.style.removeProperty("--amhra-near-x")
			last?.style.removeProperty("--amhra-near-y")
		}
		const move = (event: PointerEvent) => {
			if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return
			const button = event.target.closest<HTMLElement>(".amhra-ring-flow")
			if (button !== last) clear()
			last = button
			if (!button) return
			const box = button.getBoundingClientRect()
			button.style.setProperty("--amhra-near-x", (((event.clientX - box.left) / box.width) * 2 - 1).toFixed(2))
			button.style.setProperty("--amhra-near-y", (((event.clientY - box.top) / box.height) * 2 - 1).toFixed(2))
		}
		window.addEventListener("pointermove", move, { passive: true })
		return () => {
			window.removeEventListener("pointermove", move)
			clear()
		}
	}, [])
	return null
}
