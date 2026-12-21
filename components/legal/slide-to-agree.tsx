"use client"
import { useReducedMotion } from "framer-motion"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { IoIosArrowForward, IoIosLock } from "react-icons/io"
import { withNext } from "@/lib/legalRead"
import { cn } from "@/lib/utils"

/** How far along (0 to 1) the knob must be let go to count as agreeing */
const DONE_AT = 0.9
/** How far down the page (0 to 1) counts as having read it all */
const READ_AT = 0.98

/**
 * How far down its scrolling page `element` has been read, 0 to 1, never
 * going back: scrolling up again doesn't lock it. A page too short to
 * scroll counts as read.
 */
export function useReadProgress(element: React.RefObject<HTMLElement | null>) {
	const [read, setRead] = useState(0)
	useEffect(() => {
		const page = element.current?.closest<HTMLElement>("[data-legal-scroll]")
		const measure = () => {
			const room = page ? page.scrollHeight - page.clientHeight : 0
			const now = !page || room <= 0 ? 1 : page.scrollTop / room
			setRead((before) => Math.max(before, now >= READ_AT ? 1 : now))
		}
		// After the first paint, when the page has its full height
		const first = requestAnimationFrame(measure)
		page?.addEventListener("scroll", measure, { passive: true })
		window.addEventListener("resize", measure)
		return () => {
			cancelAnimationFrame(first)
			page?.removeEventListener("scroll", measure)
			window.removeEventListener("resize", measure)
		}
	}, [element])
	return read
}

/** Where each spark flies, in px, and when it starts, in s */
const SPARKS = [
	{ x: 10, y: -9, delay: 0 },
	{ x: 14, y: 3, delay: 0.12 },
	{ x: 8, y: 10, delay: 0.25 },
	{ x: 16, y: -2, delay: 0.37 },
	{ x: 6, y: -12, delay: 0.18 },
] as const

/** True while `value` is changing, and for a moment after */
function useMoving(value: number, settleMs = 350) {
	const [moving, setMoving] = useState(false)
	const first = useRef(true)
	useEffect(() => {
		if (first.current) {
			first.current = false
			return
		}
		const start = requestAnimationFrame(() => setMoving(true))
		const stop = setTimeout(() => setMoving(false), settleMs)
		return () => {
			cancelAnimationFrame(start)
			clearTimeout(stop)
		}
	}, [value, settleMs])
	return moving
}

/** The icon's colours, in the order the spinner's rainbow uses them */
const RAINBOW = ["#ffe66d", "#5ce1ff", "#3b6cff", "#a35cff", "#ff6a3d"] as const
/** The same, as a gradient that repeats seamlessly when slid along */
const RAINBOW_LOOP = `linear-gradient(90deg, ${[...RAINBOW, RAINBOW[0]].join(", ")})`

/** Stroke width of the outline, in px */
const STROKE = 2

/**
 * The pill outline as one path, starting at the bottom middle and going
 * round (left side, top, right side) back to it, and the point a given
 * fraction of the way along it, for the spark.
 */
function outline(width: number, height: number) {
	const inset = STROKE / 2
	const r = (height - STROKE) / 2
	const left = inset + r
	const right = width - inset - r
	const top = inset
	const bottom = height - inset
	const middle = width / 2
	const d = `M ${middle} ${bottom} H ${left} A ${r} ${r} 0 0 1 ${left} ${top} H ${right} A ${r} ${r} 0 0 1 ${right} ${bottom} Z`
	const lengths = [middle - left, Math.PI * r, right - left, Math.PI * r, right - middle]
	const total = lengths.reduce((sum, length) => sum + length, 0)
	const at = (fraction: number) => {
		let rest = Math.max(0, Math.min(1, fraction)) * total
		if (rest <= lengths[0]) return { x: middle - rest, y: bottom, outX: 0, outY: 1 }
		rest -= lengths[0]
		if (rest <= lengths[1]) {
			// Round the left end: from straight down to straight up
			const angle = Math.PI / 2 + rest / r
			const outX = Math.cos(angle)
			const outY = Math.sin(angle)
			return { x: left + r * outX, y: inset + r + r * outY, outX, outY }
		}
		rest -= lengths[1]
		if (rest <= lengths[2]) return { x: left + rest, y: top, outX: 0, outY: -1 }
		rest -= lengths[2]
		if (rest <= lengths[3]) {
			const angle = -Math.PI / 2 + rest / r
			const outX = Math.cos(angle)
			const outY = Math.sin(angle)
			return { x: right + r * outX, y: inset + r + r * outY, outX, outY }
		}
		rest -= lengths[3]
		return { x: right - rest, y: bottom, outX: 0, outY: 1 }
	}
	return { d, at }
}

