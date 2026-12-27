"use client"
import { useRef, useState } from "react"
import { AnimatePresence, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"
import { useLoadingEnd } from "@/components/shared/loading-end"
import { Moving } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"
import { Spinner } from "@/components/shared/spinner"

const PLACE = "absolute inset-0 flex items-center justify-center"

/** The loading animation of a button. Zooms away when the button is done */
export function ButtonSpinner() {
	const icon = useRef<HTMLSpanElement>(null)
	useLoadingEnd(icon, "icon")
	return (
		<span ref={icon} className="grid">
			<Spinner decorative className="h-4 w-4 lg:h-4 lg:w-4" />
		</span>
	)
}

/**
 * An icon that makes way for Amhra's loading animation, in the same spot: it
 * swipes out to the right while the other comes in from the left. When loading
 * ends, the icon is back at once and the loader zooms away over it. Loading
 * that ends early turns the icon back mid-way.
 */
export function IconSwap({
	loading,
	whole,
	children,
}: {
	loading: boolean
	/** The icon has its button to itself, and swipes from edge to edge of it. The button must be `relative` and keep its own size */
	whole?: boolean
	children: React.ReactNode
}) {
	const reduce = useReducedMotion()
	// Loading from the start, the loader simply stands there
	const [atFirst, setAtFirst] = useState(loading)
	if (atFirst && !loading) setAtFirst(false)
	const transition = reduce ? { duration: 0 } : SPRING
	const lane = (
		<span className={cn("pointer-events-none absolute overflow-clip", whole ? "inset-px" : "-inset-1")}>
			<AnimatePresence>
				{!loading && (
					<Moving key="icon" as="span" initial={false} animate={{ x: 0 }} exit={{ x: reduce ? 0 : "100%" }} transition={transition} className={PLACE}>
						{children}
					</Moving>
				)}
			</AnimatePresence>
			{/* Not in there: it leaves with its own animation */}
			{loading && (
				<Moving as="span" initial={atFirst || reduce ? false : { x: "-100%" }} animate={{ x: 0 }} transition={transition} className={PLACE}>
					<ButtonSpinner />
				</Moving>
			)}
		</span>
	)
	if (whole) return lane
	return (
		<span className="relative flex shrink-0">
			{/* Holds the place, so that the words beside it stay where they are */}
			<span aria-hidden className="invisible flex">
				{children}
			</span>
			{lane}
		</span>
	)
}
