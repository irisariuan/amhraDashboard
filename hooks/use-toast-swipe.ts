"use client"
import { useEffect } from "react"
import { animate, motionValue, type MotionValue } from "framer-motion"

import { motionBlur } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"
import { ScrollMomentum } from "@/lib/scroll-momentum"

// Before a press this far away (px) becomes a swipe; a finger wobbles more as it taps
const START = 5
const START_TOUCH = 10
// The browser's own click may come this long (ms) after a press that was dealt with here
const ECHO = 400
// Let go past this share of the toast, or faster than this (px/s), it leaves
const FAR = 0.35
const FAST = 450
// An action needs this share even then, so a small flick does not set it off
const LEAST = 0.15
// How far (px) the keyboard focus moves a toast to show an action
const PEEK = 104
// A spread pile pulled this far (px) past its newest toast closes up, if it was there already
const PULL = 70
// A two-finger swipe has ended after this long (ms) without a movement
const QUIET = 140

type Axis = "x" | "y"
interface Swiped {
	x: MotionValue<number>
	y: MotionValue<number>
	left: boolean
	/** How far (px) it is moved as the spread pile is scrolled, and how much of it is still there at the edge */
	rolled: number
	there: number
	/** Its place in the spread pile, in px above the newest one */
	from: number
	paint: () => void
}

const known = new WeakMap<HTMLElement, Swiped>()

/** Where a toast is on its swipe. Moved with `translate`, as sonner uses `transform` to stack them */
function placeOf(toast: HTMLElement): Swiped {
	let at = known.get(toast)
	if (!at) {
		const made: Swiped = { x: motionValue(0), y: motionValue(0), left: false, rolled: 0, there: 1, from: 0, paint }
		function paint() {
			const x = made.x.get()
			const y = made.y.get()
			const scale = 0.92 + 0.08 * made.there
			// `scale` also shortens sonner's own way up to its place
			toast.style.setProperty("translate", `${x}px ${y + made.rolled - made.from * (1 - scale)}px`)
			if (!made.left) {
				const gone = Math.max(Math.abs(x) / toast.offsetWidth, y / toast.offsetHeight / 2)
				const side = sideOf(toast, x)
				for (const each of toast.querySelectorAll<HTMLElement>("[data-swipe]")) {
					const out = each === side ? Math.abs(x) : 0
					each.style.setProperty("--amhra-swipe", `${out}px`)
					// Its words come in once there is room for them
					each.style.setProperty("--amhra-shown", String(Math.min(Math.max((out - 44) / 40, 0), 1)))
					each.toggleAttribute("data-ready", out > 0 && (each.matches(":focus") || out >= toast.offsetWidth * FAR))
				}
				// With an action coming out, it stays clear to see
				const there = Math.min(!side && gone > 0.01 ? Math.max(1 - gone, 0.2) : 1, made.there)
				fade(toast, there < 1 ? String(there) : "")
				toast.style.setProperty("scale", made.there < 1 ? String(scale) : "")
			}
			motionBlur(toast)
		}
		made.x.on("change", paint)
		made.y.on("change", paint)
		known.set(toast, made)
		at = made
	}
	return at
}

/** Safari fades its parts by the second one instead (see amhra-ui.css) */
function fade(toast: HTMLElement, opacity: string) {
	toast.style.setProperty("opacity", opacity)
	toast.style.setProperty("--amhra-there", opacity)
}

const closeOf = (toast: HTMLElement) => toast.querySelector<HTMLButtonElement>("[data-close-button]:not([data-disabled=true])")

/** The action that a swipe this way does, if the toast has one */
const sideOf = (toast: HTMLElement, x: number) =>
	x ? toast.querySelector<HTMLButtonElement>(`[data-swipe=${x < 0 ? "left" : "right"}]`) : null

/** Follows the finger; stretches like rubber upwards, or if the toast has to stay */
function follow(toast: HTMLElement, axis: Axis, by: number) {
	const free = (closeOf(toast) || (axis === "x" && sideOf(toast, by))) && (axis === "x" || by > 0)
	placeOf(toast)[axis].set(free ? by : rubber(by))
}

const rubber = (by: number) => (Math.sign(by) * 40 * Math.abs(by)) / (Math.abs(by) + 80)

