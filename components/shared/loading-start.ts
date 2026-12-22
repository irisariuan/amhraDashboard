import { animate } from "framer-motion"

import { FLY_IN, iconFlight } from "@/components/shared/icon-flight"
import { cutAt, EASE, overlay, part } from "@/components/shared/loading-end"

/*
  How loading starts where there was content: the end of loading in reverse.
  The colours come in from the border of the box and close over the old
  content, while the loading icon comes in from past the edges.

  React has already swapped the two by the time a loading box knows of itself,
  so one observer watches the page for loading boxes that take the place of
  something. A box on a page that is only just opening replaces nothing and
  simply stands there.
*/

const LOADING = "[data-loading]"
const inside = (el: Element) => [...(el.matches(LOADING) ? [el] : []), ...el.querySelectorAll(LOADING)] as HTMLElement[]

function play(box: HTMLElement, old: HTMLElement | undefined) {
	const canvas = box.querySelector<HTMLElement>(":scope > canvas")
	const icon = box.querySelector<HTMLElement>("[data-loading-icon]")
	if (!canvas && !icon) return

	let under: HTMLElement | undefined
	if (canvas && old) {
		// The old content lies under the colours until they have closed
		under = document.createElement("div")
		under.setAttribute("aria-hidden", "true")
		under.inert = true
		Object.assign(under.style, { position: "absolute", inset: "0", zIndex: "-20", overflow: "hidden" })
		old.style.margin = "0"
		under.append(old)
		box.prepend(under)
	}

	// On a loading box the box cuts the icon off, otherwise what shows of the page
	const over = canvas ? null : overlay(box, null)
	const place = canvas ? box : over?.place
	const seconds = canvas ? 0.75 : FLY_IN
	// It follows the colours in, once they have closed most of the way
	const wait = canvas ? 0.22 : 0
	let flight: ReturnType<typeof iconFlight> | null = null
	if (icon && place) {
		const from = over ?? { left: box.getBoundingClientRect().left, top: box.getBoundingClientRect().top }
		const { left, top, width, height } = icon.getBoundingClientRect()
		flight = iconFlight(place, icon, { x: left + width / 2 - from.left, y: top + height / 2 - from.top, size: width })
	}

	const paint = (time: number) => {
		const at = EASE(time)
		if (canvas) {
			canvas.style.maskImage = canvas.style.webkitMaskImage = at < 1 ? cutAt((1 - part(at, 0, 0.9)) * 145) : ""
			canvas.style.scale = at < 1 ? `${1.5 - at * 0.5}` : ""
		}
		flight?.paint(1 - part(time * seconds, wait, wait + FLY_IN))
	}
	const done = (goesOn = false) => {
		under?.remove()
		flight?.remove(goesOn)
		over?.host.remove()
	}
	paint(0)
	const run = animate(0, 1, {
		duration: seconds,
		ease: "linear",
		onUpdate: (at) => {
			// Loaded already: the end goes on from here
			if (!box.isConnected || box.closest("[data-loading-end]")) {
				run.stop()
				done(true)
			} else paint(at)
		},
		onComplete: () => {
			paint(1)
			done()
		},
	})
}

function watch(records: MutationRecord[]) {
	// What came and went, by the element it was in
	const changes = new Map<Node, { came: HTMLElement[]; went: HTMLElement[] }>()
	for (const { target, addedNodes, removedNodes } of records) {
		const change = changes.get(target) ?? { came: [], went: [] }
		for (const node of addedNodes) if (node instanceof HTMLElement && node.isConnected) change.came.push(node)
		for (const node of removedNodes) if (node instanceof HTMLElement && !node.isConnected) change.went.push(node)
		changes.set(target, change)
	}
	for (const { came, went } of changes.values()) {
		// One loading box taking the place of another is no start
		const content = went.filter((el) => inside(el).length === 0)
		if (content.length === 0 || content.length < went.length) continue
		const boxes = came.flatMap(inside)
		if (boxes.length === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) continue
		// Side by side, each covers the one it replaces
		const paired = came.filter((el) => el.matches(LOADING))
		for (const box of boxes) play(box, content[paired.indexOf(box)])
	}
}

// Told after React has changed the page and before the browser draws it
if (typeof window !== "undefined") new MutationObserver(watch).observe(document, { childList: true, subtree: true })
