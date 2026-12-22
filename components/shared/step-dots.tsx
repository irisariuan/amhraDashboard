"use client"
import { AnimatePresence, motion, useMotionValueEvent, useTransform, type MotionValue } from "framer-motion"
import { useEffect, useRef, useState } from "react"
import { SPRING } from "@/components/shared/slide-highlight"
import { toView, type SliderView } from "@/hooks/use-slider-zoom"
import { dotsEvery } from "@/lib/slider-steps"
import { cn } from "@/lib/utils"

// Those at the very ends stay inside the track
const straight = (at: number) => ({ left: `clamp(3px, ${at * 100}%, 100% - 3px)`, top: "50%" })
type Place = (at: number) => { left: number | string; top: number | string }

/**
 * A slider's steps as white dots over its track, as many as there is room
 * for; the others appear as it zooms in. With `zoomedOnly` they are its finest
 * changes, which only show then.
 */
export function StepDots({
	unit,
	view,
	length,
	place = straight,
	zoomedOnly,
	className,
	style,
}: {
	/** One step, as a share of the whole */
	unit: number
	view: MotionValue<SliderView>
	/** In px. Left out, it is as long as this element */
	length?: number
	/** Where a place on the shown part (0 to 1) is */
	place?: Place
	zoomedOnly?: boolean
	className?: string
	style?: React.CSSProperties
}) {
	const ref = useRef<HTMLSpanElement>(null)
	const [measured, setMeasured] = useState(0)
	const long = length ?? measured
	useEffect(() => {
		if (length !== undefined) return
		const sizes = new ResizeObserver(([entry]) => setMeasured(entry.contentRect.width))
		sizes.observe(ref.current!)
		return () => sizes.disconnect()
	}, [length])

	// Only a different set of dots needs a render: they place themselves
	const [shown, setShown] = useState({ first: 0, last: -1, every: 1 })
	const pick = (now: SliderView) => {
		if (!long || (zoomedOnly && now.zoom < 1.3)) return { first: 0, last: -1, every: 1 }
		const every = dotsEvery(unit, long, now.zoom)
		const share = every * unit
		return {
			every,
			first: Math.ceil((now.from - 1e-6) / share),
			last: Math.floor((Math.min(now.from + 1 / now.zoom, 1) + 1e-6) / share),
		}
	}
	const update = (now: SliderView) => {
		const next = pick(now)
		setShown(was => (was.first === next.first && was.last === next.last && was.every === next.every ? was : next))
	}
	useMotionValueEvent(view, "change", update)
	const [made, setMade] = useState<string>()
	const key = `${long} ${unit} ${zoomedOnly}`
	if (made !== key) {
		setMade(key)
		update(view.get())
	}

	const steps = Array.from({ length: Math.max(shown.last - shown.first + 1, 0) }, (_, i) => (shown.first + i) * shown.every)
	return (
		<span ref={ref} aria-hidden className={cn("pointer-events-none absolute inset-0", className)} style={style}>
			<AnimatePresence>
				{steps.map(n => (
					<Dot key={n} share={Math.min(n * unit, 1)} view={view} place={place} />
				))}
			</AnimatePresence>
		</span>
	)
}

function Dot({ share, view, place }: { share: number; view: MotionValue<SliderView>; place: Place }) {
	const left = useTransform(view, now => place(toView(share, now)).left)
	const top = useTransform(view, now => place(toView(share, now)).top)
	return (
		<motion.span
			// The shadow is for the light theme, where the track is nearly as bright
			className="absolute size-1 -translate-1/2 rounded-full bg-white shadow-[0_0_2px_rgb(0_0_0/0.6)]"
			style={{ left, top }}
			initial={{ scale: 0 }}
			animate={{ scale: 1 }}
			exit={{ scale: 0 }}
			transition={SPRING}
		/>
	)
}
