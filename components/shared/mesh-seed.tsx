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
