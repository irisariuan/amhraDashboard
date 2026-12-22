"use client"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { cn } from "@/lib/utils"
import { useLoadingEnd } from "@/components/shared/loading-end"
import "@/components/shared/loading-start"
import { loadShape, wearShape } from "@/components/shared/loader-shape"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { useT } from "@/components/i18n/i18n-provider"

// Each SVG is one moving shape, cut out of the brand's moving colour mesh (or
// plain white), so it takes those colours. The page itself keeps it moving.
export const LOADERS = {
	fluid: "/loaders/loader-1-fluid.svg",
	infinity: "/loaders/loader-2-infinity.svg",
	geometry: "/loaders/loader-3-geometry.svg",
} as const

export type LoaderKind = keyof typeof LOADERS

const KINDS = Object.keys(LOADERS) as LoaderKind[]

const noop = () => () => {}

// The logo standing still, for people who turn animations off
const STILL = "/loaders/loader-still.svg"

/**
 * Shows one of the loaders. Without `kind`, each spinner picks one at random
 * when it appears. The pick happens after the first render, so the server
 * and browser agree on the page; until then, and until the animated file
 * has loaded, the logo shows still.
 */
export function Spinner({
	kind,
	className,
	decorative,
	white,
}: {
	kind?: LoaderKind
	className?: string
	/** Hidden from screen readers, for when something nearby already says it is loading */
	decorative?: boolean
	/** Plain white with a soft shadow, for sitting on a colourful background */
	white?: boolean
}) {
	const t = useT()
	const [random] = useState(
		() => KINDS[Math.floor(Math.random() * KINDS.length)],
	)
	// false while the server renders and while the page hydrates, true after
	const ready = useSyncExternalStore(
		noop,
		() => true,
		() => false,
	)
	const picked = kind ?? (ready ? random : null)
	const src = picked ? LOADERS[picked] : STILL
	const cut = useRef<HTMLSpanElement>(null)
	// The still logo stands in until the moving one is here
	const [moves, setMoves] = useState(false)
	useEffect(() => {
		if (src === STILL) return
		// Not fetched at all for people who turn animations off
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
		let stop: (() => void) | undefined
		let gone = false
		loadShape(src).then(
			(shape) => {
				if (gone || !cut.current) return
				stop = wearShape(cut.current, shape)
				setMoves(true)
			},
			() => {},
		)
		return () => {
			gone = true
			stop?.()
		}
	}, [src])
	const shape = (
		<span
			ref={cut}
			data-loader
			role={decorative ? undefined : "status"}
			aria-hidden={decorative || undefined}
			className={cn(
				"inline-block h-10 w-10 shrink-0 lg:h-12 lg:w-12",
				"relative overflow-hidden",
				!moves && "[mask-position:center] [mask-repeat:no-repeat] [mask-size:contain]",
				className,
			)}
			style={moves ? undefined : { maskImage: `url(${STILL})` }}
		>
			{white ? <span className="absolute inset-0 bg-white" /> : <MeshCanvas />}
			{!decorative && <span className="sr-only">{t("common.loading")}</span>}
		</span>
	)
	if (!white) return shape
	// The shadow sits on a wrapper: on the masked shape itself it would be cut off
	return (
		<span className="inline-grid shrink-0 [filter:drop-shadow(0_3px_8px_rgb(0_0_0/0.55))]">
			{shape}
		</span>
	)
}

/** A loading animation centred in the space where content will appear. It flies in over what was there, and the page through it when loading is done */
export function LoadingBlock({ className }: { className?: string }) {
	const icon = useRef<HTMLSpanElement>(null)
	useLoadingEnd(icon, "icon")
	return (
		<div data-loading className={cn("grid place-items-center py-10", className)}>
			<span ref={icon} data-loading-icon className="grid">
				<Spinner />
			</span>
		</div>
	)
}
