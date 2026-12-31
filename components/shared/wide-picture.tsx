"use client"

import { type ReactNode, useEffect, useState } from "react"

import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Picture } from "@/components/ui/picture"
import { hasPlainSides } from "@/lib/plain-sides"
import { showReadable } from "@/lib/readable-picture"
import { cn } from "@/lib/utils"

/** Which pictures are a square cover between bars, for one that is shown again to be right at once */
const squares = new Map<string, boolean>()
const MAX = 1000

/**
 * A video's picture, 16:9. Where YouTube put bars beside an album's cover, only the cover is shown, whole, in the middle of
 * the same room, so that what is beside it stays in line. `children` lie over it, such as in a corner.
 */
export function WidePicture({ src, lazy, className, children }: { src: string | null; lazy?: boolean; className?: string; children?: ReactNode }) {
	const [seen, setSeen] = useState<HTMLImageElement | null>(null)
	const [found, setFound] = useState<{ src: string; square: boolean } | null>(null)
	const square = !!src && (squares.get(src) ?? (found?.src === src && found.square))
	useEffect(() => {
		if (!seen || !src || squares.has(src)) return
		return showReadable(seen, image => {
			const is = hasPlainSides(image)
			if (is === null) return false
			if (squares.size >= MAX) squares.delete(squares.keys().next().value!)
			squares.set(src, is)
			setFound({ src, square: is })
			return true
		})
	}, [seen, src])
	return (
		<span className={cn("flex aspect-video shrink-0 justify-center rounded-md", className)}>
			<span data-square={square || undefined} className={cn("relative block h-full rounded-[inherit] transition-[width] duration-300 ease-out motion-reduce:transition-none", square ? "w-[56.25%]" : "w-full")}>
				<span className="absolute inset-0 overflow-hidden rounded-[inherit] bg-ink/5 ring-1 ring-ink/10">
					<Picture key={src} src={src} lazy={lazy} onShow={setSeen}>
						<MeshCanvas />
					</Picture>
				</span>
				{children}
			</span>
		</span>
	)
}
