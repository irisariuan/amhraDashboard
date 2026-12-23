"use client"
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion, type MotionValue } from "framer-motion"
import { useCallback, useEffect, useEffectEvent, useRef, useState, type RefObject } from "react"
import { DAMPED_SPRING, FINE, SOFT_SPRING } from "@/components/shared/slide-highlight"

/** The part of a slider that is shown: from this share of it on, this much larger */
export interface SliderView {
	from: number
	zoom: number
}

/** Where on the shown part (0 to 1, or beyond it) a share of the whole is */
export const toView = (share: number, { from, zoom }: SliderView) => (share - from) * zoom

// Holding still this long (ms) looks closer; moving further than this (px) is not still
export const HOLD = 450
export const STILL = 3
/** Further than this (px) from a slider, the pointer counts as off it */
export const AWAY = 36
const CLOSEST = 8
// With steps it goes on until each has its own dot, though not beyond this
export const CLOSEST_STEPS = 24
// Close enough once a step is this wide (px); nearer than this is not worth it
export const STEP_ROOM = 14
export const WORTH = 1.4
// Held this near an end (px), the view moves along, at most this fast (px a frame)
const EDGE = 22
const PAN = 6
// Moving this far (px) as it zooms in is a drag, not a hand that shakes
const SHAKE = 6
// The view gone along, the thumb gets under the pointer by losing this much of what is left each frame
const CATCH = 0.2

const clamp = (n: number, least: number, most: number) => Math.min(Math.max(n, least), Math.max(most, least))

/**
 * Holding a slider still zooms in around the pointer, for a finer choice, and
 * letting go zooms back out. So does holding it off the slider (`away`), where
 * the value stays although it is no longer under the pointer. `at` is always
 * where the pointer is on the shown part, from 0 to 1.
 */
