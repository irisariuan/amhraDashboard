"use client"
import { Label } from "@/components/ui/label"
import { DeviceType, useDevice } from "@/hooks/use-device"
import { useEffect, useRef, useState } from "react"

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

	return (
		<div
			// touch-none: a sideways drag moves the bar, not the page. The
			// ::before strip widens the finger target past the bar's 16px
			className="relative w-full bg-neutral-300 dark:bg-neutral-700 h-4 rounded-full group my-2 touch-none before:absolute before:inset-x-0 before:-inset-y-3 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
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
			<div
				className="bg-blue-500 dark:bg-neutral-500 h-full rounded-full flex items-center justify-end transform-gpu overflow-visible relative left-0 z-0"
				style={{ width: `${Math.min(value * 100, 100)}%` }}
			>
				{enabled && (
					<div className="min-w-2 w-2 h-6 rounded-full bg-blue-600 dark:bg-neutral-100 relative left-1 hover:cursor-grab active:cursor-grabbing flex justify-center z-0">
						<div
							className={`min-w-fit relative bottom-8 border border-neutral-500 bg-neutral-100 dark:bg-neutral-800 origin-center p-2 rounded justify-center items-center group-hover:flex ${dragging ? "flex" : "hidden"} transition-all`}
						>
							<Label className="text-neutral-700 dark:text-white font-light select-none">
								{formatter(value * totalValue)}
							</Label>
						</div>
					</div>
				)}
			</div>
			{device === DeviceType.Desktop && (
				<div
					className="relative h-4 bottom-4 rounded-full items-center flex w-full"
					ref={previewRef}
					onMouseMove={ev => enabled && !dragging && preview(ev.clientX)}
				>
					{enabled && !dragging && (
						<div
							className="w-full flex justify-end items-center z-50 h-4 rounded-full transform"
							style={{ width: `${Math.min(previewValue * 100, 100)}%` }}
						>
							<div className="min-w-2 w-2 h-6 rounded-full bg-neutral-400 dark:bg-neutral-600 relative hover:cursor-grab active:cursor-grabbing invisible group-hover:visible flex justify-center left-1">
								<div className="min-w-fit relative bottom-8 border border-neutral-500 bg-neutral-200 dark:bg-neutral-900 origin-center p-2 rounded justify-center items-center flex">
									<Label className="text-neutral-500 font-light select-none">
										{formatter(previewValue * totalValue)}
									</Label>
								</div>
							</div>
						</div>
					)}
				</div>
			)}
		</div>
	)
}
