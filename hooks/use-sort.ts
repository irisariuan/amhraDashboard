import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from "react"
import { animate, motionValue, useReducedMotion, type MotionValue } from "framer-motion"

import { useT } from "@/components/i18n/i18n-provider"
import { motionBlur } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"
import { betweenBars } from "@/lib/page-bars"
import { visibleScreen } from "@/lib/visible-screen"

// What is moved, and the part of it that a finger can take it by at once
const ITEM = "[data-tag]:not([inert])"
const GRIP = "[data-grip]"
// These do something of their own when pressed
const OTHER = "button, a, input, textarea, select, [role=slider], [role=switch], [contenteditable]"
// Such a one that is dragged by all the same, and only clicked does its own
const BOTH = "[data-drags]"
// A press that moves this far (px) is a drag. Without a grip, a finger holds still for this long (ms) first
const START = 5
const WAIT = 220
// How far (px) a list can be pulled aside
const ASIDE = 10
// Letting go this far (px) to the side takes one out of a list, with `onAside`
const AWAY = 96
// This near (px) the top or bottom the page scrolls along, at most this fast (px a frame)
const EDGE = 56
const PACE = 14
// It scrolls until this much (px) shows beyond the end of the list
const BESIDE = 12

interface Place {
	x: number
	y: number
	/** Where it was laid out last */
	left: number
	top: number
}
interface Moves {
	x: MotionValue<number>
	y: MotionValue<number>
}

const aside = (by: number) => Math.sign(by) * ASIDE * (1 - 1 / ((Math.abs(by) * 0.3) / ASIDE + 1))
const idOf = (el: Element) => (el as HTMLElement).dataset.tag!

/** Moves one to another place */
function placed(ids: string[], id: string, to: number) {
	const rest = ids.filter((other) => other !== id)
	rest.splice(Math.min(Math.max(to, 0), rest.length), 0, id)
	return rest
}

const scrollerOf = (el: Element) => {
	for (let up = el.parentElement; up && up !== document.body; up = up.parentElement)
		if (up.scrollHeight > up.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(up).overflowY)) return up
	return document.scrollingElement!
}

/**
 * Lets what is in `root`, marked `data-tag={id}`, be put in another order: with
 * the mouse, with a finger on a `data-grip` or after a short hold, and with the
 * arrow keys on the grip (or Alt and an arrow anywhere in it). The others make
 * room on springs that can turn round at any time. `order` is what to show; the
 * new order is told once it is let go. Escape puts all back.
 *
 * With `onAside`, one in a list can be pulled out to the side instead. Whichever
 * way it goes first counts, so that neither is done by mistake. `away` says that
 * letting go now takes it out.
 */
