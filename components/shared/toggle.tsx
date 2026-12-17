"use client"
import { useId } from "react"
import { cn } from "@/lib/utils"
import { DefaultTick, ResetButton } from "@/components/shared/default-tick"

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
			<button
				id={id}
				type="button"
				role="switch"
				aria-checked={checked}
				aria-label={label}
				disabled={disabled}
				onClick={() => onChange(!checked)}
				className={cn(
					// The switch keeps its own focus ring
					"relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:opacity-50",
					checked ? (isDefault ? "bg-zinc-500/70" : "bg-indigo-500") : "bg-white/15",
				)}
			>
				<span
					className={cn(
						"absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform",
						checked && "translate-x-5",
					)}
				/>
			</button>
		</div>
	)
}
