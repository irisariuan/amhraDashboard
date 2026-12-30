import { useEffect, type RefObject } from "react"

/*
  On a phone the page itself scrolls, not a part of it: only then does Safari
  show it behind its own bar, and make that bar small. The dashboard's header
  and playback bar stay on screen over it, so less of the page is free.
*/

/** Tells the styles how high one of the bars, or what stands above the player, is: as `name` on the root */
export function useBarHeight(bar: RefObject<HTMLElement | null>, name: "--page-top" | "--playback-bar" | "--above-player") {
	useEffect(() => {
		const root = document.documentElement
		const sizes = new ResizeObserver(() => root.style.setProperty(name, `${bar.current?.offsetHeight ?? 0}px`))
		sizes.observe(bar.current!)
		return () => {
			sizes.disconnect()
			root.style.removeProperty(name)
		}
	}, [bar, name])
}

/** What is left of `box` between the bars that lie over the page, for `el` in a view that scrolls below them */
export function betweenBars(el: Element | null, box: { top: number; bottom: number }) {
	let { top, bottom } = box
	if (el?.closest("[data-view]"))
		for (const bar of document.querySelectorAll<HTMLElement>("[data-page-bar]")) {
			if (getComputedStyle(bar).position !== "sticky") continue
			const lies = bar.getBoundingClientRect()
			if (bar.dataset.pageBar === "top") top = Math.max(top, lies.bottom)
			else bottom = Math.min(bottom, lies.top)
		}
	return { top, bottom }
}
