"use client"
import { useEffect, useEffectEvent, useId, useRef, useState } from "react"
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion"
import { FINE, SPRING } from "@/components/shared/slide-highlight"
import { Spinner } from "@/components/shared/spinner"

// The border around the pointer, in px from its middle
const RADIUS = 19
const STROKE = 2.5

/** The border, filled as far as the loading under the pointer has come */
function Filling({ share, reduce }: { share: MotionValue<number>; reduce: boolean | null }) {
	const id = useId()
	const dash = useTransform(share, (now) => `${now * 100} 100`)
	// A round end would show as a dot at nothing
	const opacity = useTransform(share, [0, 0.01], [0, 1])
	return (
		<motion.svg
			viewBox="-20 -20 40 40"
			className="absolute inset-0 size-10 -rotate-90"
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: reduce ? 0 : 0.15 }}
		>
			<defs>
				<linearGradient id={id} gradientUnits="userSpaceOnUse" x1={-RADIUS} y1={-RADIUS} x2={RADIUS} y2={RADIUS}>
					{["a", "c", "d", "b"].map((light, i) => (
						<stop key={light} offset={i / 3} stopColor={`rgb(var(--amhra-glow-${light}))`} />
					))}
				</linearGradient>
			</defs>
			<circle r={RADIUS} fill="none" className="stroke-ink/15" strokeWidth={STROKE} />
			<motion.circle
				r={RADIUS}
				fill="none"
				stroke={`url(#${id})`}
				strokeWidth={STROKE}
				strokeLinecap="round"
				pathLength={100}
				style={{ strokeDasharray: dash, opacity }}
			/>
		</motion.svg>
	)
}

/**
 * Turns the mouse pointer into Amhra's loading animation over anything that
 * is still loading, which is marked with `data-loading`. With `data-progress`
 * (0 to 1) on it as well, its border fills up that far. One of these serves the
 * whole page.
 */
export function LoadingCursor() {
	const reduce = useReducedMotion()
	const holder = useRef<HTMLDivElement>(null)
	const [over, setOver] = useState(false)
	const [known, setKnown] = useState(false)
	const share = useMotionValue(0)
	const fill = useEffectEvent((to: number, fresh: boolean) => {
		// Something else under the pointer shows its own progress at once
		if (reduce || fresh) share.jump(to)
		else animate(share, to, { ...SPRING, ...FINE })
	})

	useEffect(() => {
		const root = document.documentElement
		let at: { x: number; y: number } | null = null
		let frame = 0
		let last: Element | null = null
		const look = () => {
			frame = 0
			const under = at && document.elementFromPoint(at.x, at.y)
			const loading = under?.closest<HTMLElement>("[data-loading]") ?? null
			const progress = loading?.dataset.progress
			root.toggleAttribute("data-loading-cursor", !!loading)
			setOver(!!loading)
			// It keeps its border while it goes away
			if (loading) setKnown(progress !== undefined)
			if (progress !== undefined) fill(Number(progress), loading !== last)
			last = loading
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
			attributeFilter: ["data-loading", "data-progress"],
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
						className="absolute -left-5 -top-5 grid size-10 place-items-center rounded-full bg-zinc-950/90 shadow-[0_2px_10px_rgb(0_0_0/0.5),0_0_16px_-2px_rgb(124_108_255/0.55)] ring-1 ring-ink/15"
					>
						<AnimatePresence>{known && <Filling key="filling" share={share} reduce={reduce} />}</AnimatePresence>
						<Spinner decorative className="h-7 w-7 lg:h-7 lg:w-7" />
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	)
}
