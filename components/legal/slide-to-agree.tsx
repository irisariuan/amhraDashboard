"use client"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { IoIosArrowForward } from "react-icons/io"
import { cn } from "@/lib/utils"

/** How far along (0 to 1) the knob must be let go to count as agreeing */
const DONE_AT = 0.9

/**
 * A slide-to-unlock bar: drag the knob to the end to agree and go to `href`.
 * Let go early and it springs back. The knob is a button too, so a keyboard
 * (Enter, Space or →) or a screen reader agrees without dragging.
 */
export function SlideToAgree({ label, href }: { label: string; href: string }) {
	const router = useRouter()
	const track = useRef<HTMLDivElement>(null)
	const knob = useRef<HTMLButtonElement>(null)
	const start = useRef<{ x: number; pointer: number } | null>(null)
	const [offset, setOffset] = useState(0)
	const [dragging, setDragging] = useState(false)
	const [done, setDone] = useState(false)

	const room = () => {
		const width = track.current?.clientWidth ?? 0
		const size = knob.current?.offsetWidth ?? 0
		// 4px of padding on each side of the track
		return Math.max(1, width - size - 8)
	}

	const finish = () => {
		setDone(true)
		setOffset(room())
		router.push(href)
	}

	const progress = Math.min(1, offset / room())

	return (
		<div
			ref={track}
			className="relative h-14 w-full touch-none select-none overflow-hidden rounded-full border border-white/10 bg-zinc-900 p-1 sm:w-96"
		>
			{/* The trail behind the knob */}
			<div
				className="absolute inset-y-1 left-1 rounded-full bg-indigo-500/25"
				style={{ width: `calc(${offset}px + 3rem)`, transition: dragging ? "none" : "width 0.3s ease" }}
			/>
			<span
				aria-hidden
				className="pointer-events-none absolute inset-0 flex items-center justify-center pl-12 text-base font-semibold"
				style={{ opacity: 1 - progress * 1.4 }}
			>
				<span className="animate-slide-shimmer bg-[linear-gradient(110deg,#71717a_35%,#fafafa_50%,#71717a_65%)] bg-[length:200%_100%] bg-clip-text text-transparent">
					{label}
				</span>
			</span>
			<button
				ref={knob}
				type="button"
				aria-label={label}
				disabled={done}
				className={cn(
					"relative z-10 flex size-12 cursor-grab items-center justify-center rounded-full bg-indigo-500 text-white shadow-lg shadow-indigo-500/30 outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 active:cursor-grabbing",
					done && "bg-emerald-500",
				)}
				style={{
					transform: `translateX(${offset}px)`,
					transition: dragging ? "none" : "transform 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2), background-color 0.2s",
				}}
				onPointerDown={(event) => {
					if (done) return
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
				<IoIosArrowForward className="text-2xl" />
			</button>
		</div>
	)
}
