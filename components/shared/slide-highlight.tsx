"use client"
import { useLayoutEffect, useRef, useState } from "react"
import { AnimatePresence, useReducedMotion, type Transition } from "framer-motion"
import { Moving } from "@/components/shared/motion-blur"
import { cn } from "@/lib/utils"

/**
 * Amhra's springs. A spring starts from wherever the thing is and however
 * fast it is moving, so a new target mid-way turns it smoothly instead of
 * restarting: every animation can be interrupted.
 */
export const SPRING = { type: "spring", stiffness: 520, damping: 38, mass: 0.9 } as const
/** Without any swing past its end, for a thumb that a step holds on to */
export const DAMPED_SPRING = { type: "spring", stiffness: 420, damping: 40, mass: 0.9 } as const
/**
 * To go with a spring on a share of the whole or a number of turns. Framer takes
 * so little for the end already: a step of 0.005 would flash at its goal for a
 * frame, and then set off for it from the start.
 */
export const FINE = { restDelta: 1e-5, restSpeed: 1e-4 } as const
export const SOFT_SPRING = { type: "spring", stiffness: 380, damping: 32, mass: 0.8 } as const

/** Follows a finger closely, still smoothing out jumps */
const HELD_SPRING = { type: "spring", stiffness: 1600, damping: 76, mass: 0.8 } as const

export type Box = { x: number; y: number; width: number; height: number }

// Attributes that mark the current choice in the parts that use this
const WATCHED = ["data-highlighted", "data-state", "aria-current", "aria-selected", "aria-pressed"]

// How long (ms) no choice may be marked before the highlight fades out
const GRACE = 120

/**
 * Finds the element in `container` that matches `selector` and follows it,
 * also when it changes or the layout moves.
 */
function useTarget(self: React.RefObject<HTMLElement | null>, selector: string) {
	const [box, setBox] = useState<Box | null>(null)
	useLayoutEffect(() => {
		const root = self.current?.parentElement
		if (!root) return
		let gone: ReturnType<typeof setTimeout> | undefined
		const measure = () => {
			// Not on the page yet, as in a menu about to open: nothing has a place
			if (!root.offsetWidth) return
			const el = root.querySelector<HTMLElement>(selector)
			if (!el) {
				// Between two choices there can be none for a moment, as in a menu
				// while the pointer crosses over; wait, so it glides, not blinks
				gone ??= setTimeout(() => {
					gone = undefined
					setBox(null)
				}, GRACE)
				return
			}
			clearTimeout(gone)
			gone = undefined
			// Measured against the container, so it scrolls along with it
			const r = el.getBoundingClientRect()
			const c = root.getBoundingClientRect()
			// A menu still growing in is drawn smaller than it is, and flatter
			const across = c.width / root.offsetWidth || 1
			const down = c.height / root.offsetHeight || 1
			const next = {
				x: (r.left - c.left) / across + root.scrollLeft - root.clientLeft,
				y: (r.top - c.top) / down + root.scrollTop - root.clientTop,
				width: r.width / across,
				height: r.height / down,
			}
			setBox((prev) =>
				prev &&
				prev.x === next.x &&
				prev.y === next.y &&
				prev.width === next.width &&
				prev.height === next.height
					? prev
					: next,
			)
		}
		measure()
		const mutations = new MutationObserver(measure)
		mutations.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: WATCHED })
		const sizes = new ResizeObserver(measure)
		sizes.observe(root)
		for (const child of Array.from(root.children)) sizes.observe(child)
		return () => {
			clearTimeout(gone)
			mutations.disconnect()
			sizes.disconnect()
		}
	}, [self, selector])
	return box
}

/**
 * The lighter background behind the current choice, which glides from one
 * choice to the next on a spring. Put it straight inside the positioned
 * (`relative` or `absolute`) element that holds the choices, give the
 * choices `relative z-10`, and point `selector` at the chosen one.
 */
export function SlideHighlight({
	selector,
	className,
	as = "span",
	held,
	spring = SPRING,
	children,
}: {
	selector: string
	className?: string
	/** "li" inside a list, where only list items may sit */
	as?: "span" | "li"
	/** Where a finger holds it; it glides back to the choice once let go */
	held?: Box | null
	spring?: Transition
	/** What it is filled with */
	children?: React.ReactNode
}) {
	const self = useRef<HTMLElement>(null)
	const chosen = useTarget(self, selector)
	const box = held ?? chosen
	const reduce = useReducedMotion()
	const Anchor = as
	return (
		<>
			{/* Finds the element around it; the highlight itself comes and goes */}
			<Anchor ref={self as never} hidden aria-hidden role={as === "li" ? "presentation" : undefined} />
			<AnimatePresence>
				{box && (
					<Moving
						as={as}
						role={as === "li" ? "presentation" : undefined}
						aria-hidden
						// Shows up right where it belongs; only later moves glide
						initial={{ ...box, opacity: 0 }}
						animate={{ ...box, opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={reduce ? { duration: 0 } : { default: held ? HELD_SPRING : spring, opacity: { duration: 0.12 } }}
						className={cn(
							"pointer-events-none absolute left-0 top-0 z-0 rounded-lg bg-ink/10",
							className,
						)}
					>
						{children}
					</Moving>
				)}
			</AnimatePresence>
		</>
	)
}
