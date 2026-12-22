"use client"
import { useEffect } from "react"
import { animate, motionValue } from "framer-motion"

import { BOUNCE } from "@/hooks/use-tab-drag"

// Marked to go as one, with what is inside
const WHOLE = "[data-rubber=whole]"
// Everything that is pressed as a whole. A tick box is pulled along with its frame
const PRESSED = "button, [role=button], input[type=checkbox], input[type=radio]"
// Only there to be looked at
const STILL = "[data-avatar], [data-badge], [data-progress-part]"
// What is dragged along inside of: pulled only once the pointer is past an end
const ENDS = "[data-rubber=ends], [data-rubber=edges], [role=switch], input[type=range]"
// These follow the pointer in a way of their own
const OWN = "[data-no-rubber], [role=tab], [role=radio], [role=option], [role=menuitem], [draggable=true], [data-sonner-toast], :disabled, [aria-disabled=true], [aria-busy=true]"

// How far (px) it can be pulled at most
const LIMIT = 6
// How closely it follows at first
const GRIP = 0.22
// A click may shake by this much (px)
const SLIP = 4
// On a part wider than this share of the window, a finger may mean to scroll.
// There it pulls once it rested this long (ms), or sideways
const WIDE = 0.6
const REST = 150
// Room (px) kept to the edge of what scrolls around it, which would get a scroll bar
const ROOM = 2

/** Follows the pointer less and less the further it goes, like Apple's rubber band */
const rubber = (by: number) => Math.sign(by) * LIMIT * (1 - 1 / ((Math.abs(by) * GRIP) / LIMIT + 1))
const past = (by: number, most: number) => Math.sign(by) * Math.max(Math.abs(by) - most, 0)

interface Pull {
	/** How far the pointer has pulled it, in px */
	to: (x: number, y: number) => void
	back: () => void
	/** Where it is when nothing pulls */
	box: DOMRect
}
const pulls = new WeakMap<HTMLElement, Pull>()

function pullOf(el: HTMLElement, ends: boolean): Pull {
	const known = pulls.get(el)
	if (known) return known
	const box = el.getBoundingClientRect()
	const x = motionValue(0)
	const y = motionValue(0)
	// Added to what the element already does with these, and gone without a trace after
	const shown = el.animate([], { duration: 1, fill: "both", composite: "add" })
	shown.pause()
	const draw = () => {
		const [dx, dy] = [x.get(), y.get()]
		// Longer along the pull and a little thinner across it. What is dragged
		// inside of stays put at its other end, so it gets longer by all of the pull
		const longer = ends ? 1 : 0.4
		const [ax, ay] = [Math.abs(dx) / box.width, Math.abs(dy) / box.height]
		const thinner = (a: number) => 1 - Math.min(a * longer * 0.8, 0.12)
		const scale = `${(1 + Math.min(ax * longer, 0.3)) * thinner(ay)} ${(1 + Math.min(ay * longer, 0.3)) * thinner(ax)}`
		const translate = ends ? `${dx / 2}px ${dy / 2}px` : `${dx}px ${dy}px`
		;(shown.effect as KeyframeEffect).setKeyframes([
			{ translate, scale },
			{ translate, scale },
		])
	}
	const stop = [x.on("change", draw), y.on("change", draw)]
	let held = true
	const pull: Pull = {
		box,
		to(toX, toY) {
			held = true
			animate(x, toX, { type: "spring", stiffness: 1400, damping: 70 })
			animate(y, toY, { type: "spring", stiffness: 1400, damping: 70 })
		},
		back() {
			held = false
			// Fast enough to feel like rubber; it swings past a little
			void Promise.all([animate(x, 0, BOUNCE), animate(y, 0, BOUNCE)]).then(() => {
				if (held || pulls.get(el) !== pull) return
				pulls.delete(el)
				stop.forEach((off) => off())
				shown.cancel()
			})
		},
	}
	pulls.set(el, pull)
	return pull
}

/** How far it may go to the right and down before what scrolls around it would get longer */
function roomAround(el: HTMLElement, box: DOMRect) {
	let right = document.documentElement.clientWidth
	let bottom = Infinity
	for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
		const { overflowX, overflowY } = getComputedStyle(up)
		if (overflowX === "visible" && overflowY === "visible") continue
		const around = up.getBoundingClientRect()
		right = Math.min(right, around.left + up.clientLeft + up.clientWidth)
		bottom = around.top + up.clientTop + up.clientHeight
		break
	}
	return { x: Math.max(right - box.right - ROOM, 0), y: Math.max(bottom - box.bottom - ROOM, 0) }
}

/** Whether something around it scrolls that way */
function scrolls(el: HTMLElement, sideways: boolean) {
	for (let up = el.parentElement; up; up = up.parentElement) {
		const more = sideways ? up.scrollWidth - up.clientWidth : up.scrollHeight - up.clientHeight
		if (more < 2) continue
		if (up === document.scrollingElement || up === document.body) return !sideways
		if (/auto|scroll/.test(getComputedStyle(up)[sideways ? "overflowX" : "overflowY"])) return true
	}
	return false
}

