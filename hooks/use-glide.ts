import { type RefObject, useLayoutEffect } from "react"

/** How it settles: --amhra-spring is for what bounces, this only moves over */
const HOW = { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }

/** Moves it to where it is now from where it was before, that many px below. From where it is seen just now, if it was still on its way */
export function glide(el: HTMLElement, jump: number, before?: Animation) {
	if (!jump || matchMedia("(prefers-reduced-motion: reduce)").matches) return before
	const at = parseFloat(getComputedStyle(el).translate.split(" ")[1]) || 0
	before?.cancel()
	return el.animate({ translate: [`0 ${at + jump}px`, "0 0"] }, HOW)
}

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
			move = glide(el, jump, move)
		})
		for (const box of [el, el.parentElement]) resized.observe(box)
		return () => {
			resized.disconnect()
			move?.cancel()
		}
	}, [part])
}
