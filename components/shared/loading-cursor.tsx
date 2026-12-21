"use client"
import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { SPRING } from "@/components/shared/slide-highlight"
import { Spinner } from "@/components/shared/spinner"

/**
 * Turns the mouse pointer into Amhra's loading animation over anything that
 * is still loading, which is marked with `data-loading`. One of these serves
 * the whole page.
 */
export function LoadingCursor() {
	const reduce = useReducedMotion()
	const holder = useRef<HTMLDivElement>(null)
	const [over, setOver] = useState(false)

	useEffect(() => {
		const root = document.documentElement
		let at: { x: number; y: number } | null = null
		let frame = 0
		const look = () => {
			frame = 0
			const under = at && document.elementFromPoint(at.x, at.y)
			const loading = !!under?.closest("[data-loading]")
			root.toggleAttribute("data-loading-cursor", loading)
			setOver(loading)
		}
		const soon = () => {
			frame ||= requestAnimationFrame(look)
		}
		const move = (event: PointerEvent) => {
			at = event.pointerType === "mouse" ? { x: event.clientX, y: event.clientY } : null
			if (at && holder.current) holder.current.style.transform = `translate(${at.x}px, ${at.y}px)`
			soon()
		}
		const leave = () => {
			at = null
			soon()
		}
		// Things also start and finish loading under a pointer that stands still
		const changes = new MutationObserver((list) => {
			if (at && list.some((change) => !holder.current?.contains(change.target))) soon()
		})
		changes.observe(document.body, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ["data-loading"],
		})
		document.addEventListener("pointermove", move, { capture: true, passive: true })
		document.addEventListener("scroll", soon, { capture: true, passive: true })
		root.addEventListener("pointerleave", leave)
		return () => {
			cancelAnimationFrame(frame)
			changes.disconnect()
			root.removeAttribute("data-loading-cursor")
			document.removeEventListener("pointermove", move, { capture: true })
			document.removeEventListener("scroll", soon, { capture: true })
			root.removeEventListener("pointerleave", leave)
		}
	}, [])

	return (
		<div ref={holder} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[2147483647]">
			<AnimatePresence>
				{over && (
					<motion.div
						initial={{ scale: 0.3, opacity: 0 }}
						animate={{ scale: 1, opacity: 1 }}
						exit={{ scale: 0.3, opacity: 0 }}
						transition={reduce ? { duration: 0 } : { ...SPRING, opacity: { duration: 0.1 } }}
						// On dark glass, so its colours show on any background
						className="absolute -left-5 -top-5 grid size-10 place-items-center rounded-full bg-zinc-950/90 shadow-[0_2px_10px_rgb(0_0_0/0.5),0_0_16px_-2px_rgb(124_108_255/0.55)] ring-1 ring-white/15"
					>
						<Spinner decorative className="h-7 w-7 lg:h-7 lg:w-7" />
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	)
}