/** The size of an element, kept up to date */
function useSize(element: React.RefObject<HTMLElement | null>) {
	const [size, setSize] = useState({ width: 0, height: 0 })
	useEffect(() => {
		const node = element.current
		if (!node) return
		// The whole box, padding included: the outline runs round its edge
		const observer = new ResizeObserver(() => {
			setSize({ width: node.offsetWidth, height: node.offsetHeight })
		})
		observer.observe(node)
		return () => observer.disconnect()
	}, [element])
	return size
}

/** A glowing head at (x, y) throwing off sparks outward */
function Spark({ x, y, outX, outY }: { x: number; y: number; outX: number; outY: number }) {
	return (
		<span aria-hidden className="pointer-events-none absolute z-20" style={{ left: x, top: y }}>
			<span className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_8px_3px_rgba(165,180,252,0.9),0_0_16px_6px_rgba(129,140,248,0.6)]" />
			{SPARKS.map((spark, index) => {
				// Each spark's own spread, turned to point out of the outline
				const away = 8 + spark.x / 2
				const side = spark.y / 2
				return (
					<span
						key={index}
						className="absolute size-1 animate-spark-fly rounded-full motion-reduce:hidden bg-indigo-100 shadow-[0_0_4px_1px_rgba(199,210,254,0.9)]"
						style={
							{
								"--spark-x": `${outX * away - outY * side}px`,
								"--spark-y": `${outY * away + outX * side}px`,
								animationDelay: `${spark.delay}s`,
							} as React.CSSProperties
						}
					/>
				)
			})}
		</span>
	)
}

/**
 * A slide-to-unlock bar: drag the knob to the end to agree and go to `href`.
 * It stays locked until the page has been read to the end; its border fills
 * as you read. Let go early and the knob springs back. The knob is a button
 * too, so a keyboard (Enter, Space or →) or a screen reader agrees without
 * dragging, once unlocked.
 */
