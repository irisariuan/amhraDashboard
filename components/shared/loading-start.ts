import { animate } from "framer-motion"

import { cutAt, part } from "@/components/shared/loading-end"

/*
  How loading starts where there was content: the end of loading in reverse.
  The colours come in from the border of the box and close over the old
  content, then the loading icon zooms in.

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

	const paint = (at: number) => {
		if (canvas) {
			canvas.style.maskImage = canvas.style.webkitMaskImage = at < 1 ? cutAt((1 - part(at, 0, 0.9)) * 145) : ""
			canvas.style.scale = at < 1 ? `${1.5 - at * 0.5}` : ""
		}
		if (icon) {
			// Out of the middle a little too large, then to its size
			const come = part(at, canvas ? 0.45 : 0, 1)
			icon.style.scale = come < 1 ? `${come < 0.7 ? 1.18 * (1 - (1 - come / 0.7) ** 2) : 1.18 - ((come - 0.7) / 0.3) * 0.18}` : ""
			icon.style.opacity = come < 1 ? `${part(come, 0, 0.3)}` : ""
		}
	}
	paint(0)
	const run = animate(0, 1, {
		duration: canvas ? 0.75 : 0.35,
		ease: [0.3, 0.1, 0.4, 1],
		onUpdate: (at) => {
			// Loaded already: the end goes on from here
			if ((canvas ?? icon)?.closest("[data-loading-end]")) run.stop()
			else paint(at)
		},
		onComplete: () => {
			paint(1)
			under?.remove()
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
