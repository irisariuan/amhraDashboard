"use client"

import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react"
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from "framer-motion"

import { SPRING } from "@/components/shared/slide-highlight"
import { useOnScreen } from "@/hooks/use-on-screen"

// A tap is short (ms) and stays in place (px)
const SHORT = 500
const STILL = 10
// How long (ms) the words stay after a tap
const STAY = 6000
// How long (ms) a mouse rests on something before its words show. Right after
// another tooltip they show at once
const REST = 450
const AGAIN = 400
// How long (ms) a finger is held on a button before its words show, and how long
// they stay once it is let go
const HOLD = 450
const LINGER = 1500
// Phones report a tap as a mouse too, for a moment (ms)
const ECHO = 1000

// A tap on these does something already
const ACTIVE = "a, button, input, select, textarea, label, summary, [role=button], [role=option], [role=tab], [role=slider], [contenteditable]"
// Buttons and links whose name is not to be read on them, if they are only an icon
const NAMED = "button[aria-label]:not([role]), a[aria-label]:not([role])"

/** Something with words to show, at or around `from` */
function find(from: EventTarget | null): { el: HTMLElement; text: string } | null {
	if (!(from instanceof Element)) return null
	const el = from.closest<HTMLElement>(`[title], [data-title], ${NAMED}`)
	if (!el || el.closest("[data-no-tooltip]")) return null
	const text = el.title || el.dataset.title || (el.textContent?.trim() ? "" : (el.getAttribute("aria-label") ?? ""))
	return text ? { el, text } : null
}

/**
 * Amhra's tooltips, for the whole page: put a `title` on anything, or only an
 * `aria-label` on a button that is just an icon, and its words show in a
 * bubble. By resting a mouse on it, by reaching it with the keyboard, or with a
 * finger: by a tap, or by holding it where a tap does something. Once per page.
 */
export function Tooltips() {
	const reduce = useReducedMotion()
	const [shown, setShown] = useState<{ el: HTMLElement; text: string } | null>(null)
	const anchor = useRef<HTMLElement | null>(null)

	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined
		let from: { x: number; y: number; at: number; open: Element | null } | null = null
		// What the mouse is on, whose own `title` is put away meanwhile, or the
		// browser would show its bubble too
		let over: HTMLElement | null = null
		let closed = -Infinity
		let touched = -Infinity
		// A finger held it long enough to show its words, so letting go does nothing
		let held = false

		const byMouse = (event: PointerEvent) => event.pointerType === "mouse" && performance.now() - touched > ECHO
		const show = (what: { el: HTMLElement; text: string }) => {
			// Its menu is open and says enough
			if (what.el.getAttribute("aria-expanded") === "true" && what.el.ariaHasPopup) return
			anchor.current = what.el
			setShown(what)
		}
		const hide = () => {
			clearTimeout(timer)
			if (anchor.current) closed = performance.now()
			anchor.current = null
			setShown(null)
		}
		const leave = () => {
			if (over?.dataset.title && !over.title) over.title = over.dataset.title
			over?.removeAttribute("data-title")
			over = null
		}

		const enter = (event: PointerEvent) => {
			if (!byMouse(event) || event.buttons) return
			const what = find(event.target)
			if (what?.el === over) return
			leave()
			const quick = anchor.current || performance.now() - closed < AGAIN
			if (!what) return hide()
			clearTimeout(timer)
			over = what.el
			if (over.title) {
				over.dataset.title = over.title
				over.removeAttribute("title")
			}
			if (quick) show(what)
			else timer = setTimeout(() => show(what), REST)
		}
		const out = (event: PointerEvent) => {
			// Off the page. A finger let go is "out" as well
			if (event.relatedTarget || !byMouse(event)) return
			leave()
			hide()
		}
		const focus = (event: FocusEvent) => {
			const el = event.target as Element
			if (!el.matches?.(":focus-visible") || el.matches("input, textarea")) return
			const what = find(el)
			if (what?.el === el) show(what)
		}
		const blur = (event: FocusEvent) => {
			if (event.target === anchor.current) hide()
		}
		const down = (event: PointerEvent) => {
			const open = anchor.current
			from = event.pointerType === "touch" ? { x: event.clientX, y: event.clientY, at: event.timeStamp, open } : null
			hide()
			closed = -Infinity
			held = false
			if (!from) return
			touched = performance.now()
			const what = find(event.target)
			// A menu opens there when held, or right on the press
			if (!what?.el.closest(ACTIVE) || what.el.ariaHasPopup || what.el.closest("[data-hold]")) return
			timer = setTimeout(() => {
				// Being held means something to it already, such as counting on
				if (event.defaultPrevented) return
				held = true
				show(what)
			}, HOLD)
		}
		// Not "click": iPhones send none for plain text
		const up = (event: PointerEvent) => {
			const start = from
			from = null
			if (start) touched = performance.now()
			clearTimeout(timer)
			if (held) {
				timer = setTimeout(hide, LINGER)
				return
			}
			if (!start || !(event.target instanceof Element)) return
			if (event.timeStamp - start.at > SHORT || Math.hypot(event.clientX - start.x, event.clientY - start.y) > STILL) return
			const what = find(event.target)
			// A second tap on it closes it
			if (!what || what.el === start.open || event.target.closest(ACTIVE)) return
			show(what)
			timer = setTimeout(hide, STAY)
		}
		const move = (event: PointerEvent) => {
			if (!from || held || Math.hypot(event.clientX - from.x, event.clientY - from.y) <= STILL) return
			clearTimeout(timer)
		}
		const cancel = () => {
			from = null
			clearTimeout(timer)
			if (held) hide()
			held = false
		}
		const click = (event: MouseEvent) => {
			if (!held) return
			held = false
			event.preventDefault()
			event.stopPropagation()
		}
		const key = (event: KeyboardEvent) => {
			if (event.key !== "Tab" && event.key !== "Shift") hide()
		}
		const capture = { capture: true }
		document.addEventListener("pointerover", enter, capture)
		document.addEventListener("pointerout", out, capture)
		document.addEventListener("focusin", focus)
		document.addEventListener("focusout", blur)
		document.addEventListener("pointerdown", down, capture)
		document.addEventListener("pointermove", move, capture)
		document.addEventListener("pointerup", up, capture)
		document.addEventListener("click", click, capture)
		document.addEventListener("pointercancel", cancel, capture)
		document.addEventListener("keydown", key, capture)
		return () => {
			clearTimeout(timer)
			leave()
			document.removeEventListener("pointerover", enter, capture)
			document.removeEventListener("pointerout", out, capture)
			document.removeEventListener("focusin", focus)
			document.removeEventListener("focusout", blur)
			document.removeEventListener("pointerdown", down, capture)
			document.removeEventListener("pointermove", move, capture)
			document.removeEventListener("pointerup", up, capture)
			document.removeEventListener("click", click, capture)
			document.removeEventListener("pointercancel", cancel, capture)
			document.removeEventListener("keydown", key, capture)
		}
	}, [])

	return (
		<AnimatePresence>
			{shown && <Bubble key="tooltip" text={shown.text} el={shown.el} reduce={!!reduce} gone={() => setShown(null)} />}
		</AnimatePresence>
	)
}

