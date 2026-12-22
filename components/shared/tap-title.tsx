"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, useReducedMotion } from "framer-motion"

import { Moving } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"
import { useOnScreen } from "@/hooks/use-on-screen"

// A tap is short (ms) and stays in place (px)
const SHORT = 500
const STILL = 10
// How long (ms) the words stay
const STAY = 6000

// A tap on these does something already
const ACTIVE = "a, button, input, select, textarea, label, summary, [role=button], [role=option], [role=tab], [role=slider], [contenteditable]"

/**
 * The words a mouse sees by hovering (`title`: a whole error, a cut-off name)
 * for fingers: a tap on such a text shows them in a bubble. Once per page.
 */
export function TapTitle() {
	const reduce = useReducedMotion()
	const [shown, setShown] = useState<{ el: HTMLElement; text: string } | null>(null)
	const anchor = useRef<HTMLElement | null>(null)
	const popup = useRef<HTMLDivElement>(null)
	useOnScreen({ open: !!shown, anchor, popup })

	useEffect(() => {
		let from: { x: number; y: number; at: number; open: Element | null } | null = null
		const down = (event: PointerEvent) => {
			from = event.pointerType === "touch" ? { x: event.clientX, y: event.clientY, at: event.timeStamp, open: anchor.current } : null
			anchor.current = null
			setShown(null)
		}
		// Not "click": iPhones send none for plain text
		const up = (event: PointerEvent) => {
			const start = from
			from = null
			if (!start || !(event.target instanceof Element)) return
			if (event.timeStamp - start.at > SHORT || Math.hypot(event.clientX - start.x, event.clientY - start.y) > STILL) return
			const el = event.target.closest<HTMLElement>("[title]")
			// A second tap on it closes it
			if (!el?.title || el === start.open || event.target.closest(ACTIVE)) return
			anchor.current = el
			setShown({ el, text: el.title })
		}
		const scroll = () => (from = null)
		document.addEventListener("pointerdown", down, true)
		document.addEventListener("pointerup", up, true)
		document.addEventListener("pointercancel", scroll, true)
		return () => {
			document.removeEventListener("pointerdown", down, true)
			document.removeEventListener("pointerup", up, true)
			document.removeEventListener("pointercancel", scroll, true)
		}
	}, [])

	useEffect(() => {
		if (!shown) return
		const timer = setTimeout(() => {
			anchor.current = null
			setShown(null)
		}, STAY)
		return () => clearTimeout(timer)
	}, [shown])

	return (
		<AnimatePresence>
			{shown && (
				<Moving
					key={shown.text}
					ref={popup}
					popover="manual"
					role="status"
					initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
					animate={{ opacity: 1, scale: 1 }}
					exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
					transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: 0.12 } }}
					className="pointer-events-none fixed inset-auto m-0 w-max overflow-hidden whitespace-pre-line break-words rounded-lg border border-ink/10 bg-zinc-950/95 px-3 py-2 text-sm text-zinc-100 shadow-[0_12px_32px_-10px_var(--amhra-shade)] backdrop-blur-md"
				>
					{shown.text}
				</Moving>
			)}
		</AnimatePresence>
	)
}
