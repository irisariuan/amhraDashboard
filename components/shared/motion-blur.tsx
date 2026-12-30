"use client"
import { useCallback, useRef } from "react"
import { motion, type HTMLMotionProps } from "framer-motion"

// Blur per px moved in a frame, like a camera shutter open for part of it
const SHUTTER = 0.26
// The strongest blur (standard deviation, px)
const MOST = 10
// Blur in steps of this many px, so a few filters serve every element
const STEP = 0.5
// Frames without movement before an element is let go
const REST = 6

// Safari, and every browser on an iPhone or iPad. SVG filters are worked out
// there without the graphics chip, again for each frame, which stutters; its
// own blur() is quick, only not in one direction
const webkit = () => typeof navigator !== "undefined" && navigator.vendor.startsWith("Apple")

const made = new Set<string>()

/**
 * The CSS filter that smears an element sideways by `x` and up and down by
 * `y` px. CSS blur() only blurs all ways, so this uses small SVG filters,
 * made the first time each strength is needed.
 */
export function smear(x: number, y: number, large: boolean): string {
	const steps = [x, y].map((v) => Math.round(Math.min(v, MOST) / STEP))
	// So little can't be seen, but switching it on and off makes a small element flicker
	if (steps[0] < 2 && steps[1] < 2) return ""
	if (webkit()) {
		// Weaker, as it also blurs across the way
		const blur = Math.hypot(steps[0], steps[1]) * STEP * 0.4
		return blur < 0.5 ? "" : `blur(${blur}px)`
	}
	const id = `amhra-smear-${steps.join("-")}${large ? "-l" : ""}`
	if (!made.has(id)) {
		made.add(id)
		const holder = document.createElement("div")
		// Room around the element for the smear, as a share of its size
		const room = large ? 12 : 100
		holder.innerHTML = `<svg aria-hidden="true" style="position:absolute;width:0;height:0"><filter id="${id}" x="-${room}%" y="-${room}%" width="${100 + room * 2}%" height="${100 + room * 2}%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${steps[0] * STEP} ${steps[1] * STEP}"/></filter></svg>`
		document.body.append(holder.firstElementChild!)
	}
	return `url(#${id})`
}

interface Moving {
	x: number
	y: number
	still: number
	filter: string
}
const moving = new Map<HTMLElement, Moving>()
let frame = 0
let last = 0

function step(now: number) {
	const frames = Math.min(Math.max((now - last) / (1000 / 60), 0.5), 4)
	last = now
	// All reading before any writing, so the page is laid out only once
	const places = Array.from(moving, ([el, was]) => {
		const parent = el.parentElement
		if (!parent || !el.isConnected) return { el, was, gone: true as const }
		const a = el.getBoundingClientRect()
		const b = parent.getBoundingClientRect()
		// Measured from its parent, so scrolling the page is not movement
		return { el, was, gone: false as const, a, b, x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top }
	})
	for (const place of places) {
		const { el, was } = place
		if (place.gone) {
			moving.delete(el)
			continue
		}
		const { a, b, x, y } = place
		const dx = Number.isNaN(was.x) ? 0 : Math.abs(x - was.x)
		const dy = Number.isNaN(was.y) ? 0 : Math.abs(y - was.y)
		was.x = x
		was.y = y
		// Leaving at one side and back in at the other is no movement
		if (dx > b.width * 0.9) continue
		const amount = (far: number, size: number) => Math.min((far / frames) * SHUTTER, size * 0.35)
		const filter = smear(amount(dx, a.width), amount(dy, a.height), a.width > 300)
		was.still = dx + dy < 0.1 ? was.still + 1 : 0
		if (filter !== was.filter) {
			was.filter = filter
			el.style.filter = filter
		}
		if (was.still >= REST) moving.delete(el)
	}
	frame = moving.size ? requestAnimationFrame(step) : 0
}

/** Blurs an element along its way for as long as it keeps moving */
export function motionBlur(el: HTMLElement | null) {
	if (!el || moving.has(el)) return
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
	// Popups and dialogs only grow in place, which shows no blur worth its price
	// there, and a filter on a toast would take its glass the page behind it
	if (webkit() && el.matches("[popover], [role=dialog], [data-sonner-toast]")) return
	moving.set(el, { x: Number.NaN, y: Number.NaN, still: 0, filter: "" })
	if (!frame) {
		last = performance.now()
		frame = requestAnimationFrame(step)
	}
}

/** Motion blur for one motion element: spread the result onto it */
export function useMotionBlur<El extends HTMLElement>() {
	const ref = useRef<El>(null)
	const start = useCallback(() => motionBlur(ref.current), [])
	return { ref, onUpdate: start, onLayoutAnimationStart: start }
}

const TAGS = { div: motion.div, span: motion.span, p: motion.p, li: motion.li, tr: motion.tr, tbody: motion.tbody }

/** A motion element that blurs along its way whenever it moves */
export function Moving({
	as = "div",
	ref: outer,
	sharp,
	...props
}: Omit<HTMLMotionProps<"div">, "ref"> & {
	as?: keyof typeof TAGS
	ref?: React.Ref<HTMLElement>
	/** No blur, for when there are too many of them at once */
	sharp?: boolean
}) {
	const inner = useRef<HTMLElement | null>(null)
	const ref = useCallback(
		(el: HTMLElement | null) => {
			inner.current = el
			if (typeof outer === "function") return outer(el)
			if (outer) outer.current = el
		},
		[outer],
	)
	const start = useCallback(() => motionBlur(inner.current), [])
	// The tags differ only in their element type, which nothing here uses
	const Tag = TAGS[as] as typeof motion.div
	return (
		<Tag
			{...props}
			ref={ref as React.Ref<HTMLDivElement>}
			onUpdate={sharp ? undefined : start}
			onLayoutAnimationStart={sharp ? undefined : start}
		/>
	)
}