/**
 * Everything that can be pressed, and an avatar or a badge, gives a little when it is pulled at, and
 * springs back, like Apple's rubber band. Sliders and the like, marked
 * `data-rubber="ends"` (or "edges", also up and down), stretch once the pointer
 * is past an end. A finger either pulls or scrolls the page, never both. `data-no-rubber`
 * leaves a part and what is inside alone.
 */
export function RubberPull() {
	useEffect(() => {
		let now: {
			id: number
			el: HTMLElement
			pull: Pull | null
			x: number
			y: number
			ends: "x" | "xy" | null
			room: { x: number; y: number }
			since: number
			/** The page stays where it is */
			locked: boolean
		} | null = null
		const down = (target: EventTarget | null, id: number, x: number, y: number, since: number) => {
			if (now || !(target instanceof Element)) return
			if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
			const slid = target.closest<HTMLElement>(ENDS)
			let el = slid ?? target.closest<HTMLElement>(WHOLE) ?? target.closest<HTMLElement>(PRESSED) ?? target.closest<HTMLElement>(STILL)
			if (!el || el.closest(OWN)) return
			if (el.matches("input:not([type=range])")) el = el.parentElement!
			const box = pulls.get(el)?.box ?? el.getBoundingClientRect()
			const ends = slid ? (slid.dataset.rubber === "edges" ? "xy" : "x") : null
			now = { id, el, pull: null, x, y, ends, room: roomAround(el, box), since, locked: false }
		}
		const move = (id: number, clientX: number, clientY: number) => {
			if (id !== now?.id) return
			const { el, ends, room } = now
			// Taken away, or it has opened something
			if (!el.isConnected || (!ends && el.getAttribute("aria-expanded") === "true")) return end()
			let [x, y] = [clientX - now.x, clientY - now.y]
			if (ends) {
				const box = now.pull?.box ?? el.getBoundingClientRect()
				x = past(clientX - box.left - box.width / 2, box.width / 2)
				y = ends === "xy" ? past(clientY - box.top - box.height / 2, box.height / 2) : 0
			} else if (Math.hypot(x, y) < SLIP) [x, y] = [0, 0]
			if (!x && !y && !now.pull) return
			now.pull ??= pullOf(el, !!ends)
			now.pull.to(Math.min(rubber(x), room.x), Math.min(rubber(y), room.y))
		}
		const end = () => {
			now?.pull?.back()
			now = null
		}
		// A finger by its touch events: the browser stops its pointer events as
		// soon as it may scroll, also where there is nothing to scroll
		const finger = (event: PointerEvent) => event.pointerType === "touch"
		const moved = (event: TouchEvent) => {
			const touch = [...event.changedTouches].find((one) => one.identifier === now?.id)
			if (!touch || !now) return
			if (!now.ends && !now.pull && !now.locked) {
				const [x, y] = [Math.abs(touch.clientX - now.x), Math.abs(touch.clientY - now.y)]
				const sideways = x > y
				const wide = now.el.offsetWidth > window.innerWidth * WIDE
				const quick = event.timeStamp - now.since < REST
				// Too short to tell which way it goes
				if (quick && wide && Math.hypot(x, y) < SLIP) return
				if (quick && (sideways || wide) && scrolls(now.el, sideways)) return end()
			}
			// An iPhone asks only at the first move, however small, whether it may scroll
			if (event.cancelable && (!now.ends || now.pull)) {
				event.preventDefault()
				now.locked = true
			}
			move(touch.identifier, touch.clientX, touch.clientY)
		}
		const lifted = (event: TouchEvent) => {
			for (const touch of event.changedTouches) if (touch.identifier === now?.id) end()
		}
		const stop = new AbortController()
		const passive = { passive: true, capture: true, signal: stop.signal }
		window.addEventListener("pointerdown", (event) => !finger(event) && event.button === 0 && down(event.target, event.pointerId, event.clientX, event.clientY, event.timeStamp), passive)
		window.addEventListener("pointermove", (event) => !finger(event) && move(event.pointerId, event.clientX, event.clientY), passive)
		for (const type of ["pointerup", "pointercancel"] as const)
			window.addEventListener(type, (event) => !finger(event) && event.pointerId === now?.id && end(), passive)
		window.addEventListener(
			"touchstart",
			(event) => {
				const touch = event.changedTouches[0]
				// What it was on may have gone, and its end with it
				if (event.touches.length === 1) end()
				down(event.target, touch.identifier, touch.clientX, touch.clientY, event.timeStamp)
			},
			// So that an iPhone waits for what is said to the first move
			{ ...passive, passive: false },
		)
		window.addEventListener("touchmove", moved, { ...passive, passive: false })
		window.addEventListener("touchend", lifted, passive)
		window.addEventListener("touchcancel", lifted, passive)
		// It scrolls after all, so it does not pull as well
		window.addEventListener("scroll", () => now && !now.locked && !now.ends && end(), passive)
		window.addEventListener("blur", end, { signal: stop.signal })
		return () => {
			stop.abort()
			end()
		}
	}, [])
	return null
}
