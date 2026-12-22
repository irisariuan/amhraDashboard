"use client"
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion, type MotionValue } from "framer-motion"
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react"
import { SOFT_SPRING } from "@/components/shared/slide-highlight"

/** The part of a slider that is shown: from this share of it on, this much larger */
export interface SliderView {
	from: number
	zoom: number
}

/** Where on the shown part (0 to 1, or beyond it) a share of the whole is */
export const toView = (share: number, { from, zoom }: SliderView) => (share - from) * zoom

// Holding still this long (ms) looks closer; moving further than this (px) is not still
const HOLD = 450
const STILL = 3
const CLOSEST = 8
// Close enough once a step is this wide (px); nearer than this is not worth it
const STEP_ROOM = 14
const WORTH = 1.4
// Held this near an end (px), the view moves along, at most this fast (px a frame)
const EDGE = 22
const PAN = 6

const clamp = (n: number, least: number, most: number) => Math.min(Math.max(n, least), Math.max(most, least))

/**
 * Holding a slider still zooms in around the pointer, for a finer choice, and
 * letting go zooms back out. `at` is always where the pointer is on the shown
 * part, from 0 to 1.
 */
export function useSliderZoom({
	length,
	step,
	onPan,
}: {
	/** How long the slider is, in px */
	length: number | RefObject<HTMLElement | null>
	/** The smallest change, as a share of the whole. Without it, any */
	step?: number
	/** The view moved under a pointer that did not */
	onPan: () => void
}): {
	view: MotionValue<SliderView>
	toShare: (at: number) => number
	press: (at: number) => void
	move: (at: number) => void
	release: (share: number) => void
} {
	const reduce = useReducedMotion()
	const depth = useMotionValue(0)
	const view = useMotionValue<SliderView>({ from: 0, zoom: 1 })
	// This share of the whole stays at this place while the zoom changes
	const anchor = useRef({ share: 0, at: 0 })
	const pointer = useRef<{ at: number; still: number; since: number } | null>(null)
	const [pressed, setPressed] = useState(false)

	const px = () => (typeof length === "number" ? length : (length.current?.getBoundingClientRect().width ?? 0)) || 1
	const look = () => {
		const zoom = Math.max(Math.exp(depth.get()), 1)
		const { share, at } = anchor.current
		view.set({ from: clamp(share - at / zoom, 0, 1 - 1 / zoom), zoom })
	}
	useMotionValueEvent(depth, "change", look)
	const toShare = (at: number) => view.get().from + at / view.get().zoom
	const zoomTo = (zoom: number) => {
		if (reduce) depth.jump(Math.log(zoom))
		else animate(depth, Math.log(zoom), SOFT_SPRING)
	}

	// Near an end that has more beyond it, the view goes along
	const along = useEffectEvent(() => {
		const now = pointer.current
		const { from, zoom } = view.get()
		if (!now || zoom < WORTH) return
		const long = px()
		const edge = Math.min(EDGE / long, 0.2)
		const into = now.at < edge ? now.at / edge - 1 : now.at > 1 - edge ? 1 - (1 - now.at) / edge : 0
		const to = clamp(from + (clamp(into, -1, 1) * PAN) / long / zoom, 0, 1 - 1 / zoom)
		if (!into || Math.abs(to - from) < 1e-9) return
		anchor.current = { share: to + now.at / zoom, at: now.at }
		look()
		onPan()
	})
	const closer = useEffectEvent((time: number) => {
		const now = pointer.current
		if (!now || time - now.since < HOLD || view.get().zoom > 1.01) return
		const zoom = step ? Math.min(CLOSEST, STEP_ROOM / (step * px())) : CLOSEST
		if (zoom < WORTH) return
		anchor.current = { share: toShare(now.at), at: now.at }
		zoomTo(zoom)
	})
	useEffect(() => {
		if (!pressed) return
		let frame = requestAnimationFrame(function run() {
			closer(performance.now())
			along()
			frame = requestAnimationFrame(run)
		})
		return () => cancelAnimationFrame(frame)
	}, [pressed])

	return {
		view,
		toShare,
		press(at) {
			pointer.current = { at, still: at, since: performance.now() }
			setPressed(true)
		},
		move(at) {
			const now = pointer.current
			if (!now) return
			now.at = at
			// While it zooms, the place under the pointer stays under it
			if (depth.isAnimating()) anchor.current = { share: toShare(at), at }
			if (Math.abs(at - now.still) * px() <= STILL) return
			now.still = at
			now.since = performance.now()
		},
		release(share) {
			if (!pointer.current) return
			pointer.current = null
			setPressed(false)
			if (depth.get() === 0) return
			anchor.current = { share, at: clamp(toView(share, view.get()), 0, 1) }
			zoomTo(1)
		},
	}
}
