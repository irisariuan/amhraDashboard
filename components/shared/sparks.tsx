"use client"
import { useReducedMotion, type MotionValue } from "framer-motion"
import { useEffect, useEffectEvent, useRef } from "react"

// Room (px) around the element for sparks to fly in
const ROOM = 34
// One spark for this many px, but at most this many at once
const EVERY = 5
const MOST = 5
// Slower than this (px/s) it throws none, such as the thumb of a playing song
const SLOWEST = 45
// Sparks thrown on reaching an end
const BURST = 14
// How fast they fall (px/s²) and slow down (share of the speed left after a second)
const FALL = 190
const DRAG = 0.06

const COLOURS = ["#ffe66d", "#5ce1ff", "#8c9bff", "#c58cff", "#ff8a5c", "#ffffff"]
const LIGHT_COLOURS = ["#ff9354", "#ff5f9e", "#8f6bff", "#2fa4ff", "#1fc9a8", "#6d4df0"]

interface Spark {
	x: number
	y: number
	vx: number
	vy: number
	/** Seconds it has, and has had */
	life: number
	age: number
	size: number
	colour: string
}

/**
 * Sparks thrown off something that moves in its (positioned) parent, back
 * along the way it came, the faster the more. `moves` tells when it moved and
 * `place` where it is then, in px from the parent's corner. With `share` (0 to
 * 1), reaching either end throws a burst.
 */
export function Sparks({ moves, place, share }: { moves: MotionValue; place: () => readonly [number, number]; share?: () => number }) {
	const reduce = useReducedMotion()
	const ref = useRef<HTMLCanvasElement>(null)
	const now = useEffectEvent(() => ({ at: place(), share: share?.() }))

	useEffect(() => {
		const canvas = ref.current
		const pen = canvas?.getContext("2d")
		if (reduce || !canvas || !pen) return
		let sparks: Spark[] = []
		let last: { x: number; y: number; time: number; share?: number } | null = null
		let left = 0
		let frame = 0
		let before = 0
		let fine = 1

		const paint = (time: number) => {
			const passed = Math.min((time - before) / 1000, 0.05)
			before = time
			pen.setTransform(1, 0, 0, 1, 0, 0)
			pen.clearRect(0, 0, canvas.width, canvas.height)
			pen.setTransform(fine, 0, 0, fine, ROOM * fine, ROOM * fine)
			pen.lineCap = "round"
			const slower = DRAG ** passed
			sparks = sparks.filter((spark) => (spark.age += passed) < spark.life)
			for (const spark of sparks) {
				spark.vx *= slower
				spark.vy = spark.vy * slower + FALL * passed
				spark.x += spark.vx * passed
				spark.y += spark.vy * passed
				const rest = 1 - spark.age / spark.life
				// A streak along its way, with a wide faint one as its glow
				const line = (width: number, alpha: number) => {
					pen.globalAlpha = alpha * Math.min(rest * 1.8, 1)
					pen.lineWidth = width
					pen.beginPath()
					pen.moveTo(spark.x, spark.y)
					pen.lineTo(spark.x - spark.vx * 0.035, spark.y - spark.vy * 0.035)
					pen.stroke()
				}
				pen.strokeStyle = spark.colour
				line(spark.size * 3.4 * rest, 0.22)
				line(spark.size * rest, 1)
			}
			frame = sparks.length ? requestAnimationFrame(paint) : 0
		}
		const start = () => {
			if (frame) return
			const box = canvas.parentElement!
			fine = Math.min(window.devicePixelRatio || 1, 2)
			canvas.width = Math.ceil((box.clientWidth + ROOM * 2) * fine)
			canvas.height = Math.ceil((box.clientHeight + ROOM * 2) * fine)
			before = performance.now()
			frame = requestAnimationFrame(paint)
		}
		const fling = (count: number, x: number, y: number, dx: number, dy: number, wide: number, speed: number) => {
			const colours = document.documentElement.classList.contains("light") ? LIGHT_COLOURS : COLOURS
			for (let i = 0; i < count; i++) {
				const way = Math.atan2(-dy, -dx) + (Math.random() - 0.5) * wide
				const fast = speed * (0.35 + Math.random() * 0.9)
				sparks.push({
					x,
					y,
					vx: Math.cos(way) * fast,
					vy: Math.sin(way) * fast - 26,
					life: 0.28 + Math.random() * 0.4,
					age: 0,
					size: 0.9 + Math.random() * 1.1,
					colour: colours[Math.floor(Math.random() * colours.length)],
				})
			}
			start()
		}
		const moved = () => {
			const time = performance.now()
			const { at, share } = now()
			const [x, y] = at
			const was = last
			last = { x, y, time, share }
			if (!was || time - was.time > 120) return
			const dx = x - was.x
			const dy = y - was.y
			const far = Math.hypot(dx, dy)
			const speed = far / Math.max((time - was.time) / 1000, 0.004)
			if (speed < SLOWEST) return
			left += far / EVERY
			const count = Math.min(Math.floor(left), MOST)
			left %= 1
			if (count) fling(count, x, y, dx, dy, 1.7, Math.min(60 + speed * 0.16, 210))
			if (share === undefined || was.share === undefined || share === was.share) return
			if ((share >= 0.999 && was.share < 0.999) || (share <= 0.001 && was.share > 0.001)) fling(BURST, x, y, dx, dy, Math.PI * 1.6, 190)
		}
		// It may also change in the middle of a render, where nothing can be asked yet
		const stop = moves.on("change", () => queueMicrotask(moved))
		return () => {
			stop()
			cancelAnimationFrame(frame)
		}
	}, [moves, reduce])

	return (
		<canvas
			ref={ref}
			aria-hidden
			width={1}
			height={1}
			className="pointer-events-none absolute z-30 max-w-none"
			style={{ left: -ROOM, top: -ROOM, width: `calc(100% + ${ROOM * 2}px)`, height: `calc(100% + ${ROOM * 2}px)` }}
		/>
	)
}