export function useSort({
	root,
	ids,
	onSort,
	nameOf,
	list,
	onAside,
	off,
}: {
	root: RefObject<HTMLElement | null>
	ids: string[]
	onSort: (ids: string[]) => void
	/** For screen readers */
	nameOf: (id: string) => string
	/** One below the other; otherwise in lines, like words */
	list?: boolean
	onAside?: (id: string) => void
	off?: boolean
}) {
	const t = useT()
	const reduce = useReducedMotion()
	const [draft, setDraft] = useState<string[] | null>(null)
	const [held, setHeld] = useState<string | null>(null)
	const [said, setSaid] = useState("")
	const [away, setAway] = useState(false)
	// What came or went meanwhile
	const order = draft ? [...draft.filter((id) => ids.includes(id)), ...ids.filter((id) => !draft.includes(id))] : ids

	const places = useRef(new WeakMap<HTMLElement, Place & Moves>())
	const drag = useRef<{ id: string; grabX: number; grabY: number; x: number; y: number; fromX: number; sideways: boolean } | null>(null)
	const focus = useRef<{ id: string; el: HTMLElement } | null>(null)
	// Not looked at while this was off, so the places known are of no use
	const stale = useRef(false)

	const items = () => Array.from(root.current?.querySelectorAll<HTMLElement>(ITEM) ?? [])
	const boxOf = (el: HTMLElement) => {
		const base = el.offsetParent ?? document.body
		const { left, top } = base.getBoundingClientRect()
		return { left: left + base.clientLeft - base.scrollLeft, top: top + base.clientTop - base.scrollTop }
	}
	/** Where the held one is laid out to be under the pointer, from its own place */
	const pulled = (el: HTMLElement) => {
		const now = drag.current!
		const box = boxOf(el)
		if (now.sideways) {
			const x = now.x - now.grabX - box.left - el.offsetLeft
			// Far enough, it follows less, so that it stays in sight
			const past = Math.max(Math.abs(x) - AWAY, 0)
			return { x: x - Math.sign(x) * past * 0.8, y: 0 }
		}
		return {
			x: list ? aside(now.x - now.fromX) : now.x - now.grabX - box.left - el.offsetLeft,
			y: now.y - now.grabY - box.top - el.offsetTop,
		}
	}

	/** Whatever has another place than before starts from where it was seen */
	const settle = (jump: boolean) => {
		for (const el of items()) {
			const { offsetLeft: left, offsetTop: top } = el
			let place = places.current.get(el)
			if (!place) {
				const x = motionValue(0)
				const y = motionValue(0)
				const draw = () => {
					el.style.translate = x.get() || y.get() ? `${x.get()}px ${y.get()}px` : ""
				}
				x.on("change", draw)
				y.on("change", draw)
				place = { x, y, left, top } as unknown as Place & Moves
				places.current.set(el, place)
			}
			const { x, y } = place as Moves
			const [dx, dy] = [place.left - left, place.top - top]
			place.left = left
			place.top = top
			if (drag.current?.id === idOf(el)) {
				const to = pulled(el)
				x.jump(to.x)
				y.jump(to.y)
			} else if ((dx || dy) && !jump && !reduce) {
				for (const [value, by] of [[x, dx], [y, dy]] as const) {
					const velocity = value.getVelocity()
					value.jump(value.get() + by)
					animate(value, 0, { ...SPRING, velocity })
				}
				motionBlur(el)
			}
		}
	}
	const settleNow = useEffectEvent(settle)
	// After every render, as any may have moved them
	useLayoutEffect(() => {
		if (off) {
			stale.current = true
			return
		}
		settle(stale.current)
		stale.current = false
		// Moved to another place in the page, it has lost the focus
		const was = focus.current
		focus.current = null
		if (was && document.activeElement !== was.el) was.el.focus({ preventScroll: true })
	})
	useEffect(() => {
		const el = root.current
		if (!el || off) return
		// One that was wiped off goes later, without a render here
		const changes = new MutationObserver(() => settleNow(false))
		changes.observe(el, { childList: true })
		// Another width breaks the lines elsewhere, which is no move
		const sizes = new ResizeObserver(() => settleNow(true))
		sizes.observe(el.parentElement!)
		return () => {
			changes.disconnect()
			sizes.disconnect()
		}
	}, [root, off])

	const say = (id: string, all: string[]) => setSaid(t("sort.place", { name: nameOf(id), place: all.indexOf(id) + 1, total: all.length }))
	const tell = (next: string[]) => {
		if (next.some((id, i) => id !== ids[i])) onSort(next)
	}
	/** At once, from a menu or a key */
	function moveTo(id: string, to: number) {
		const next = placed(ids, id, to)
		say(id, next)
		tell(next)
	}

	/** Where it belongs with its middle there */
	const look = () => {
		const now = drag.current
		const all = items()
		const el = all.find((one) => idOf(one) === now?.id)
		if (!now || !el) return
		const pull = pulled(el)
		if (!list || !reduce || now.sideways) places.current.get(el)?.x.jump(pull.x)
		places.current.get(el)?.y.jump(pull.y)
		if (now.sideways) return setAway(Math.abs(now.x - now.fromX) >= AWAY)
		const others = all.filter((one) => one !== el)
		if (!others.length) return
		const left = el.offsetLeft + pull.x
		const above = el.offsetTop + pull.y
		const least = Math.min(...all.map((one) => one.offsetTop)) + 1
		const most = Math.max(...all.map((one) => one.offsetTop + one.offsetHeight)) - 1
		const y = Math.min(Math.max(above + el.offsetHeight / 2, least), most)
		const at = all.indexOf(el)
		const to = others.filter((one) => {
			const { offsetTop: top, offsetHeight: height } = one
			// They change places once its edge is past the other's middle. It is then
			// well past that one's new middle too, so they do not go back and forth
			const later = all.indexOf(one) > at
			if (list) return top + height / 2 < above + (later ? el.offsetHeight : 0)
			if (top + height < y) return true
			return top <= y && one.offsetLeft + one.offsetWidth / 2 < left + (later ? el.offsetWidth : 0)
		}).length
		if (order.indexOf(now.id) === to) return
		setDraft(placed(order, now.id, to))
	}
	const begin = (el: HTMLElement, x: number, y: number, sideways: boolean) => {
		const box = boxOf(el)
		const place = places.current.get(el)
		// Caught on its way, it goes on from there
		const [atX, atY] = [place?.x.get() ?? 0, place?.y.get() ?? 0]
		drag.current = { id: idOf(el), grabX: x - box.left - el.offsetLeft - atX, grabY: y - box.top - el.offsetTop - atY, x, y, fromX: x, sideways: sideways && !!onAside }
		setDraft(ids)
		setHeld(idOf(el))
	}
	const finish = (keep: boolean) => {
		const now = drag.current
		if (!now) return
		drag.current = null
		const el = items().find((one) => idOf(one) === now.id)
		const place = el && places.current.get(el)
		if (el && place) {
			for (const value of [place.x, place.y]) {
				if (reduce) value.jump(0)
				else animate(value, 0, { ...SPRING, velocity: value.getVelocity() })
			}
		}
		setHeld(null)
		setDraft(null)
		setAway(false)
		// It may be gone by now
		if (!keep || !ids.includes(now.id)) return
		if (now.sideways) {
			if (Math.abs(now.x - now.fromX) >= AWAY) onAside?.(now.id)
			return
		}
		say(now.id, order)
		tell(order)
	}
	const onBegin = useEffectEvent(begin)
	const onLook = useEffectEvent(look)
	const onFinish = useEffectEvent(finish)
	const onKey = useEffectEvent((event: KeyboardEvent) => {
		const on = event.target as HTMLElement
		const el = on.closest<HTMLElement>(ITEM)
		const grip = on.closest(GRIP)
		if (!el || !(event.altKey || grip) || event.ctrlKey || event.metaKey) return
		// There, Alt and an arrow move the caret
		if (!grip && on.closest("input, textarea, select, [contenteditable]")) return
		const at = ids.indexOf(idOf(el))
		const to = { ArrowUp: at - 1, ArrowLeft: at - 1, ArrowDown: at + 1, ArrowRight: at + 1, Home: 0, End: ids.length - 1 }[event.key]
		if (to === undefined || at < 0) return
		event.preventDefault()
		if (to < 0 || to >= ids.length || to === at) return
		focus.current = { id: idOf(el), el: on }
		moveTo(idOf(el), to)
	})

	useEffect(() => {
		const el = root.current
		if (!el || off) return
		const stop = new AbortController()
		const always = { signal: stop.signal }
		let press: { id: number; x: number; y: number; item: HTMLElement; ready: boolean } | null = null
		let timer = 0
		let frame = 0
		let lifted = false

		let top = 0

		const along = () => {
			const now = drag.current
			if (!now) return
			const page = scrollerOf(el)
			const seen = betweenBars(el, visibleScreen())
			let [from, to] = [seen.top, seen.bottom]
			if (page !== document.scrollingElement) {
				const box = page.getBoundingClientRect()
				from = Math.max(from, box.top)
				to = Math.min(to, box.bottom)
			}
			const edge = Math.min(EDGE, (to - from) / 4)
			const into = now.y < from + edge ? now.y - from - edge : now.y > to - edge ? now.y - to + edge : 0
			// Only up to the list's ends: the held one sticks out and would make room to scroll for ever
			const own = el.getBoundingClientRect()
			const least = Math.min(own.top - BESIDE - from, 0)
			const most = Math.max(own.bottom + BESIDE - to, 0)
			const by = now.sideways ? 0 : Math.min(Math.max(Math.max(-1, Math.min(into / edge, 1)) * PACE, least), most)
			if (by) page.scrollBy({ top: by, behavior: "instant" })
			// Also if it was a wheel that scrolled
			const at = el.getBoundingClientRect().top
			if (at !== top) onLook()
			top = at
			frame = requestAnimationFrame(along)
		}
		const over = (keep: boolean) => {
			clearTimeout(timer)
			cancelAnimationFrame(frame)
			press?.item.removeAttribute("data-ready")
			press = null
			const was = lifted
			lifted = false
			if (was) onFinish(keep)
		}
		el.addEventListener(
			"pointerdown",
			(event) => {
				const on = event.target as HTMLElement
				const item = on.closest<HTMLElement>(ITEM)
				const grip = on.closest(GRIP)
				const other = !grip && on.closest(OTHER)
				if (press || event.button !== 0 || !item || !el.contains(item) || (other && !other.matches(BOTH))) return
				const ready = !!grip || event.pointerType === "mouse"
				press = { id: event.pointerId, x: event.clientX, y: event.clientY, item, ready }
				if (ready) return
				timer = window.setTimeout(() => {
					if (!press) return
					press.ready = true
					item.dataset.ready = ""
				}, WAIT)
			},
			always,
		)
		window.addEventListener(
			"pointermove",
			(event) => {
				if (event.pointerId !== press?.id) return
				const { clientX: x, clientY: y } = event
				if (!lifted) {
					if (Math.hypot(x - press.x, y - press.y) < START) return
					if (!press.ready) return over(false)
					lifted = true
					top = el.getBoundingClientRect().top
					onBegin(press.item, press.x, press.y, Math.abs(x - press.x) > Math.abs(y - press.y))
					frame = requestAnimationFrame(along)
				}
				if (!drag.current) return
				drag.current.x = x
				drag.current.y = y
				onLook()
			},
			always,
		)
		window.addEventListener(
			"pointerup",
			(event) => {
				if (event.pointerId !== press?.id) return
				if (lifted) {
					// No click of the pointer follows on what is under it
					const hush = (click: MouseEvent) => {
						if (!click.isTrusted) return
						click.preventDefault()
						click.stopPropagation()
					}
					window.addEventListener("click", hush, true)
					setTimeout(() => window.removeEventListener("click", hush, true), 60)
				}
				over(true)
			},
			always,
		)
		window.addEventListener("pointercancel", (event) => event.pointerId === press?.id && over(false), always)
		window.addEventListener("blur", () => over(false), always)
		// Once it is lifted, the finger no longer scrolls, nor pulls the sheet around the list
		el.addEventListener(
			"touchmove",
			(event) => {
				if (!press?.ready) return
				event.stopPropagation()
				if (event.cancelable) event.preventDefault()
			},
			{ ...always, passive: false },
		)
		// The browser would drag a picture by itself
		el.addEventListener("dragstart", (event) => press && event.preventDefault(), always)
		window.addEventListener(
			"keydown",
			(event) => {
				if (event.key !== "Escape" || !lifted) return
				event.preventDefault()
				event.stopPropagation()
				over(false)
			},
			{ ...always, capture: true },
		)
		el.addEventListener("keydown", (event) => onKey(event), always)
		return () => {
			stop.abort()
			over(false)
		}
	}, [root, off])

	return { order, held, away, said, moveTo }
}
