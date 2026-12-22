"use client"
import { useEffect } from "react"
import { animate, motionValue, type MotionValue } from "framer-motion"

import { motionBlur } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"

// Before a press this far away (px) becomes a swipe
const START = 4
// Let go past this share of the toast, or faster than this (px/s), it leaves
const FAR = 0.35
const FAST = 450
// An action needs this share even then, so a small flick does not set it off
const LEAST = 0.15
// How far (px) the keyboard focus moves a toast to show an action
const PEEK = 104
// A two-finger swipe has ended after this long (ms) without a movement
const QUIET = 140

type Axis = "x" | "y"
interface Swiped {
	x: MotionValue<number>
	y: MotionValue<number>
	left: boolean
}

const known = new WeakMap<HTMLElement, Swiped>()

/** Where a toast is on its swipe. Moved with `translate`, as sonner uses `transform` to stack them */
function placeOf(toast: HTMLElement): Swiped {
	let at = known.get(toast)
	if (!at) {
		const made: Swiped = { x: motionValue(0), y: motionValue(0), left: false }
		const paint = () => {
			const x = made.x.get()
			const y = made.y.get()
			toast.style.setProperty("translate", `${x}px ${y}px`)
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
				toast.style.setProperty("opacity", !side && gone > 0.01 ? String(Math.max(1 - gone, 0.2)) : "")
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

const closeOf = (toast: HTMLElement) => toast.querySelector<HTMLButtonElement>("[data-close-button]:not([data-disabled=true])")

/** The action that a swipe this way does, if the toast has one */
const sideOf = (toast: HTMLElement, x: number) =>
	x ? toast.querySelector<HTMLButtonElement>(`[data-swipe=${x < 0 ? "left" : "right"}]`) : null

/** Follows the finger; stretches like rubber upwards, or if the toast has to stay */
function follow(toast: HTMLElement, axis: Axis, by: number) {
	const free = (closeOf(toast) || (axis === "x" && sideOf(toast, by))) && (axis === "x" || by > 0)
	placeOf(toast)[axis].set(free ? by : (Math.sign(by) * 40 * Math.abs(by)) / (Math.abs(by) + 80))
}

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
		animate(at.x, 0, SPRING)
		animate(at.y, 0, SPRING)
		return false
	}
	at.left = true
	// Sonner then leaves the way out to this, and the others move up at once
	toast.dataset.swipeOut = "true"
	toast.style.setProperty("opacity", "0")
	animate(at[axis], Math.sign(by) * (size + 48), { duration: 0.2, ease: "easeOut" })
	close.click()
	return true
}

/**
 * Lets toasts be swiped with a finger, a held mouse, or two fingers on a
 * touchpad: away, or for the actions that `notify` gave them.
 */
export function useToastSwipe() {
	useEffect(() => {
		const toastOf = (event: Event) => {
			const toast = (event.target as Element).closest?.<HTMLElement>("[data-sonner-toast]")
			return toast && !known.get(toast)?.left && toast.dataset.removed !== "true" ? toast : null
		}

		let drag: { id: number; toast: HTMLElement; x: number; y: number; from: number; axis: Axis | null; trail: [number, number][] } | null = null
		const down = (event: PointerEvent) => {
			const toast = toastOf(event)
			if (drag || !toast || event.button !== 0 || (event.target as Element).closest("button:not([data-press]), a")) return
			drag = { id: event.pointerId, toast, x: event.clientX, y: event.clientY, from: 0, axis: null, trail: [] }
		}
		const move = (event: PointerEvent) => {
			if (!drag || event.pointerId !== drag.id) return
			const x = event.clientX - drag.x
			const y = event.clientY - drag.y
			if (!drag.axis) {
				if (Math.hypot(x, y) < START) return
				drag.axis = Math.abs(x) >= Math.abs(y) ? "x" : "y"
				// Caught on its way back, it goes on from there
				const at = placeOf(drag.toast)[drag.axis]
				at.stop()
				drag.from = at.get() - (drag.axis === "x" ? x : y)
			}
			const by = drag.from + (drag.axis === "x" ? x : y)
			drag.trail.push([event.timeStamp, by])
			while (drag.trail.length > 2 && event.timeStamp - drag.trail[0][0] > 80) drag.trail.shift()
			follow(drag.toast, drag.axis, by)
		}
		const up = (event: PointerEvent) => {
			if (!drag || event.pointerId !== drag.id) return
			const { toast, axis, trail } = drag
			drag = null
			if (!axis) return
			dragged = true
			setTimeout(() => (dragged = false))
			const [t0, from] = trail[0]
			const [t1, to] = trail[trail.length - 1]
			const span = event.timeStamp - t0
			// A finger that rested before letting go does not throw
			const speed = event.type === "pointercancel" || event.timeStamp - t1 > 60 || span <= 0 ? 0 : ((to - from) / span) * 1000
			letGo(toast, axis, speed)
		}

		// Letting go of a swipe is no click on what is under it
		let dragged = false
		const click = (event: MouseEvent) => {
			if (!dragged || !event.isTrusted) return
			event.preventDefault()
			event.stopPropagation()
		}

		// The keyboard's way to an action
		const focus = (event: FocusEvent) => {
			const side = (event.target as Element).closest?.<HTMLElement>("[data-swipe]")
			const toast = side?.closest<HTMLElement>("[data-sonner-toast]")
			if (!side || !toast || known.get(toast)?.left || (event.type === "focusin" && !side.matches(":focus-visible"))) return
			const to = event.type === "focusin" ? PEEK * (side.dataset.swipe === "left" ? -1 : 1) : 0
			animate(placeOf(toast).x, to, SPRING)
		}

		// One swipe takes one toast: what still rolls in afterwards is not for the next one
		let swipe: { toast: HTMLElement; by: number; done: boolean } | null = null
		let quiet: ReturnType<typeof setTimeout> | undefined
		const end = () => {
			if (swipe && !swipe.done) letGo(swipe.toast, "x")
			swipe = null
		}
		const wheel = (event: WheelEvent) => {
			const toast = toastOf(event)
			if (event.ctrlKey || (!swipe && !toast)) return
			const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY)
			if (!swipe && !sideways) return
			// Or the browser goes a page back
			event.preventDefault()
			clearTimeout(quiet)
			quiet = setTimeout(end, QUIET)
			if (!swipe) {
				const at = placeOf(toast!).x
				at.stop()
				swipe = { toast: toast!, by: at.get(), done: false }
			}
			if (swipe.done) return
			swipe.by -= event.deltaX
			follow(swipe.toast, "x", swipe.by)
			// An action waits for the fingers to rest, so there is time to change your mind
			if (!sideOf(swipe.toast, swipe.by) && Math.abs(swipe.by) > swipe.toast.offsetWidth * FAR) swipe.done = letGo(swipe.toast, "x")
		}

		document.addEventListener("pointerdown", down)
		document.addEventListener("pointermove", move)
		document.addEventListener("pointerup", up)
		document.addEventListener("pointercancel", up)
		document.addEventListener("click", click, true)
		document.addEventListener("focusin", focus)
		document.addEventListener("focusout", focus)
		document.addEventListener("wheel", wheel, { passive: false })
		return () => {
			clearTimeout(quiet)
			document.removeEventListener("pointerdown", down)
			document.removeEventListener("pointermove", move)
			document.removeEventListener("pointerup", up)
			document.removeEventListener("pointercancel", up)
			document.removeEventListener("click", click, true)
			document.removeEventListener("focusin", focus)
			document.removeEventListener("focusout", focus)
			document.removeEventListener("wheel", wheel)
		}
	}, [])
}
