"use client"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { IoIosArrowForward, IoIosLock } from "react-icons/io"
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
function useReadProgress(element: React.RefObject<HTMLElement | null>) {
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

/**
 * A spark at the end of the reading-progress border, on its top and bottom
 * edge: a glowing head throwing off a few sparks, while the fill moves.
 */
function Spark({ percent, edge }: { percent: number; edge: "top" | "bottom" }) {
	const flip = edge === "bottom" ? -1 : 1
	return (
		<span
			aria-hidden
			className="pointer-events-none absolute z-20"
			style={{ left: `${percent}%`, [edge]: 1 }}
		>
			<span className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_8px_3px_rgba(165,180,252,0.9),0_0_16px_6px_rgba(129,140,248,0.6)]" />
			{SPARKS.map((spark, index) => (
				<span
					key={index}
					className="absolute size-1 animate-spark-fly rounded-full bg-indigo-100 shadow-[0_0_4px_1px_rgba(199,210,254,0.9)]"
					style={
						{
							"--spark-x": `${spark.x}px`,
							"--spark-y": `${spark.y * flip}px`,
							animationDelay: `${spark.delay}s`,
						} as React.CSSProperties
					}
				/>
			))}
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
		router.push(href)
	}

	const progress = Math.min(1, offset / room())

	return (
		// The border is the reading progress: it fills left to right
		<div
			className="relative rounded-full p-[2px] transition-[background] duration-300"
			style={{
				background: `linear-gradient(90deg, rgb(129 140 248) ${percent}%, rgb(255 255 255 / 0.1) ${percent}%)`,
			}}
			role="group"
			aria-label={unlocked ? label : `${lockedLabel} (${percentLabel.replace("{percent}", String(percent))})`}
		>
			{filling && percent > 0 && percent < 100 && (
				<>
					<Spark percent={percent} edge="top" />
					<Spark percent={percent} edge="bottom" />
				</>
			)}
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
						<span className="animate-slide-shimmer bg-[linear-gradient(110deg,#71717a_35%,#fafafa_50%,#71717a_65%)] bg-[length:200%_100%] bg-clip-text text-transparent">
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
							? "cursor-grab bg-indigo-500 shadow-lg shadow-indigo-500/30 active:cursor-grabbing"
							: "cursor-not-allowed bg-zinc-700 text-zinc-400",
						done && "bg-emerald-500",
					)}
					style={{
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
					{unlocked ? <IoIosArrowForward className="text-2xl" /> : <IoIosLock className="text-xl" />}
				</button>
			</div>
		</div>
	)
}