function letGo(toast: HTMLElement, axis: Axis, speed = 0) {
	const at = placeOf(toast)
	const by = at[axis].get()
	const size = axis === "x" ? toast.offsetWidth : toast.offsetHeight
	const side = axis === "x" ? sideOf(toast, by) : null
	const close = side ?? closeOf(toast)
	const flung = Math.abs(speed) > FAST && Math.sign(speed) === Math.sign(by) && (!side || Math.abs(by) > size * LEAST)
	// Thrown back the other way, it stays however far it was
	const back = Math.abs(speed) > FAST && Math.sign(speed) !== Math.sign(by)
	if (!close || back || (axis === "y" && by < 0) || (!flung && Math.abs(by) < size * FAR)) {
		putBack(toast)
		return false
	}
	at.left = true
	// Sonner then leaves the way out to this, and the others move up at once
	toast.dataset.swipeOut = "true"
	fade(toast, "0")
	// The next swipe or click is for the toast that moves up here
	toast.style.setProperty("pointer-events", "none")
	animate(at[axis], Math.sign(by) * (size + 48), { duration: 0.2, ease: "easeOut" })
	close.click()
	return true
}

/** Brings a toast back to its place, whatever it was swiped to */
function putBack(toast: HTMLElement) {
	animate(placeOf(toast).x, 0, SPRING)
	animate(placeOf(toast).y, 0, SPRING)
}

/** Whether a toast is part of a pile that has not been spread out */
const piled = (toast: HTMLElement) =>
	toast.dataset.expanded !== "true" && !!toast.parentElement?.querySelector("[data-sonner-toast]:not([data-removed=true]) ~ [data-sonner-toast]:not([data-removed=true])")

// Sonner spreads the pile, and closes it up, by how the mouse moves
const spread = (toast: Element) => toast.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }))
const closeUp = (list: Element) => list.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }))

/** How far each spread pile is scrolled, in px from its newest toast */
const rolls = new WeakMap<Element, MotionValue<number>>()

function rollOf(list: HTMLElement) {
	let at = rolls.get(list)
	if (!at) {
		at = motionValue(0)
		at.on("change", () => layOut(list))
		rolls.set(list, at)
	}
	return at
}

const listOf = (toast: Element) => toast.closest<HTMLElement>("[data-sonner-toaster]")

/** The toasts of a pile, each with its place above the newest one, and how far they can be scrolled */
function measure(list: HTMLElement) {
	const toasts = [...list.querySelectorAll<HTMLElement>("[data-sonner-toast]:not([data-removed=true])")]
		.filter((toast) => !known.get(toast)?.left)
		.map((toast) => ({ toast, from: parseFloat(toast.style.getPropertyValue("--offset")) || 0, height: toast.offsetHeight }))
	const spread = toasts.some(({ toast }) => toast.dataset.expanded === "true")
	const room = list.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(list).scrollPaddingTop) || 0)
	const most = spread ? Math.max(0, ...toasts.map(({ from, height }) => from + height - room)) : 0
	return { toasts, spread, room, most }
}

/** Moves the toasts to where the pile is scrolled. At the top and the bottom they shrink and fade away */
function layOut(list: HTMLElement) {
	const at = rollOf(list).get()
	const { toasts, spread, room, most } = measure(list)
	list.toggleAttribute("data-rolling", spread && most > 0)
	for (const { toast, from, height } of toasts) {
		const place = placeOf(toast)
		const low = from - at
		const out = spread && most > 0 ? Math.max(-low, low + height - room, 0) / height : 0
		place.rolled = at
		place.from = from
		// Shrinks away from the others' side, so that no gap opens for the mouse to fall out of the pile
		toast.style.setProperty("transform-origin", out > 0 ? (low < 0 ? "top" : "bottom") : "")
		// Within the stretch at its ends it stays whole
		place.there = Math.min(Math.max(1.1 - out * 1.5, 0), 1)
		toast.toggleAttribute("data-faded", place.there === 0)
		place.paint()
	}
}

/** Lets go of a scrolled pile: it rolls on, and springs back from beyond its ends */
function rollOn(list: HTMLElement, speed = 0) {
	animate(rollOf(list), 0, { type: "inertia", velocity: speed, power: 0.5, timeConstant: 300, min: 0, max: measure(list).most, bounceStiffness: 260, bounceDamping: 30 })
}

/**
 * Lets toasts be swiped with a finger, a held mouse, or two fingers on a
 * touchpad: away, or for the actions that `notify` gave them. A click does
 * its action too, but in a pile the first one only spreads the pile. A spread
 * pile that is higher than the screen scrolls up and down.
 */
