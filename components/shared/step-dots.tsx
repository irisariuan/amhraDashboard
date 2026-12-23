"use client"
import { motion, useTransform, type MotionValue } from "framer-motion"
import { useEffect, useEffectEvent, useRef } from "react"
import { toView, type SliderView } from "@/hooks/use-slider-zoom"
import { DEEP_FROM, dotGrowth, dotTiers } from "@/lib/slider-steps"
import { cn } from "@/lib/utils"

// Half as wide (px) as the dots that always show, and as those that only join them zoomed in
const OUTER = 2.5
const DEEP = 1.5
// Where there is more beyond an end, they grow over this many px from it
const RISE = 10

const circle = (x: number, y: number, r: number) =>
	`M${(x - r).toFixed(2)} ${y.toFixed(2)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(r * 2).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-r * 2).toFixed(2)} 0`

/**
 * A slider's steps as white dots over its track, as many as there is room
 * for; the others grow in between as it zooms in, smaller and dimmer. With
 * `zoomedOnly` they are its finest changes, which only show then. All of them
 * are one drawing: as elements they would each jump from pixel to pixel.
 */
export function StepDots({
	unit,
	first,
	view,
	length,
	place,
	zoomedOnly,
	className,
}: {
	/** One step, as a share of the whole */
	unit: number
	/** Every how many steps there is a dot before it zooms in, if not as many as fit */
	first?: number
	view: MotionValue<SliderView>
	/** In px. Left out, it is as long as this element */
	length?: number
	/** Where, in px, a place on the shown part (0 to 1) is. Left out, on a line from side to side */
	place?: (at: number) => readonly [number, number]
	zoomedOnly?: boolean
	className?: string
}) {
	const svg = useRef<SVGSVGElement>(null)
	const outer = useRef<SVGPathElement>(null)
	const deep = useRef<SVGPathElement>(null)

	const draw = useEffectEvent(() => {
		const el = svg.current
		if (!el || !outer.current || !deep.current) return
		const now = view.get()
		const box = length === undefined ? { width: el.clientWidth, height: el.clientHeight } : null
		const long = length ?? box!.width
		const into = Math.min(Math.max((now.zoom - 1) / (DEEP_FROM - 1), 0), 1)
		const shown = zoomedOnly ? into : 1
		const drawn = ["", ""]
		if (long && shown) {
			const tiers = dotTiers(unit, long, first).map(every => ({ every, grown: into * dotGrowth(every * unit * long * now.zoom) }))
			tiers[0].grown = 1
			const seen = tiers.filter(tier => tier.grown > 0)
			const finest = seen[seen.length - 1].every
			const last = Math.floor(Math.min(now.from + 1 / now.zoom, 1) / unit + 1e-6)
			for (let n = Math.ceil(now.from / unit / finest - 1e-6) * finest; n <= last; n += finest) {
				const at = toView(n * unit, now)
				const tier = seen.findIndex(({ every }) => n % every === 0)
				const start = now.from > 0.0001 ? Math.min((at * long) / RISE, 1) : 1
				const end = now.from + 1 / now.zoom < 0.9999 ? Math.min(((1 - at) * long) / RISE, 1) : 1
				// Close together, the dots are smaller
				const full = tier ? DEEP : Math.min(OUTER, tiers[0].every * unit * long * now.zoom * 0.2)
				const r = full * seen[tier].grown * shown * Math.max(Math.min(start, end), 0)
				if (r < 0.1) continue
				// Those at the very ends stay inside the track
				const [x, y] = place ? place(at) : [Math.min(Math.max(at * long, full + 0.5), long - full - 0.5), box!.height / 2]
				drawn[tier ? 1 : 0] += circle(x, y, r)
			}
		}
		outer.current.setAttribute("d", drawn[0])
		deep.current.setAttribute("d", drawn[1])
	})
	useEffect(() => {
		const stop = view.on("change", () => draw())
		const sizes = new ResizeObserver(() => draw())
		sizes.observe(svg.current!)
		return () => {
			stop()
			sizes.disconnect()
		}
	}, [view])
	useEffect(() => draw(), [unit, first, length, zoomedOnly])

	return (
		<svg ref={svg} aria-hidden className={cn("pointer-events-none absolute inset-0 size-full overflow-visible", className)}>
			{/* The dark edge is for the light theme, where the track is nearly as bright */}
			<g fill="#fff" stroke="#000" strokeOpacity={0.22} strokeWidth={0.75} paintOrder="stroke">
				<path ref={deep} opacity={0.65} />
				<path ref={outer} />
			</g>
		</svg>
	)
}

/** The colour that opens up in the middle of a white thumb while its slider is zoomed in */
export function DepthDot({ view }: { view: MotionValue<SliderView> }) {
	const scale = useTransform(view, now => Math.min(Math.log2(now.zoom) / 1.2, 1))
	return <motion.span aria-hidden className="block size-full rounded-full bg-linear-to-br from-[#2fa4ff] to-[#a35cff]" style={{ scale }} />
}
