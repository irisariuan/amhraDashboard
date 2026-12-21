"use client"
import { useEffect, useRef } from "react"
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion"
import { motionBlur } from "@/components/shared/motion-blur"

type Field = HTMLInputElement | HTMLTextAreaElement

// Fields that say where their caret is; the others keep the browser's own
const FIELDS =
	'input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="tel"], textarea'
// What makes text wrap and sit the way it does in the field
const COPIED = [
	"boxSizing",
	"borderWidth",
	"borderStyle",
	"padding",
	"fontFamily",
	"fontSize",
	"fontWeight",
	"fontStyle",
	"fontStretch",
	"fontVariantNumeric",
	"fontFeatureSettings",
	"fontKerning",
	"letterSpacing",
	"wordSpacing",
	"lineHeight",
	"textAlign",
	"textIndent",
	"textTransform",
	"tabSize",
] as const
const GLIDE = { type: "spring", stiffness: 2600, damping: 85, mass: 0.7 } as const
// It swings a little past its height and back
const APPEAR = { type: "spring", stiffness: 620, damping: 19, mass: 0.7 } as const
// How long (ms) the caret stays lit after it moved, before it starts to blink
const LIT = 450
// Frames its place must stay the same before the caret shows up
const SETTLED = 2

/** Where the caret is, from the top left of the field, found with a hidden copy */
function measure(field: Field, copy: HTMLElement, at: number) {
	const style = getComputedStyle(field)
	const many = field instanceof HTMLTextAreaElement
	for (const name of COPIED) copy.style[name] = style[name]
	// Without the scrollbar, which takes room from the text but not from the copy
	const bar = field.offsetWidth - field.clientWidth - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth)
	copy.style.width = `${field.offsetWidth - (many ? Math.max(bar, 0) : 0)}px`
	copy.style.whiteSpace = many ? "pre-wrap" : "pre"
	copy.style.overflowWrap = many ? "break-word" : "normal"
	// The last character has no width, so the end of the text has a place too
	copy.textContent = `${field.value}\u200b`
	const range = document.createRange()
	range.setStart(copy.firstChild!, at)
	range.setEnd(copy.firstChild!, at + 1)
	const box = copy.getBoundingClientRect()
	const spot = range.getClientRects()[0] ?? range.getBoundingClientRect()
	const height = parseFloat(style.fontSize) * 1.25
	return {
		x: spot.left - box.left - field.scrollLeft,
		// One line sits in the middle of its field, whatever its height
		y: (many ? spot.top - box.top + spot.height / 2 - field.scrollTop : field.offsetHeight / 2) - height / 2,
		height,
	}
}

/**
 * Amhra's text caret: a thin bar in the icon's colours with a soft glow. It
 * glides to where you type and lights up while it moves. One of these serves
 * every text field on the page. Touch screens, number and password fields and
 * text still being composed (Chinese, Japanese, Korean) keep the browser's
 * caret, tinted to match.
 */
export function GlowCaret() {
	const reduce = useReducedMotion()
	const frame = useRef<HTMLDivElement>(null)
	const bar = useRef<HTMLDivElement>(null)
	const copy = useRef<HTMLDivElement>(null)
	const x = useMotionValue(0)
	const y = useMotionValue(0)
	const grow = useMotionValue(0)

	useEffect(() => {
		if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(forced-colors: active)").matches) return
		const holder = frame.current!
		let field: Field | null = null
		let loop = 0
		let composing = false
		let before = ""
		let moved = 0
		// Frames without a change, and whether the caret may show yet
		let still = 0
		let shown = false

		const hide = () => {
			holder.style.visibility = "hidden"
			before = ""
			shown = false
			grow.jump(reduce ? 1 : 0)
		}
		const look = (now: number) => {
			loop = requestAnimationFrame(look)
			if (!field || !bar.current || !copy.current) return
			const at = field.selectionStart
			const busy = composing || field.readOnly || field.disabled || at === null || at !== field.selectionEnd
			if (busy || !document.hasFocus()) {
				if (before) hide()
				field.removeAttribute("data-glow-caret")
				return
			}
			const box = field.getBoundingClientRect()
			const scale = box.width / field.offsetWidth || 1
			const key = [at, field.scrollLeft, field.scrollTop, field.offsetWidth, field.offsetHeight, field.value].join("\n")
			field.setAttribute("data-glow-caret", "")
			if (key === before) still++
			else {
				const spot = measure(field, copy.current, at)
				bar.current.style.height = `${spot.height}px`
				// It shows up in its place; only later moves glide
				if (!shown || reduce) {
					x.jump(spot.x)
					y.jump(spot.y)
				} else {
					animate(x, spot.x, GLIDE)
					animate(y, spot.y, GLIDE)
					motionBlur(bar.current)
				}
				before = key
				moved = now
				still = 0
				bar.current.dataset.lit = ""
			}
			if (now - moved > LIT) delete bar.current.dataset.lit
			// After a click the browser may first put the caret somewhere else, so
			// it stays hidden until its place has settled
			if (!shown) {
				if (still < SETTLED) return
				shown = true
				// Then it shoots up from its middle, with a flash of its glow
				moved = now
				bar.current.dataset.lit = ""
				if (reduce) grow.jump(1)
				else animate(grow, 1, APPEAR)
			}
			holder.style.transform = `translate(${box.left}px, ${box.top}px) scale(${scale})`
			// Hidden with its spot: scrolled out of the field, or under something
			const px = box.left + x.get() * scale
			const py = box.top + (y.get() + bar.current.offsetHeight / 2) * scale
			const inside = px >= box.left && px <= box.right && py >= box.top && py <= box.bottom
			const seen = inside && document.elementFromPoint(Math.min(px, box.right - 1), py) === field
			holder.style.visibility = seen ? "visible" : "hidden"
		}
		const leave = () => {
			cancelAnimationFrame(loop)
			hide()
			field?.removeAttribute("data-glow-caret")
			field = null
			composing = false
		}
		const enter = () => {
			const target = document.activeElement
			if (target === field) return
			if (field) leave()
			if (!target?.matches(FIELDS)) return
			field = target as Field
			field.setAttribute("data-glow-caret", "")
			loop = requestAnimationFrame(look)
		}
		// A click moves the caret at once: gone from the old place, there in the new
		const press = (event: PointerEvent) => {
			if (event.target === field) hide()
		}
		const compose = (event: Event) => {
			composing = event.type === "compositionstart"
		}
		enter()
		document.addEventListener("focusin", enter)
		document.addEventListener("focusout", leave)
		document.addEventListener("pointerdown", press, true)
		document.addEventListener("compositionstart", compose)
		document.addEventListener("compositionend", compose)
		return () => {
			leave()
			document.removeEventListener("focusin", enter)
			document.removeEventListener("focusout", leave)
			document.removeEventListener("pointerdown", press, true)
			document.removeEventListener("compositionstart", compose)
			document.removeEventListener("compositionend", compose)
		}
	}, [reduce, x, y, grow])

	return (
		<div aria-hidden className="pointer-events-none">
			<div ref={copy} className="invisible fixed left-0 top-0 -z-50" />
			<div ref={frame} className="invisible fixed left-0 top-0 z-[2147483647] origin-top-left">
				<motion.div ref={bar} style={{ x, y, scaleY: grow }} className="amhra-caret absolute left-0 top-0 -ml-px w-0.5" />
			</div>
		</div>
	)
}
