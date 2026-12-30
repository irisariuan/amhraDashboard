import { useEffect, useRef, useState, type RefObject } from "react"
import { useReducedMotion } from "framer-motion"
import { betweenBars } from "@/lib/page-bars"

/** Without a scroll event for this long, the person has stopped scrolling */
const STOPPED_MS = 1000
/** The same for a scroll of our own, which has no pauses */
const ARRIVED_MS = 150
/** A scroll of our own has begun by then, unless it had nowhere to go */
const BEGUN_MS = 500
/** At least this much of the list is on screen before the way back is offered */
const SHOWN_PX = 48

/** Where the current line is, when it is not on screen */
export type Away = "up" | "down" | null

const PANEL = "[data-radix-scroll-area-viewport], [data-scrolls-lists]"

/** What scrolls the list: its panel on wide screens, else the view, and on a phone the page itself */
function scrollerOf(list: HTMLElement): Element {
	for (let box = list.parentElement; box && box !== document.body; box = box.parentElement) {
		if (box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY)) return box
	}
	return document.scrollingElement ?? document.documentElement
}

function follow(list: HTMLElement, onAway: (away: Away) => void) {
	let current = 0
	let still = false
	let smooth = true
	let following = true
	/** It has moved to the line once. Till then they are scrolling to the lyrics, not away from the line */
	let met = false
	/** The person is scrolling, or has just stopped */
	let scrolling = false
	/** The scrolling is ours */
	let ours = false
	let touching = false
	let timer: ReturnType<typeof setTimeout> | undefined

	function look() {
		const line = list.querySelector(`[data-line="${current}"]`)?.getBoundingClientRect()
		if (!line) return null
		const scroller = scrollerOf(list)
		const page = scroller === document.scrollingElement
		const { top, bottom } = betweenBars(list, page ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect())
		const lines = list.getBoundingClientRect()
		const middle = (line.top + line.bottom) / 2
		const away: Away = middle < top ? "up" : middle > bottom ? "down" : null
		const shown = lines.bottom > top + SHOWN_PX && lines.top < bottom - SHOWN_PX
		return {
			away,
			offer: shown && !still ? away : null,
			// Where more than the panel scrolls, the lyrics may only peek in below the cover
			reading: scroller.matches(PANEL) || (shown && lines.top < (top + bottom) / 2),
			typing: document.activeElement?.matches("input, textarea") && scroller.contains(document.activeElement),
			go() {
				ours = met = true
				wait(BEGUN_MS)
				onAway(null)
				scroller.scrollTo({
					top: scroller.scrollTop + line.top - top - (bottom - top) / 3,
					behavior: smooth ? "smooth" : "instant",
				})
			},
		}
	}

	function wait(ms: number) {
		clearTimeout(timer)
		timer = setTimeout(stopped, ms)
	}

	function stopped() {
		ours = false
		// Letting go starts the wait again
		if (!scrolling || touching) return
		scrolling = false
		// The next line moves it, not the stop itself: they may be reading
		if (!look()?.away) following = true
	}

	function onScroll({ target }: Event) {
		if (!(target instanceof Node) || !target.contains(list)) return
		if (ours) return wait(ARRIVED_MS)
		scrolling = true
		if (met) following = false
		onAway(look()?.offer ?? null)
		wait(STOPPED_MS)
	}

	/** They take over from a scroll of ours */
	function onTakeOver({ target }: Event) {
		if (ours && scrollerOf(list).contains(target as Node)) ours = false
	}

	function onTouch(event: TouchEvent) {
		touching = event.touches.length > 0
		if (!touching && scrolling) wait(STOPPED_MS)
	}

	const heard = new AbortController()
	const quiet = { capture: true, passive: true, signal: heard.signal }
	// On the document, as what scrolls changes with the size of the window
	document.addEventListener("scroll", onScroll, quiet)
	document.addEventListener("wheel", onTakeOver, quiet)
	document.addEventListener("touchmove", onTakeOver, quiet)
	for (const touch of ["touchstart", "touchend", "touchcancel"] as const) document.addEventListener(touch, onTouch, quiet)

	return {
		update(to: { current: number; still: boolean; smooth: boolean }) {
			;({ current, still, smooth } = to)
			const seen = look()
			if (!seen) return
			if (!scrolling && !seen.away) following = true
			if (following && seen.reading && !still && !touching && !seen.typing) seen.go()
			else onAway(seen.offer)
		},
		back() {
			following = true
			scrolling = false
			look()?.go()
		},
		stop() {
			clearTimeout(timer)
			heard.abort()
		},
	}
}

/**
 * Keeps the current line of a list on screen, until the person scrolls. Once
 * they stop, it goes on if the line is on screen, or as soon as it is; till
 * then `away` says where the line is, and `back` returns to it. The lines have
 * their number as `data-line`.
 */
export function useFollowLine(list: RefObject<HTMLElement | null>, current: number, still: boolean) {
	const smooth = !useReducedMotion()
	const [away, setAway] = useState<Away>(null)
	const follower = useRef<ReturnType<typeof follow>>(undefined)
	useEffect(() => {
		const following = (follower.current = follow(list.current!, setAway))
		return following.stop
	}, [list])
	useEffect(() => follower.current?.update({ current, still, smooth }), [current, still, smooth])
	return { away, back: () => follower.current?.back() }
}
