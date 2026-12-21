"use client"
import { useEffect, useState, useSyncExternalStore } from "react"
import { cn } from "@/lib/utils"
import { useMeshSeed } from "@/components/shared/mesh-seed"
import { useT } from "@/components/i18n/i18n-provider"

// Each SVG is one animated black shape, used as a mask over the brand's
// moving colour mesh, so it takes those colours instead of black.
// moving mesh of the brand colours, so it takes those instead of black.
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
}: {
	kind?: LoaderKind
	className?: string
	/** Hidden from screen readers, for when something nearby already says it is loading */
	decorative?: boolean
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
	// The animated file once it has loaded; the still logo stands in till then
	const [loaded, setLoaded] = useState<string | null>(null)
	useEffect(() => {
		if (src === STILL) return
		// Not fetched at all for people who turn animations off
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
		const image = new Image()
		image.crossOrigin = "anonymous"
		image.onload = () => setLoaded(src)
		image.src = src
		return () => {
			image.onload = null
		}
	}, [src])
	const shown = loaded === src ? src : STILL
	const mesh = useMeshSeed<HTMLSpanElement>()
	return (
		<span
			ref={mesh}
			role={decorative ? undefined : "status"}
			aria-hidden={decorative || undefined}
			className={cn(
				"inline-block h-10 w-10 shrink-0 lg:h-12 lg:w-12",
				"amhra-mesh",
				"[mask-position:center] [mask-repeat:no-repeat] [mask-size:contain]",
				"[mask-image:var(--loader)] motion-reduce:[mask-image:var(--loader-still)]",
				className,
			)}
			style={
				{
					"--loader": `url(${shown})`,
					"--loader-still": `url(${STILL})`,
				} as React.CSSProperties
			}
		>
			{!decorative && <span className="sr-only">{t("common.loading")}</span>}
		</span>
	)
}

/** A loading animation centred in the space where content will appear */
export function LoadingBlock({ className }: { className?: string }) {
	return (
		<div className={cn("grid place-items-center py-10", className)}>
			<Spinner />
		</div>
	)
}
