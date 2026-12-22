"use client"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { cn } from "@/lib/utils"

/** A span filled with the flowing brand mesh, its content on top */
export function MeshFill({ className, children, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
	return (
		<span className={cn("relative isolate overflow-hidden", className)} {...props}>
			<MeshCanvas className="-z-10" />
			{children}
		</span>
	)
}

/**
 * A flowing colourful edge around its (positioned, clipped) parent, with a
 * tint of the same colours inside. `--amhra-cover` is how much of those is
 * covered; `className` gives the inside its corners, 1px less than the parent's.
 */
export function MeshEdge({ className }: { className?: string }) {
	return (
		<>
			<MeshCanvas />
			<span aria-hidden className={cn("amhra-cover absolute inset-px", className)} />
		</>
	)
}
