import { animate } from "framer-motion"
import { useLayoutEffect, type RefObject } from "react"

/*
  How loading ends: the colours run from the middle out over the border and
  fade as a glow around it, while the loading icon swells a little and zooms
  away. What was loaded shows through the opening middle.

  The loading box is gone from React by then, so its own element plays this
  once more on a layer above the page, and is thrown away after.
*/

// How far (px) the colours run past the border
const REACH = 30
// Room (px) around the glow, so its blur is not cut off
const ROOM = 48

const clamp = (n: number) => Math.min(Math.max(n, 0), 1)
const part = (at: number, from: number, to: number) => clamp((at - from) / (to - from))
/** Up from 0 and back down to 0 */
const wave = (at: number) => Math.sin(clamp(at) * Math.PI)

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
	border,
	anchor,
}: {
	/** A box filled with a mesh canvas, or null for an icon alone */
	el: HTMLElement | null
	box: DOMRect
	icon: HTMLElement | null
	/** Something that stays, such as a button: the colours run out from it */
	border?: HTMLElement | null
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
	const inside = { left: 0, top: 0, width: box.width, height: box.height }

	const around = border?.getBoundingClientRect()
	const canvas = el?.querySelector("canvas")
	const source = el ?? border
	const radius = source ? getComputedStyle(source).borderRadius : ""
	const reach = border ? REACH / 2 : REACH
	// The glow has room around it for its blur, and is cut by the hole as a whole
	let glow: { outer: HTMLElement; colour: HTMLElement } | null = null
	const makeGlow = () => {
		const outer = layer(place, inside)
		const colour = layer(outer, inside)
		outer.style.width = outer.style.height = colour.style.width = colour.style.height = "auto"
		colour.style.inset = `${ROOM}px`
		glow = { outer, colour }
		return colour
	}
	if (el && canvas) {
		const copy = document.createElement("canvas")
		copy.width = canvas.width
		copy.height = canvas.height
		copy.getContext("2d")?.drawImage(canvas, 0, 0)
		Object.assign(copy.style, { width: "100%", height: "100%", borderRadius: "inherit", display: "block" })
		makeGlow().append(copy)
		el.removeAttribute("role")
		el.removeAttribute("data-loading")
		Object.assign(el.style, { position: "absolute", inset: "0", width: "100%", height: "100%", margin: "0", borderRadius: radius })
		place.append(el)
	}
	if (around) {
		makeGlow().style.background = "var(--amhra-mesh-static)"
	}
	// Where the glow starts, from the edges of `place`
	const start = around ? [box.top - around.top, around.right - box.right, around.bottom - box.bottom, box.left - around.left] : [0, 0, 0, 0]
	if (icon) {
		const middle = layer(place, inside)
		Object.assign(middle.style, { display: "grid", placeItems: "center" })
		middle.append(icon)
	}

	// An opening the shape of the box, wide enough at 1 to clear its corners
	const whole = around ?? box
	const hole = (at: number) => {
		const size = at * 1.35 * Math.SQRT1_2
		const soft = Math.max(1 - 0.35 / Math.max(at * 1.35, 0.35), 0) * 100
		return `radial-gradient(${size * whole.width + 0.1}px ${size * whole.height + 0.1}px at center, transparent ${soft}%, #000)`
	}
	const from = anchor.getBoundingClientRect()
	const paint = (at: number) => {
		// Goes along when the page scrolls or shifts
		const now = anchor.getBoundingClientRect()
		place.style.translate = `${now.left - from.left}px ${now.top - from.top}px`
		if (glow) {
			const open = part(at, 0.12, 0.8)
			if (el) el.style.maskImage = el.style.webkitMaskImage = hole(open)
			const out = part(at, 0.25, 1)
			const spread = out * reach
			glow.outer.style.inset = start.map((side) => `${-side - spread - ROOM}px`).join(" ")
			glow.colour.style.borderRadius = `calc(${radius || "0px"} + ${spread}px)`
			glow.colour.style.filter = `blur(${(6 + out * 12) * (reach / REACH)}px)`
			glow.outer.style.opacity = `${wave(out) * (border ? 0.75 : 0.9)}`
			glow.outer.style.maskImage = glow.outer.style.webkitMaskImage = hole(open)
		}
		if (icon) {
			const away = part(at, 0, border ? 0.3 : 0.5)
			icon.style.scale = `${away < 0.3 ? 1 + (away / 0.3) * 0.18 : 1.18 * (1 - ((away - 0.3) / 0.7) ** 2)}`
			icon.style.opacity = `${1 - part(away, 0.7, 1)}`
		}
	}
	document.body.append(host)
	paint(0)
	animate(0, 1, {
		duration: glow ? 0.85 : 0.6,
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
export function useLoadingEnd(ref: RefObject<HTMLElement | null>, kind: "box" | "icon" | "button" = "box") {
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
				if (kind === "box") {
					playLoadingEnd({ el, box, icon: el.querySelector<HTMLElement>("[data-loading-icon]"), anchor })
					return
				}
				const border = kind === "button" && anchor.tagName === "BUTTON" ? anchor : null
				playLoadingEnd({ el: null, box, icon: el, border, anchor })
			})
		}
	}, [ref, kind])
}
