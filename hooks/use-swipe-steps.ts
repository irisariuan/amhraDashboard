"use client"
import * as React from "react"
import { animate, useReducedMotion } from "framer-motion"

// px for one step, and px before it counts as a swipe
const STEP = 14
const START = 6
// A wheel has come to rest after this long (ms)
const REST = 160

interface Swipe {
	id: number
	x: number
	y: number
	at: number
	going: boolean
	speed: number
}

/**
 * Changes a field by swiping up and down on it, with a finger or a held mouse,
 * and by a wheel or touchpad once it is in use. Faster goes further, and
 * thrown it runs on for a moment. Sideways still marks text. Spread `on` onto
 * the field, and give it `touch-pan-x` so the page does not scroll along.
 */
export function useSwipeSteps({
	input,
	off,
	begin,
	step,
	end,
}: {
	input: React.RefObject<HTMLInputElement | null>
	off?: boolean
	/** A swipe or a scroll starts, at this place on the screen */
	begin?: (clientX: number) => void
	/** Goes this many steps up, or down if below 0; `speed` in px per ms */
	step: (times: number, speed: number) => void
	/** It has come to rest */
	end?: () => void
}) {
	const reduce = useReducedMotion()
	const [swiping, setSwiping] = React.useState(false)
	const swipe = React.useRef<Swipe | null>(null)
	const swiped = React.useRef(false)
	// Part of a step still left over
	const left = React.useRef(0)
	const glide = React.useRef<{ stop: () => void }>(undefined)
	// A throw outlives the render it began in
	const latest = React.useRef({ step, end })
	React.useLayoutEffect(() => {
		latest.current = { step, end }
	})
	React.useEffect(() => () => glide.current?.stop(), [])

	/** Turns a way in px into whole steps, and keeps the rest for later */
	function travel(px: number, speed: number) {
		left.current += px / STEP
		const whole = Math.trunc(left.current)
		left.current -= whole
		if (whole) latest.current.step(whole, Math.abs(speed))
	}
	function rest() {
		setSwiping(false)
		latest.current.end?.()
	}

	function onPointerDown(event: React.PointerEvent<HTMLInputElement>) {
		glide.current?.stop()
		setSwiping(false)
		swiped.current = false
		if (!event.isPrimary || event.button !== 0 || off) return
		// A quick mouse is off the field before it has moved far enough for a swipe
		event.currentTarget.setPointerCapture(event.pointerId)
		swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, going: false, speed: 0 }
	}
	function onPointerMove(event: React.PointerEvent<HTMLInputElement>) {
		const now = swipe.current
		if (!now || now.id !== event.pointerId) return
		const up = now.y - event.clientY
		if (!now.going) {
			const across = Math.abs(event.clientX - now.x)
			if (Math.abs(up) < START && across < START) return
			if (Math.abs(up) <= across) {
				swipe.current = null
				return
			}
			now.going = true
			swiped.current = true
			left.current = 0
			setSwiping(true)
			begin?.(now.x)
		}
		const time = Math.max(event.timeStamp - now.at, 1)
		now.speed = now.speed * 0.6 + (up / time) * 0.4
		now.y = event.clientY
		now.at = event.timeStamp
		travel(up * (1 + Math.min(Math.abs(now.speed), 3)), now.speed)
	}
	function onPointerUp(event: React.PointerEvent) {
		const now = swipe.current
		if (!now || now.id !== event.pointerId) return
		swipe.current = null
		if (!now.going) return
		const speed = event.timeStamp - now.at > 60 ? 0 : now.speed
		if (Math.abs(speed) < 0.4 || reduce) return rest()
		let last = 0
		glide.current = animate(0, Math.sign(speed) * Math.min(Math.abs(speed), 4) * 110, {
			duration: 0.7,
			ease: [0.1, 0.7, 0.3, 1],
			onUpdate: (at) => {
				travel(at - last, speed)
				last = at
			},
			onComplete: rest,
		})
	}

	const lastWheel = React.useRef(-Infinity)
	const wheel = React.useEffectEvent((event: WheelEvent) => {
		if (document.activeElement !== input.current || event.ctrlKey || off) return
		if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
		event.preventDefault()
		if (event.timeStamp - lastWheel.current > REST) begin?.(event.clientX)
		lastWheel.current = event.timeStamp
		travel(event.deltaMode === 1 ? -Math.sign(event.deltaY) * STEP : -event.deltaY * 0.5, 0)
	})
	React.useEffect(() => {
		const el = input.current
		// React's own wheel listener cannot hold the page still
		const listen = (event: WheelEvent) => wheel(event)
		el?.addEventListener("wheel", listen, { passive: false })
		return () => el?.removeEventListener("wheel", listen)
	}, [input])

	return {
		on: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
		/** Under a finger, or still running on */
		swiping,
		/** Was the last press a swipe, and so no click? */
		wasSwipe: () => swiped.current,
	}
}
