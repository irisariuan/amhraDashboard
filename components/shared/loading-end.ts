import { animate, cubicBezier } from "framer-motion"
import { useLayoutEffect, type RefObject } from "react"

import { FLY_OUT, flownTo, iconFlight } from "@/components/shared/icon-flight"
import { betweenBars } from "@/lib/page-bars"

/*
  How loading ends: the colours run from the middle out to the border of the
  box, which cuts them off, while the page flies through the empty middle of
  the loading icon (icon-flight.ts). What was loaded shows through the opening
  middle.

  The loading box is gone from React by then, so its own element plays this
  once more on a layer above the page, and is thrown away after.
*/

const clamp = (n: number) => Math.min(Math.max(n, 0), 1)
export const EASE = cubicBezier(0.3, 0.1, 0.4, 1)
export const part = (at: number, from: number, to: number) => clamp((at - from) / (to - from))

/** A mask with a hole in the middle, open up to `edge` percent of the way to the corners */
export const cutAt = (edge: number) => `radial-gradient(ellipse farthest-corner, transparent ${edge - 45}%, #000 ${edge}%)`

type Corners = Record<string, string>
/** How an element's corners are cut */
export function cornersOf(el: Element): Corners {
	const look = getComputedStyle(el)
	return { borderRadius: look.borderRadius, cornerShape: look.getPropertyValue("corner-shape") }
}

/** The box around `el` that cuts off what sticks out: the nearest one that scrolls */
function cutBox(el: Element | null) {
	let at = el
	while (at && at !== document.documentElement) {
		const { overflowX, overflowY } = getComputedStyle(at)
		// Below the bars of the page, which scrolls around it
		if (at.matches("[data-view]") && overflowY === "visible") break
		if (/auto|scroll|hidden|clip/.test(overflowX + overflowY)) return at.getBoundingClientRect()
		at = at.parentElement
	}
	const { top, bottom } = betweenBars(el, { top: 0, bottom: window.innerHeight })
	return new DOMRect(0, top, window.innerWidth, Math.max(bottom - top, 0))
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
 * A layer over the page, cut off by `box`, or by all that shows of the page
 * around `anchor` without one. Null where nothing of it would show.
 */
export function overlay(anchor: HTMLElement, box: DOMRect | null, round: Corners = {}) {
	const view = cutBox(anchor)
	const own = box ?? view
	if (!own.width || !own.height || own.bottom < view.top || own.top > view.bottom) return null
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
		zIndex: anchor.closest("[role=dialog]") ? "60" : "30",
	})
	const place = layer(host, { left: own.left - view.left, top: own.top - view.top, width: own.width, height: own.height })
	Object.assign(place.style, { overflow: "clip", ...round })
	document.body.append(host)
	return { host, place, left: own.left, top: own.top }
}

/**
 * Plays the end of loading for `el`, on the place it had. `anchor` is what it
 * stood in, whose moves the layer follows while the page scrolls.
 */
export function playLoadingEnd({
	el,
	box,
	icon,
	iconBox,
	round = {},
	anchor,
}: {
	/** A box filled with a mesh canvas, or null for an icon alone */
	el: HTMLElement | null
	/** What cuts it off: the box, or null for all of the page that shows */
	box: DOMRect | null
	icon: HTMLElement | null
	iconBox: DOMRect | null
	/** The corners of the box, as in CSS */
	round?: Corners
	anchor: HTMLElement
}) {
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
	const over = overlay(anchor, box, round)
	if (!over) return
	const { host, place } = over

	const canvas = el?.querySelector<HTMLElement>(":scope > canvas")
	if (el) {
		el.removeAttribute("role")
		el.removeAttribute("data-loading")
		Object.assign(el.style, { position: "absolute", inset: "0", width: "100%", height: "100%", margin: "0", overflow: "hidden" })
		place.append(el)
	}
	const seconds = el ? 0.42 : FLY_OUT
	// Loading may have only just started (loading-start.ts), so this goes on from there
	const wide = Number(canvas?.style.scale || 1)
	const flown = icon ? flownTo(icon) : 0
	let flight: ReturnType<typeof iconFlight> | null = null
	if (icon && iconBox?.width) {
		const left = iconBox.left - over.left
		const top = iconBox.top - over.top
		const live = layer(place, { left, top, width: iconBox.width, height: iconBox.height })
		live.append(icon)
		flight = iconFlight(place, icon, { x: left + iconBox.width / 2, y: top + iconBox.height / 2, size: iconBox.width })
	}

	const from = anchor.getBoundingClientRect()
	const paint = (time: number) => {
		const at = EASE(time)
		// Goes along when the page scrolls or shifts
		const now = anchor.getBoundingClientRect()
		place.style.translate = `${now.left - from.left}px ${now.top - from.top}px`
		// A button is another width without its icon
		if (anchor.matches("button")) place.style.width = `${now.width}px`
		if (el) {
			// The hole ends past the corners, so the last of the colours leaves there
			const mask = cutAt(part(at, 0.1, 1) * 145)
			el.style.maskImage = el.style.webkitMaskImage = mask
			// The colours move outwards themselves
			if (canvas) canvas.style.scale = `${wide + (1.5 - wide) * at}`
		}
		// Flown at a steady pace: it is the growing that speeds up
		flight?.paint(flown + (1 - flown) * Math.min((time * seconds) / FLY_OUT, 1))
	}
	paint(0)
	animate(0, 1, {
		duration: seconds,
		ease: "linear",
		onUpdate: paint,
		onComplete: () => host.remove(),
	})
}

// Everything loading now, and where it all was just before a change of the page.
// React takes things out one by one, and each one gone moves the next
const loading = new Set<HTMLElement>()
// What began to load with that same change
const fresh = new Set<HTMLElement>()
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
		const icon = kind === "icon" ? el : el.querySelector<HTMLElement>("[data-loading-icon]")
		// The icon of a button is cut off by the button
		const button = kind === "icon" ? el.closest<HTMLElement>("button") : null
		const at = el.closest<HTMLElement>("[data-view]")
		const view = at?.dataset.view
		const parts = [el, icon, button].filter((each) => each !== null)
		for (const each of parts) loading.add(each)
		fresh.add(el)
		queueMicrotask(() => fresh.delete(el))
		return () => {
			const box = placeOf(el)
			const iconBox = icon && placeOf(icon)
			const buttonBox = button && placeOf(button)
			const round = cornersOf(button ?? el)
			for (const each of parts) loading.delete(each)
			const around: HTMLElement[] = []
			for (let up = el.parentElement; up; up = up.parentElement) around.push(up)
			queueMicrotask(() => {
				// Still there (React only checks its effects), or another view took over
				if (el.isConnected || at?.dataset.view !== view) return
				// The button of an icon, or the nearest thing around it that stayed
				const anchor = button?.isConnected ? button : around.find((up) => up.isConnected)
				if (!anchor) return
				// Other loading boxes took its place: it is not over yet
				if ([...fresh].some((each) => each.isConnected && anchor.contains(each))) return
				if (kind === "icon") playLoadingEnd({ el: null, box: buttonBox, icon, iconBox, round: button ? round : {}, anchor })
				else playLoadingEnd({ el, box, icon, iconBox, round, anchor })
			})
		}
	}, [ref, kind])
}
