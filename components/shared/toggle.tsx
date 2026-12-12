"use client"
import { cn } from "@/lib/utils"

/** Labelled switch row used across settings. */
export function Toggle({
	label,
	description,
	checked,
	onChange,
	disabled,
}: {
	label: string
	description?: string
	checked: boolean
	onChange: (value: boolean) => void
	disabled?: boolean
}) {
	return (
		<label className="flex cursor-pointer items-center justify-between gap-4 py-4">
			<span className="min-w-0">
				<span className="block font-medium">{label}</span>
				{description && (
					<span className="block text-sm text-zinc-500">{description}</span>
				)}
			</span>
			<button
				type="button"
				role="switch"
				aria-checked={checked}
				aria-label={label}
				disabled={disabled}
				onClick={() => onChange(!checked)}
				className={cn(
					// The whole row is the tap target; the switch keeps its own focus ring
					"relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:opacity-50",
					checked ? "bg-indigo-500" : "bg-white/15",
				)}
			>
				<span
					className={cn(
						"absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform",
						checked && "translate-x-5",
					)}
				/>
			</button>
		</label>
	)
}
