import { type RefObject, useLayoutEffect } from "react"

/** How it settles: --amhra-spring is for what bounces, this only moves over */
const HOW = { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }

/** Lets a part of the page glide along as what is above it gets longer or shorter, where it would jump */
export function useGlide(part: RefObject<HTMLElement | null>) {
	useLayoutEffect(() => {
		const el = part.current
		if (!el?.parentElement) return
		let top = el.offsetTop
		let move: Animation | undefined
		// Told before the page is painted
		const resized = new ResizeObserver(() => {
			const jump = top - el.offsetTop
			top = el.offsetTop
			if (!jump || matchMedia("(prefers-reduced-motion: reduce)").matches) return
			// From where it is seen just now, if it was still on its way
			const at = parseFloat(getComputedStyle(el).translate.split(" ")[1]) || 0
			move?.cancel()
			move = el.animate({ translate: [`0 ${at + jump}px`, "0 0"] }, HOW)
		})
		for (const box of [el, el.parentElement]) resized.observe(box)
		return () => {
			resized.disconnect()
			move?.cancel()
		}
	}, [part])
}