export function SlideToAgree({
	label,
	lockedLabel,
	percentLabel,
	href,
}: {
	label: string
	lockedLabel: string
	/** With `{percent}` in it */
	percentLabel: string
	href: string
}) {
	const router = useRouter()
	const track = useRef<HTMLDivElement>(null)
	const knob = useRef<HTMLButtonElement>(null)
	const start = useRef<{ x: number; pointer: number } | null>(null)
	const [offset, setOffset] = useState(0)
	const [dragging, setDragging] = useState(false)
	const [done, setDone] = useState(false)
	const read = useReadProgress(track)
	const unlocked = read >= 1
	const percent = Math.round(read * 100)
	const filling = useMoving(percent)
	const frame = useRef<HTMLDivElement>(null)
	const size = useSize(frame)
	const path = size.width > 0 ? outline(size.width, size.height) : null
	const head = path?.at(read)
	const still = useReducedMotion()

	const room = () => {
		const width = track.current?.clientWidth ?? 0
		const size = knob.current?.offsetWidth ?? 0
		// 4px of padding on each side of the track
		return Math.max(1, width - size - 8)
	}

	const finish = () => {
		if (!unlocked) return
		setDone(true)
		setOffset(room())
		router.push(withNext(href))
	}

	const progress = Math.min(1, offset / room())

	return (
		// The border is the reading progress: it draws round the outline from
		// the bottom middle, and meets itself again when the page is read
		<div
			ref={frame}
			className="relative rounded-full p-[2px]"
			role="group"
			aria-label={unlocked ? label : `${lockedLabel} (${percentLabel.replace("{percent}", String(percent))})`}
		>
			{path && (
				<svg
					aria-hidden
					className="pointer-events-none absolute inset-0 overflow-visible"
					width={size.width}
					height={size.height}
				>
					<defs>
						{/* The icon's rainbow, turning slowly so the colours travel round */}
						<linearGradient
							id="slide-rainbow"
							gradientUnits="userSpaceOnUse"
							x1={0}
							y1={0}
							x2={size.width}
							y2={0}
						>
							{RAINBOW.map((color, index) => (
								<stop key={color} offset={index / (RAINBOW.length - 1)} stopColor={color} />
							))}
							{!still && (
								<animateTransform
									attributeName="gradientTransform"
									type="rotate"
									from={`0 ${size.width / 2} ${size.height / 2}`}
									to={`360 ${size.width / 2} ${size.height / 2}`}
									dur="6s"
									repeatCount="indefinite"
								/>
							)}
						</linearGradient>
					</defs>
					<path d={path.d} fill="none" stroke="color-mix(in srgb, var(--color-ink) 10%, transparent)" strokeWidth={STROKE} />
					<path
						d={path.d}
						fill="none"
						stroke="url(#slide-rainbow)"
						strokeWidth={STROKE}
						strokeLinecap="round"
						pathLength={100}
						strokeDasharray={`${read * 100} 100`}
						style={{ opacity: read > 0 ? 1 : 0 }}
					/>
				</svg>
			)}
			{filling && head && read > 0 && read < 1 && <Spark {...head} />}
			<div
				ref={track}
				className="relative h-14 w-full touch-none select-none overflow-hidden rounded-full bg-zinc-900 p-1"
			>
				{/* The trail behind the knob */}
				<div
					className="absolute inset-y-1 left-1 rounded-full bg-indigo-500/25"
					style={{ width: `calc(${offset}px + 3rem)`, transition: dragging ? "none" : "width 0.3s ease" }}
				/>
				<span
					aria-hidden
					className="pointer-events-none absolute inset-0 flex items-center justify-center pl-12 pr-4 text-center text-sm font-semibold sm:text-base"
					style={{ opacity: 1 - progress * 1.4 }}
				>
					{unlocked ? (
						<span className="animate-slide-shimmer motion-reduce:animate-none bg-[linear-gradient(110deg,var(--color-zinc-500)_35%,var(--color-zinc-50)_50%,var(--color-zinc-500)_65%)] bg-[length:200%_100%] bg-clip-text text-transparent">
							{label}
						</span>
					) : (
						<span className="text-zinc-500">
							{lockedLabel} · {percentLabel.replace("{percent}", String(percent))}
						</span>
					)}
				</span>
				<button
					ref={knob}
					type="button"
					aria-label={label}
					disabled={done || !unlocked}
					className={cn(
						"relative z-10 flex size-12 items-center justify-center rounded-full text-white outline-none transition-colors focus-visible:ring-2 focus-visible:ring-indigo-300",
						unlocked
							? "animate-rainbow-slide motion-reduce:animate-none cursor-grab bg-[length:200%_100%] active:cursor-grabbing"
							: "cursor-not-allowed bg-zinc-700 text-zinc-400",
					)}
					style={{
						backgroundImage: unlocked ? RAINBOW_LOOP : undefined,
						transform: `translateX(${offset}px)`,
						transition: dragging
							? "none"
							: "transform 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2), background-color 0.2s",
					}}
					onPointerDown={(event) => {
						if (done || !unlocked) return
						event.currentTarget.setPointerCapture(event.pointerId)
						start.current = { x: event.clientX - offset, pointer: event.pointerId }
						setDragging(true)
					}}
					onPointerMove={(event) => {
						if (!start.current || start.current.pointer !== event.pointerId) return
						setOffset(Math.min(room(), Math.max(0, event.clientX - start.current.x)))
					}}
					onPointerUp={() => {
						if (!start.current) return
						start.current = null
						setDragging(false)
						if (offset / room() >= DONE_AT) finish()
						else setOffset(0)
					}}
					onPointerCancel={() => {
						start.current = null
						setDragging(false)
						setOffset(0)
					}}
					onKeyDown={(event) => {
						if (event.key === "ArrowRight") {
							event.preventDefault()
							finish()
						}
					}}
					// Enter and Space click a button; a drag never makes a click
					onClick={(event) => {
						if (event.detail === 0) finish()
					}}
				>
					{unlocked && (
						// The glow under the knob: the same rainbow, blurred, sliding with it
						<span
							aria-hidden
							className="animate-rainbow-slide motion-reduce:animate-none absolute inset-0 -z-10 rounded-full bg-[length:200%_100%] opacity-70 blur-md"
							style={{ backgroundImage: RAINBOW_LOOP }}
						/>
					)}
					{unlocked ? (
						<IoIosArrowForward className="text-2xl drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]" />
					) : (
						<IoIosLock className="text-xl" />
					)}
				</button>
			</div>
		</div>
	)
}
