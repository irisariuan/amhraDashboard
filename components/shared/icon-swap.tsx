"use client"
import { AnimatePresence, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"
import { Moving } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"
import { Spinner } from "@/components/shared/spinner"

/**
 * An icon that makes way for Amhra's loading animation, in the same spot: one
 * swipes out to the right while the other comes in from the left. Both ride
 * springs, so loading that ends early turns them back mid-way.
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
	const lane = (
		<span className={cn("pointer-events-none absolute overflow-clip", whole ? "inset-px" : "-inset-1")}>
			<AnimatePresence initial={false}>
				<Moving
					as="span"
					key={loading ? "loader" : "icon"}
					initial={{ x: reduce ? 0 : "-100%" }}
					animate={{ x: 0 }}
					exit={{ x: reduce ? 0 : "100%" }}
					transition={reduce ? { duration: 0 } : SPRING}
					className="absolute inset-0 flex items-center justify-center"
				>
					{loading ? <Spinner decorative className="h-4 w-4 lg:h-4 lg:w-4" /> : children}
				</Moving>
			</AnimatePresence>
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
