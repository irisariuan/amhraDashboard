import { animate } from "framer-motion"
import { useLayoutEffect, type RefObject } from "react"

/*
  How loading ends: the colours run from the middle out to the border of the
  box, which cuts them off, while the loading icon swells a little and zooms
  away. What was loaded shows through the opening middle.

  The loading box is gone from React by then, so its own element plays this
  once more on a layer above the page, and is thrown away after.
*/

const clamp = (n: number) => Math.min(Math.max(n, 0), 1)
export const part = (at: number, from: number, to: number) => clamp((at - from) / (to - from))

/** A mask with a hole in the middle, open up to `edge` percent of the way to the corners */
export const cutAt = (edge: number) => `radial-gradient(ellipse farthest-corner, transparent ${edge - 45}%, #000 ${edge}%)`

/** The box around `el` that cuts off what sticks out: the nearest one that scrolls */
function cutBox(el: Element | null) {
	let at = el
	while (at && at !== document.documentElement) {
		const { overflowX, overflowY } = getComputedStyle(at)
		if (/auto|scroll|hidden|clip/.test(overflowX + overflowY)) return at.getBoundingClientRect()
		at = at.parentElement
	}
	return new DOMRect(0, 0, window.innerWidth, window.innerHeight)
}

function layer(parent: HTMLElement, box: { left: number; top: number; width: number; height: number }) {
	const el = document.createElement("div")
	Object.assign(el.style, {
		position: "absolute",
		left: `${box.left}px`,
		top: `${box.top}px`,
		width: `${box.width}px`,
		height: `${box.height}px`,
	})
	parent.append(el)
	return el
}

/**
 * Plays the end of loading for `el`, on the place it had. `anchor` is what it
 * stood in, whose moves the layer follows while the page scrolls.
 */
export function playLoadingEnd({
	el,
	box,
	icon,
	anchor,
}: {
	/** A box filled with a mesh canvas, or null for an icon alone */
	el: HTMLElement | null
	box: DOMRect
	icon: HTMLElement | null
	anchor: HTMLElement
}) {
	if (!box.width || !box.height || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
	const view = cutBox(anchor)
	if (box.bottom < view.top || box.top > view.bottom) return

	const host = document.createElement("div")
	host.setAttribute("aria-hidden", "true")
	host.dataset.loadingEnd = ""
	// Next to the page's own layers: above the content, below menus and dialogs
	Object.assign(host.style, {
		position: "fixed",
		left: `${view.left}px`,
		top: `${view.top}px`,
		width: `${view.width}px`,
		height: `${view.height}px`,
		overflow: "clip",
		pointerEvents: "none",
		zIndex: "30",
	})
	const place = layer(host, { left: box.left - view.left, top: box.top - view.top, width: box.width, height: box.height })

	const canvas = el?.querySelector("canvas")
	if (el) {
		el.removeAttribute("role")
		el.removeAttribute("data-loading")
		Object.assign(el.style, { position: "absolute", inset: "0", width: "100%", height: "100%", margin: "0", overflow: "hidden" })
		place.append(el)
	}
	if (icon) {
		const middle = layer(place, { left: 0, top: 0, width: box.width, height: box.height })
		Object.assign(middle.style, { display: "grid", placeItems: "center" })
		middle.append(icon)
	}

	// Loading may have only just started (loading-start.ts), so this goes on from there
	const wide = Number(canvas?.style.scale || 1)
	const size = Number(icon?.style.scale || 1)
	const from = anchor.getBoundingClientRect()
	const paint = (at: number) => {
		// Goes along when the page scrolls or shifts
		const now = anchor.getBoundingClientRect()
		place.style.translate = `${now.left - from.left}px ${now.top - from.top}px`
		if (el) {
			// The hole ends past the corners, so the last of the colours leaves there
			const mask = cutAt(part(at, 0.1, 1) * 145)
			el.style.maskImage = el.style.webkitMaskImage = mask
			// The colours move outwards themselves
			if (canvas) canvas.style.scale = `${wide + (1.5 - wide) * at}`
		}
		if (icon) {
			const away = part(at, 0, el ? 0.55 : 1)
			icon.style.scale = `${size * (away < 0.3 ? 1 + (away / 0.3) * 0.18 : 1.18 * (1 - ((away - 0.3) / 0.7) ** 2))}`
			icon.style.opacity = `${1 - part(away, 0.7, 1)}`
		}
	}
	document.body.append(host)
	paint(0)
	animate(0, 1, {
		duration: el ? 0.75 : 0.35,
		ease: [0.3, 0.1, 0.4, 1],
		onUpdate: paint,
		onComplete: () => host.remove(),
	})
}

// Everything loading now, and where it all was just before a change of the page.
// React takes things out one by one, and each one gone moves the next
const loading = new Set<HTMLElement>()
let places: Map<HTMLElement, DOMRect> | null = null

function placeOf(el: HTMLElement) {
	if (!places) {
		places = new Map(Array.from(loading, (each) => [each, each.getBoundingClientRect()]))
		queueMicrotask(() => (places = null))
	}
	return places.get(el) ?? el.getBoundingClientRect()
}

/**
 * Plays the end of loading when the element of `ref` goes away because its
 * content came, not because the person went elsewhere.
 */
export function useLoadingEnd(ref: RefObject<HTMLElement | null>, kind: "box" | "icon" = "box") {
	useLayoutEffect(() => {
		const el = ref.current
		if (!el) return
		const at = el.closest<HTMLElement>("[data-view]")
		const view = at?.dataset.view
		loading.add(el)
		return () => {
			const box = placeOf(el)
			loading.delete(el)
			const around: HTMLElement[] = []
			for (let up = el.parentElement; up; up = up.parentElement) around.push(up)
			queueMicrotask(() => {
				// Still there (React only checks its effects), or another view took over
				if (el.isConnected || at?.dataset.view !== view) return
				// The nearest thing around it that stayed
				const anchor = around.find((up) => up.isConnected)
				if (!anchor) return
				if (kind === "icon") playLoadingEnd({ el: null, box, icon: el, anchor })
				else playLoadingEnd({ el, box, icon: el.querySelector<HTMLElement>("[data-loading-icon]"), anchor })
			})
		}
	}, [ref, kind])
}