function Bubble({
	el,
	text,
	reduce,
	gone,
}: {
	el: HTMLElement
	text: string
	reduce: boolean
	/** What it belongs to has left the page */
	gone: () => void
}) {
	const popup = useRef<HTMLDivElement>(null)
	const anchor = useMemo(() => ({ current: el }), [el])
	useOnScreen({ open: true, anchor, popup, middle: true, over: true })

	// From one thing to the next it glides over
	const x = useMotionValue(0)
	const y = useMotionValue(0)
	const last = useRef<{ left: number; top: number } | null>(null)
	useLayoutEffect(() => {
		const { left, top } = popup.current!.style
		const now = { left: parseFloat(left), top: parseFloat(top) }
		const was = last.current
		last.current = now
		if (!was || reduce) return
		x.set(x.get() + was.left - now.left)
		y.set(y.get() + was.top - now.top)
		const moves = [animate(x, 0, SPRING), animate(y, 0, SPRING)]
		return () => moves.forEach((move) => move.stop())
	}, [el, reduce, x, y])

	const leave = useEffectEvent(gone)
	useEffect(() => {
		const page = new MutationObserver(() => {
			if (!el.isConnected) leave()
		})
		page.observe(document.body, { childList: true, subtree: true })
		return () => page.disconnect()
	}, [el])

	return (
		<motion.div
			ref={popup}
			popover="manual"
			role="tooltip"
			style={{ x, y }}
			initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
			animate={{ opacity: 1, scale: 1 }}
			exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
			transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: 0.12 } }}
			className="pointer-events-none fixed inset-auto z-50 m-0 w-max overflow-hidden whitespace-pre-line break-words rounded-lg border border-ink/10 bg-zinc-950/95 px-2.5 py-1.5 text-sm text-zinc-100 shadow-[0_12px_32px_-10px_var(--amhra-shade)] backdrop-blur-md"
		>
			{text}
		</motion.div>
	)
}
