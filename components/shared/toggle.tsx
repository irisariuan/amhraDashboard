"use client"
import { useId, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"
import { MeshFill } from "@/components/shared/mesh-seed"
import { DefaultTick, ResetButton } from "@/components/shared/default-tick"
import { SPRING } from "@/components/shared/slide-highlight"

// Knob size and travel in px, inside a 44 x 24 track
const KNOB = 20
const TRAVEL = 20
const STRETCH = 4

/**
 * Labelled switch row used across settings. With `isDefault` it shows gray,
 * with the "Default" tick: nobody chose it, and it follows the default.
 * `onReset` offers "Use default" on a chosen one.
 */
export function Toggle({
	label,
	description,
	checked,
	onChange,
	disabled,
	isDefault,
	defaultLabel,
	onReset,
	resetLabel,
}: {
	label: string
	description?: string
	checked: boolean
	onChange: (value: boolean) => void
	disabled?: boolean
	isDefault?: boolean
	/** Screen-reader words for the tick, such as "Not set, using the default (on)" */
	defaultLabel?: string
	onReset?: () => void
	resetLabel?: string
}) {
	const id = useId()
	const reduce = useReducedMotion()
	const [pressed, setPressed] = useState(false)
	return (
		<div className="flex items-center justify-between gap-4 py-4">
			<div className="min-w-0">
				{/* The words are a tap target too, as the switch is small on a phone */}
				<label htmlFor={id} className="block cursor-pointer">
					<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
						<span className="font-medium">{label}</span>
						{isDefault && <DefaultTick value={checked} label={defaultLabel} />}
					</span>
					{description && <span className="block text-sm text-zinc-500">{description}</span>}
				</label>
				{onReset && !isDefault && <ResetButton onReset={onReset} label={resetLabel} />}
			</div>
			<motion.button
				id={id}
				type="button"
				role="switch"
				aria-checked={checked}
				aria-label={label}
				disabled={disabled}
				onClick={() => onChange(!checked)}
				onTapStart={() => setPressed(true)}
				onTap={() => setPressed(false)}
				onTapCancel={() => setPressed(false)}
				className={cn(
					// The switch keeps its own focus ring
					"relative isolate h-6 w-11 shrink-0 overflow-hidden rounded-full transition-[background-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:opacity-50",
					checked
						? isDefault
							? ""
							: "shadow-[0_0_18px_-4px_rgba(92,225,255,0.55),0_0_22px_-8px_rgba(163,92,255,0.5)]"
						: "bg-white/10 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]",
				)}
			>
				{/* Fills fade in over the track, as a gradient cannot be transitioned itself */}
				<MeshFill
					aria-hidden="true"
					className={cn(
						"absolute inset-0 -z-10 transition-opacity duration-200",
						checked && !isDefault ? "opacity-100" : "opacity-0",
					)}
				/>
				<span
					aria-hidden="true"
					className={cn(
						"absolute inset-0 -z-10 bg-zinc-500/70 transition-opacity duration-200",
						checked && isDefault ? "opacity-100" : "opacity-0",
					)}
				/>
				{/* The knob rides a spring, so a quick second tap turns it mid-way. Held down, it stretches toward where it will go */}
				<motion.span
					aria-hidden="true"
					initial={false}
					animate={{
						x: checked ? (pressed ? TRAVEL - STRETCH : TRAVEL) : 0,
						width: KNOB + (pressed ? STRETCH : 0),
					}}
					transition={reduce ? { duration: 0 } : SPRING}
					className="absolute top-0.5 left-0.5 h-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
				/>
			</motion.button>
		</div>
	)
}