export function useSliderZoom({
	length,
	step,
	rest,
	thumb,
	onPan,
}: {
	/** How long the slider is, in px */
	length: number | RefObject<HTMLElement | null>
	/** The smallest change, as a share of the whole. Without it, any */
	step?: number
	/** The share the thumb rests on beside the pointer, so that zooming in brings it under the pointer */
	rest: () => number
	/** Where the thumb is drawn, as a share of the whole. While `gliding()`, it is moved from here */
	thumb: MotionValue<number>
	/** The view moved under a pointer that did not */
	onPan: () => void
}): {
	view: MotionValue<SliderView>
	toShare: (at: number) => number
	press: (at: number) => void
	move: (at: number, away: boolean) => void
	release: (share: number) => void
	/** The view goes along with the pointer held at an end, and the thumb stays under it, not on each step in turn */
	gliding: () => boolean
} {
	const reduce = useReducedMotion()
	const depth = useMotionValue(0)
	const view = useMotionValue<SliderView>({ from: 0, zoom: 1 })
	// This share of the whole stays at this place while the zoom changes
	const anchor = useRef({ share: 0, at: 0 })
	const pointer = useRef<{ at: number; still: number; since: number; away: boolean } | null>(null)
	// Zoomed back out in mid-drag, a pointer at `at` stands for the place `to`. From
	// there on both ends can still be reached
	const pivot = useRef<{ at: number; to: number } | null>(null)
	// This share is kept while it does so
	const kept = useRef<number | null>(null)
	// Zooming in, this share is on its way to the pointer. Until it is there, moving changes nothing
	const coming = useRef<{ share: number; from: number } | null>(null)
	// How far the thumb still is from the pointer as the view goes along
	const glide = useRef<number | null>(null)
	const gliding = useCallback(() => glide.current !== null, [])
	const [pressed, setPressed] = useState(false)

	const px = () => (typeof length === "number" ? length : (length.current?.getBoundingClientRect().width ?? 0)) || 1
	const look = () => {
		const zoom = Math.max(Math.exp(depth.get()), 1)
		const { share, at } = anchor.current
		view.set({ from: clamp(share - at / zoom, 0, 1 - 1 / zoom), zoom })
		if (kept.current !== null && pointer.current) pivot.current = { at: pointer.current.at, to: clamp(toView(kept.current, view.get()), 0, 1) }
		if (zoom === 1) kept.current = null
	}
	useMotionValueEvent(depth, "change", look)
	const placeOf = (at: number) => {
		const turn = pivot.current
		if (!turn || at === turn.at) return turn?.to ?? at
		return at > turn.at ? turn.to + ((at - turn.at) * (1 - turn.to)) / (1 - turn.at) : (turn.to * at) / turn.at
	}
	const under = (at: number) => view.get().from + placeOf(at) / view.get().zoom
	const toShare = (at: number) => coming.current?.share ?? under(at)
	const zoomTo = (zoom: number) => {
		if (reduce) depth.jump(Math.log(zoom))
		else animate(depth, Math.log(zoom), { ...SOFT_SPRING, ...FINE })
	}

	// Near an end that has more beyond it, the view goes along
	const along = useEffectEvent(() => {
		if (pan() || glide.current === null) return
		glide.current = null
		// Onto the step it has come to
		if (reduce) thumb.jump(rest())
		else animate(thumb, rest(), { ...DAMPED_SPRING, ...FINE })
	})
	const pan = () => {
		const now = pointer.current
		const { from, zoom } = view.get()
		if (!now || zoom < WORTH || kept.current !== null) return false
		if (coming.current !== null) {
			if (depth.isAnimating()) return false
			coming.current = null
		}
		const place = placeOf(now.at)
		const long = px()
		const edge = Math.min(EDGE / long, 0.2)
		const into = place < edge ? place / edge - 1 : place > 1 - edge ? 1 - (1 - place) / edge : 0
		const to = clamp(from + (clamp(into, -1, 1) * PAN) / long / zoom, 0, 1 - 1 / zoom)
		if (!into || Math.abs(to - from) < 1e-9) return false
		now.since = performance.now()
		anchor.current = { share: to + place / zoom, at: place }
		look()
		glide.current = (glide.current ?? thumb.get() - anchor.current.share) * (1 - CATCH)
		onPan()
		thumb.jump(anchor.current.share + glide.current)
		return true
	}
	const closer = useEffectEvent((time: number) => {
		const now = pointer.current
		if (!now || time - now.since < HOLD) return
		if (now.away) {
			if (view.get().zoom < 1.01 || kept.current !== null) return
			const share = toShare(now.at)
			coming.current = null
			kept.current = share
			anchor.current = { share, at: placeOf(now.at) }
			zoomTo(1)
			return
		}
		if (view.get().zoom > 1.01) return
		const zoom = step ? Math.min(CLOSEST_STEPS, STEP_ROOM / (step * px())) : CLOSEST
		if (zoom < WORTH) return
		coming.current = { share: rest(), from: now.at }
		anchor.current = { share: coming.current.share, at: placeOf(now.at) }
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
			pointer.current = { at, still: at, since: performance.now(), away: false }
			pivot.current = null
			kept.current = null
			coming.current = null
			setPressed(true)
		},
		move(at, away) {
			const now = pointer.current
			if (!now) return
			if (coming.current) {
				const there = Math.abs(under(now.at) - coming.current.share) <= (step ? step / 2 : 0.002)
				const dragged = Math.abs(at - coming.current.from) * px() > SHAKE
				if (!depth.isAnimating() || (there && dragged)) coming.current = null
			}
			// While it zooms, the place under the pointer stays under it
			const share = toShare(at)
			now.at = at
			if (kept.current !== null) {
				kept.current = share
				pivot.current = { at, to: clamp(toView(share, view.get()), 0, 1) }
			}
			if (depth.isAnimating()) anchor.current = { share, at: placeOf(at) }
			if (away !== now.away) {
				now.away = away
				now.since = performance.now()
			}
			if (Math.abs(at - now.still) * px() <= STILL) return
			now.still = at
			now.since = performance.now()
		},
		release(share) {
			if (!pointer.current) return
			pointer.current = null
			setPressed(false)
			kept.current = null
			pivot.current = null
			coming.current = null
			glide.current = null
			// It may have begun to zoom without having drawn it yet
			if (depth.get() === 0 && !depth.isAnimating()) return
			anchor.current = { share, at: clamp(toView(share, view.get()), 0, 1) }
			zoomTo(1)
		},
		gliding,
	}
}
