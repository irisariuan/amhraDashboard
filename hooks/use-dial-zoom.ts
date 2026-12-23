"use client"
import { animate, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion"
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react"
import { FINE, SOFT_SPRING } from "@/components/shared/slide-highlight"
import { CLOSEST_STEPS, HOLD, STEP_ROOM, STILL, WORTH } from "@/hooks/use-slider-zoom"

/**
 * Holding a dial still zooms in around its thumb: the ring then is a smaller
 * part of a turn, for a finer choice. Held off the ring for a while, or let go,
 * it zooms back out, and the thumb goes to where the value really is.
 */
export function useDialZoom({
	unit,
	round,
	at,
}: {
	/** One step, in turns */
	unit: number
	/** How long the ring is, in px */
	round: number
	/** Where the thumb is without zoom, in turns */
	at: MotionValue<number>
}): {
	/** How much larger than usual, 1 or more */
	zoom: MotionValue<number>
	/** Where the thumb is drawn, in turns */
	seen: MotionValue<number>
	press: (x: number, y: number) => void
	move: (x: number, y: number, away: boolean) => void
	release: () => void
	/** Whether it began to zoom since this was last asked: what the pointer did up to then counts no more */
	anew: () => boolean
	/** `at` jumped by whole turns, which nobody sees */
	shift: (by: number) => void
} {
	const reduce = useReducedMotion()
	const depth = useMotionValue(0)
	const zoom = useTransform(depth, now => Math.max(Math.exp(now), 1))
	// This place stays where it is while the ring stretches around it
	const anchor = useMotionValue(0)
	const seen = useTransform(() => anchor.get() + (at.get() - anchor.get()) * zoom.get())
	const pointer = useRef<{ x: number; y: number; away: boolean; since: number } | null>(null)
	const began = useRef(false)
	const [pressed, setPressed] = useState(false)

	const zoomTo = (to: number) => {
		if (reduce) depth.jump(Math.log(to))
		else animate(depth, Math.log(to), { ...SOFT_SPRING, ...FINE })
	}
	const held = useEffectEvent((time: number) => {
		const now = pointer.current
		if (!now || time - now.since < HOLD) return
		const close = zoom.get() > 1.01
		if (now.away !== close) return
		const to = now.away ? 1 : Math.min(CLOSEST_STEPS, STEP_ROOM / (unit * round))
		if (!now.away) {
			if (to < WORTH) return
			anchor.jump(at.get())
		}
		began.current = true
		now.since = time
		zoomTo(to)
	})
	useEffect(() => {
		if (!pressed) return
		let frame = requestAnimationFrame(function run() {
			held(performance.now())
			frame = requestAnimationFrame(run)
		})
		return () => cancelAnimationFrame(frame)
	}, [pressed])

	return {
		zoom,
		seen,
		press(x, y) {
			pointer.current = { x, y, away: false, since: performance.now() }
			began.current = false
			setPressed(true)
		},
		move(x, y, away) {
			const now = pointer.current
			if (!now) return
			if (away === now.away && Math.hypot(x - now.x, y - now.y) <= STILL) return
			pointer.current = { x, y, away, since: performance.now() }
		},
		release() {
			if (!pointer.current) return
			pointer.current = null
			setPressed(false)
			if (depth.get() !== 0 || depth.isAnimating()) zoomTo(1)
		},
		anew() {
			const was = began.current
			began.current = false
			return was
		},
		shift: useCallback((by: number) => anchor.jump(anchor.get() + by), [anchor]),
	}
}
