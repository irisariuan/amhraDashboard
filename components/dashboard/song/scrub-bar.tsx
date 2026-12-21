"use client"
import { DeviceType, useDevice } from "@/hooks/use-device"
import { useEffect, useRef, useState } from "react"
import { useMeshSeed } from "@/components/shared/mesh-seed"

/**
 * Draggable progress bar with a value tooltip and, on desktop, a hover
 * preview handle. Used for both seeking and volume.
 */
export function ScrubBar({
	label,
	now,
	totalValue,
	onRelease = () => {},
	enabled = false,
	formatter,
}: {
	/** What the bar sets, read out by screen readers */
	label?: string
	now: number
	totalValue: number
	onRelease?: (value: number) => void
	enabled?: boolean
	formatter: (value: number) => string
}) {
	const barRef = useRef<HTMLDivElement>(null)
	// The fill is the moving mesh of the icon's colours, seeded per bar
	const mesh = useMeshSeed<HTMLDivElement>()
	const previewRef = useRef<HTMLDivElement>(null)
	const device = useDevice()
	const [dragValue, setValue] = useState(now / totalValue)
	const [dragging, setDragging] = useState(false)
	const value = dragging ? dragValue : now / totalValue
	const [previewValue, setPreviewValue] = useState(0)
	// Last value a key sent, so quick presses add up before the server answers
	const pending = useRef<number | null>(null)
	// Forgets a step that never landed (failed or ignored request)
	const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
	useEffect(() => {
		pending.current = null
	}, [now])
	useEffect(() => () => {
		if (pendingTimer.current) clearTimeout(pendingTimer.current)
	}, [])

	function fractionAt(element: HTMLDivElement | null, clientX: number) {
		if (!element) return null
		const { left, right } = element.getBoundingClientRect()
		return (Math.min(Math.max(clientX, left), right) - left) / (right - left)
	}

	function drag(clientX: number) {
		if (!enabled) return
		const fraction = fractionAt(barRef.current, clientX)
		if (fraction !== null) setValue(fraction)
	}

	function preview(clientX: number) {
		if (!enabled) return
		const fraction = fractionAt(previewRef.current, clientX)
		if (fraction !== null) setPreviewValue(fraction)
	}

	// Arrow keys move a twentieth of the way, Page keys a fifth
	function key(event: React.KeyboardEvent) {
		if (!enabled) return
		const step = totalValue / 20
		const base = pending.current ?? now
		const moves: Record<string, number> = {
			ArrowRight: base + step,
			ArrowUp: base + step,
			ArrowLeft: base - step,
			ArrowDown: base - step,
			PageUp: base + step * 4,
			PageDown: base - step * 4,
			Home: 0,
			End: totalValue,
		}
		if (!(event.key in moves)) return
		event.preventDefault()
		pending.current = Math.min(Math.max(moves[event.key], 0), totalValue)
		if (pendingTimer.current) clearTimeout(pendingTimer.current)
		pendingTimer.current = setTimeout(() => {
			pending.current = null
		}, 1000)
		onRelease(pending.current)
	}

	// Picks up from where the bar is, so a press without a move seeks nowhere
	function startDrag() {
		setValue(now / totalValue)
		setDragging(true)
	}

	function release() {
		// A button let go over the bar without having been pressed on it,
		// such as the end of a drag that started elsewhere, is not a seek
		if (!dragging) return
		setDragging(false)
		if (!enabled) return
		onRelease(value * totalValue)
	}

	const percent = Math.min(Math.max(value * 100, 0), 100)
	const desktop = device === DeviceType.Desktop
	// Polled values glide in; a drag follows the pointer with no lag
	const glide = dragging
		? "transition-none"
		: "transition-[left,clip-path] duration-250 ease-linear motion-reduce:transition-none"

	return (
		<div
			// touch-none: a sideways drag moves the bar, not the page. The
			// ::before strip widens the finger target past the thin track
			className="group relative my-3 h-1.5 w-full touch-none rounded-full bg-white/10 transition-[height] duration-200 ease-out before:absolute before:inset-x-0 before:-inset-y-3 before:content-[''] hover:h-2.5 focus-visible:h-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 data-[dragging]:h-2.5 motion-reduce:transition-none aria-disabled:opacity-60"
			data-dragging={dragging || undefined}
			role="slider"
			aria-label={label}
			aria-valuemin={0}
			aria-valuemax={totalValue}
			aria-valuenow={Math.min(Math.max(value * totalValue, 0), totalValue)}
			aria-valuetext={formatter(value * totalValue)}
			aria-disabled={!enabled || undefined}
			tabIndex={enabled ? 0 : -1}
			onKeyDown={key}
			onBlur={() => {
				pending.current = null
			}}
			ref={barRef}
			onTouchStart={() => enabled && startDrag()}
			onTouchMove={ev => enabled && dragging && drag(ev.touches[0].clientX)}
			onTouchEnd={release}
			onTouchCancel={() => setDragging(false)}
			onMouseDown={() => enabled && startDrag()}
			onMouseMove={ev => enabled && dragging && drag(ev.clientX)}
			onMouseUp={release}
			onMouseLeave={() => setDragging(false)}
		>
			{/* The colours span the whole track and is cut at the value, so
			    its colours stay put instead of squashing into the fill. The
			    negative insets leave room for the glow above and below */}
			<div
				aria-hidden
				ref={mesh}
				className={`amhra-mesh pointer-events-none absolute inset-0 rounded-full shadow-[0_0_14px_-3px_rgba(92,225,255,0.65)] ${glide}`}
				style={{
					clipPath: `inset(-10px ${100 - percent}% -10px -10px round 9999px)`,
				}}
			/>
			{desktop && enabled && (
				<div
					aria-hidden
					ref={previewRef}
					className="absolute inset-x-0 -inset-y-3 z-10"
					onMouseMove={ev => !dragging && preview(ev.clientX)}
				>
					{!dragging && (
						<div
							className="pointer-events-none absolute inset-y-0 flex -translate-x-1/2 justify-center opacity-0 transition-opacity duration-150 group-hover:opacity-100"
							style={{ left: `${Math.min(previewValue * 100, 100)}%` }}
						>
							<div className="absolute top-1/2 h-4 w-px -translate-y-1/2 rounded-full bg-white/40" />
							<span className="absolute bottom-full mb-1 select-none whitespace-nowrap rounded-md border border-white/10 bg-zinc-950/95 px-1.5 py-0.5 text-xs tabular-nums text-zinc-400 shadow-lg">
								{formatter(previewValue * totalValue)}
							</span>
						</div>
					)}
				</div>
			)}
			{enabled && (
				<div
					aria-hidden
					className={`pointer-events-none absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 ${glide}`}
					style={{ left: `${percent}%` }}
				>
					<div className="size-3.5 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.5),0_0_10px_-2px_rgba(92,225,255,0.7)] transition-transform duration-200 ease-out group-hover:scale-110 group-focus-visible:scale-110 group-data-[dragging]:scale-125 motion-reduce:transition-none" />
					<span
						className={`absolute bottom-full left-1/2 mb-2 -translate-x-1/2 select-none whitespace-nowrap rounded-md border border-white/10 bg-zinc-950/95 px-1.5 py-0.5 text-xs tabular-nums text-zinc-100 shadow-lg transition-opacity duration-150 motion-reduce:transition-none ${
							dragging
								? "opacity-100"
								: `opacity-0 group-focus-visible:opacity-100 ${desktop ? "" : "group-hover:opacity-100"}`
						}`}
					>
						{formatter(value * totalValue)}
					</span>
				</div>
			)}
		</div>
	)
}