export function useToastSwipe() {
	useEffect(() => {
		const toastOf = (event: Event) => {
			const toast = (event.target as Element).closest?.<HTMLElement>("[data-sonner-toast]")
			return toast && !known.get(toast)?.left && toast.dataset.removed !== "true" ? toast : null
		}

		let drag: { id: number; toast: HTMLElement; x: number; y: number; from: number; axis: Axis | null; trail: [number, number][]; piled: boolean; roll: HTMLElement | null; newest: boolean } | null = null
		const down = (event: PointerEvent) => {
			const toast = toastOf(event)
			// A finger never leaves the pile as a mouse does, so a touch elsewhere closes it up
			if (event.pointerType !== "mouse" && !(event.target as Element).closest?.("[data-sonner-toaster]")) {
				document.querySelectorAll("[data-sonner-toaster]:has([data-expanded=true])").forEach(closeUp)
			}
			if (drag || !toast || event.button !== 0 || (event.target as Element).closest("button:not([data-press]), a")) return
			drag = { id: event.pointerId, toast, x: event.clientX, y: event.clientY, from: 0, axis: null, trail: [], piled: piled(toast), roll: null, newest: false }
		}
		const move = (event: PointerEvent) => {
			if (!drag || event.pointerId !== drag.id) return
			// Let go outside the window, which nobody told us
			if (event.pointerType === "mouse" && !(event.buttons & 1)) return cancel()
			const x = event.clientX - drag.x
			const y = event.clientY - drag.y
			if (!drag.axis) {
				if (Math.hypot(x, y) < (event.pointerType === "mouse" ? START : START_TOUCH)) return
				drag.axis = Math.abs(x) >= Math.abs(y) ? "x" : "y"
				// Caught on its way back, it goes on from there
				// Keeps it when the pointer leaves the toast, or the toast moves in the pile
				if (drag.toast.isConnected) drag.toast.setPointerCapture(event.pointerId)
				const list = listOf(drag.toast)
				if (drag.axis === "y" && list && measure(list).most > 0) drag.roll = list
				const at = drag.roll ? rollOf(drag.roll) : placeOf(drag.toast)[drag.axis]
				at.stop()
				drag.newest = at.get() < 5
				drag.from = at.get() - (drag.axis === "x" ? x : y)
			}
			const by = drag.from + (drag.axis === "x" ? x : y)
			drag.trail.push([event.timeStamp, by])
			while (drag.trail.length > 2 && event.timeStamp - drag.trail[0][0] > 80) drag.trail.shift()
			if (!drag.roll) return follow(drag.toast, drag.axis, by)
			const { most } = measure(drag.roll)
			rollOf(drag.roll).set(by < 0 ? rubber(by) : by > most ? most + rubber(by - most) : by)
		}
		/** After a press. Sonner holds the toasts' time as long as it thinks one is pressed, and only hears of it on the toasts */
		const over = (toast: HTMLElement, event?: PointerEvent) => {
			handled = performance.now()
			const list = toast.closest("[data-sonner-toaster]") ?? document.querySelector("[data-sonner-toaster]")
			if (!list || (event?.type === "pointerup" && list.contains(event.target as Node))) return
			list.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }))
			// The pointer is elsewhere by now, so the pile closes up as well
			setTimeout(() => !list.matches(":hover") && closeUp(list))
		}
		const up = (event: PointerEvent) => {
			if (!drag || event.pointerId !== drag.id) return
			const { toast, axis, trail, piled, roll, newest } = drag
			drag = null
			over(toast, event)
			if (!axis) {
				// Between two toasts, it is meant for neither
				const box = toast.getBoundingClientRect()
				const list = listOf(toast)
				if (!piled && list && event.pointerType !== "mouse" && (event.clientY < box.top || event.clientY > box.bottom)) return closeUp(list)
				// Done here, not by the browser's click: that one gets lost when the
				// toast moves on between press and release, as when the pile spreads
				if (piled) spread(toast)
				else if (known.get(toast)?.left !== true) toast.querySelector<HTMLButtonElement>("[data-press]")?.click()
				return
			}
			const [t0, from] = trail[0]
			const [t1, to] = trail[trail.length - 1]
			const span = event.timeStamp - t0
			// A finger that rested before letting go does not throw
			const speed = event.timeStamp - t1 > 60 || span <= 0 ? 0 : ((to - from) / span) * 1000
			if (roll && newest && event.pointerType !== "mouse" && to < -PULL) closeUp(roll)
			if (roll) rollOn(roll, speed)
			else letGo(toast, axis, speed)
		}
		// Taken away by the browser or the system: nobody meant to swipe that far
		const cancel = (event?: PointerEvent) => {
			if (!drag || (event && event.pointerId !== drag.id)) return
			const { toast, roll } = drag
			drag = null
			over(toast, event)
			if (roll) rollOn(roll)
			else putBack(toast)
		}
		const blur = () => cancel()

		// The browser's own click after a press, which has been dealt with above.
		// Keys (detail 0) and other buttons on the toast still click
		let handled = -Infinity
		const click = (event: MouseEvent) => {
			if (!event.isTrusted || event.detail === 0 || performance.now() - handled > ECHO) return
			const target = event.target as Element
			if (!target.closest("[data-sonner-toaster]") || target.closest("a, button:not([data-press], [data-swipe])")) return
			event.preventDefault()
			event.stopPropagation()
		}

		// After a tap the browser acts as if a mouse came by and left, which would close
		// the pile that was just spread. `closeUp` does that instead
		let touched = false
		const kind = (event: PointerEvent) => {
			touched = event.pointerType !== "mouse"
			if (event.type !== "pointermove" || !kept || (event.clientX === kept.x && event.clientY === kept.y)) return
			kept = null
			if (!(event.target as Element).closest?.("[data-sonner-toaster]")) {
				document.querySelectorAll("[data-sonner-toaster]:has([data-expanded=true])").forEach(closeUp)
			}
		}
		// Where the mouse was as the wheel scrolled a pile. The toasts may move away from
		// under it, which does not close the pile before the mouse itself moves
		let kept: { x: number; y: number; list: HTMLElement } | null = null
		const pass = (event: MouseEvent) => {
			const still = kept?.x === event.clientX && kept.y === event.clientY
			if (!(touched || still) || !event.isTrusted) return
			const on = [event.target, event.relatedTarget].some((el) => el instanceof Element && el.closest("[data-sonner-toaster]"))
			if (on) event.stopPropagation()
		}

		// The keyboard's way to an action
		const focus = (event: FocusEvent) => {
			const side = (event.target as Element).closest?.<HTMLElement>("[data-swipe]")
			const toast = side?.closest<HTMLElement>("[data-sonner-toast]")
			// Out of sight in a scrolled pile, it comes into view
			const focused = event.type === "focusin" && (event.target as Element).matches(":focus-visible") && toastOf(event)
			if (focused) requestAnimationFrame(() => reveal(focused))
			if (!side || !toast || known.get(toast)?.left || (event.type === "focusin" && !side.matches(":focus-visible"))) return
			const to = event.type === "focusin" ? PEEK * (side.dataset.swipe === "left" ? -1 : 1) : 0
			animate(placeOf(toast).x, to, SPRING)
		}

		const reveal = (toast: HTMLElement) => {
			const list = listOf(toast)
			if (!list) return
			const { toasts, room, most } = measure(list)
			const it = toasts.find((each) => each.toast === toast)
			if (!it || !most) return
			const at = rollOf(list)
			animate(at, Math.min(Math.max(at.get(), it.from + it.height - room, 0), it.from), SPRING)
		}

		// One swipe takes one toast: what still rolls in afterwards is not for the
		// next one, but a new swipe is, also before that is over
		let swipe: { toast: HTMLElement; by: number; done: boolean; momentum: ScrollMomentum } | null = null
		let quiet: ReturnType<typeof setTimeout> | undefined
		// Where the wheel has scrolled a pile to
		let wheeling = 0
		const end = () => {
			if (swipe && !swipe.done) letGo(swipe.toast, "x")
			swipe = null
		}
		const wheel = (event: WheelEvent) => {
			const toast = toastOf(event)
			// Also when the toast has moved away from under a mouse that rests
			const pile = toast ? listOf(toast) : kept?.x === event.clientX && kept.y === event.clientY ? kept.list : null
			if (event.ctrlKey || (!swipe && !pile)) return
			// The toast goes the way the fingers do. Scrolling does too, unless "natural
			// scrolling" is off, which only Safari tells
			const against = (event as { webkitDirectionInvertedFromDevice?: boolean }).webkitDirectionInvertedFromDevice === false
			const by = event.deltaX * (event.deltaMode === 1 ? 16 : 1) * (against ? 1 : -1)
			const size = Math.abs(by)
			const sideways = size > Math.abs(event.deltaY)
			if (!swipe && !sideways) {
				const list = pile
				if (!list || !event.deltaY) return
				const { most } = measure(list)
				if (!most) return
				event.preventDefault()
				event.stopPropagation()
				kept = { x: event.clientX, y: event.clientY, list }
				const at = rollOf(list)
				const from = wheeling && at.isAnimating() ? wheeling : at.get()
				const to = Math.min(Math.max(from - event.deltaY * (event.deltaMode === 1 ? 16 : 1), 0), most)
				at.stop()
				wheeling = to
				// A mouse wheel goes in big steps
				if (Math.abs(event.deltaY) >= 60) animate(at, to, { type: "spring", stiffness: 500, damping: 48 })
				else at.set(to)
				return
			}
			const fresh = swipe?.momentum.isNew(event, size, Math.sign(by))
			if (swipe?.done && fresh) swipe = null
			// A new swipe, on what the toast was lying on
			if (!swipe && (!toast || !sideways)) return
			// Or the browser goes a page back
			event.preventDefault()
			// Or a slider behind the toast moves by what is left of the swipe
			event.stopPropagation()
			clearTimeout(quiet)
			quiet = setTimeout(end, QUIET)
			if (!swipe) {
				if (!toast) return
				const at = placeOf(toast).x
				at.stop()
				swipe = { toast, by: at.get(), done: false, momentum: new ScrollMomentum(event, size, Math.sign(by)) }
			}
			if (swipe.done) return
			swipe.by += by
			follow(swipe.toast, "x", swipe.by)
			const { momentum } = swipe
			if (momentum.coasting) {
				// The fingers are off: goes where it was thrown, without waiting for the momentum to run out
				letGo(swipe.toast, "x", Math.sign(by) * momentum.peak * 1000)
				swipe.done = true
			} else if (!sideOf(swipe.toast, swipe.by) && Math.abs(swipe.by) > swipe.toast.offsetWidth * FAR) {
				// An action waits for the fingers to lift or rest, so there is time to change your mind
				swipe.done = letGo(swipe.toast, "x")
			}
		}

		// Toasts come and go, and the pile spreads and closes up
		const changes = new MutationObserver((list) => {
			const piles = new Set(list.map(({ target }) => listOf(target instanceof Element ? target : document.body)))
			for (const pile of piles) {
				if (!pile) continue
				const at = rollOf(pile)
				const { most } = measure(pile)
				if (at.get() > most && !drag?.roll) animate(at, most, SPRING)
				layOut(pile)
			}
		})
		changes.observe(document.body, { subtree: true, childList: true, attributeFilter: ["data-expanded", "data-removed", "data-index", "data-mounted"] })

		document.addEventListener("pointerdown", down)
		document.addEventListener("pointermove", move)
		document.addEventListener("pointerup", up)
		document.addEventListener("pointercancel", cancel)
		for (const type of ["pointerdown", "pointermove"] as const) document.addEventListener(type, kind, true)
		for (const type of ["mouseover", "mouseout", "mousemove"] as const) document.addEventListener(type, pass, true)
		window.addEventListener("blur", blur)
		document.addEventListener("click", click, true)
		document.addEventListener("focusin", focus)
		document.addEventListener("focusout", focus)
		// Before anything on the page hears it
		document.addEventListener("wheel", wheel, { passive: false, capture: true })
		return () => {
			clearTimeout(quiet)
			changes.disconnect()
			document.removeEventListener("pointerdown", down)
			document.removeEventListener("pointermove", move)
			document.removeEventListener("pointerup", up)
			document.removeEventListener("pointercancel", cancel)
			for (const type of ["pointerdown", "pointermove"] as const) document.removeEventListener(type, kind, true)
			for (const type of ["mouseover", "mouseout", "mousemove"] as const) document.removeEventListener(type, pass, true)
			window.removeEventListener("blur", blur)
			document.removeEventListener("click", click, true)
			document.removeEventListener("focusin", focus)
			document.removeEventListener("focusout", focus)
			document.removeEventListener("wheel", wheel, true)
		}
	}, [])
}
