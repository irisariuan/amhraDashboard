"use client"
import { Check } from "lucide-react"

/** The default as words, for placeholders and the tick's label */
export function describeDefault(value: unknown): string {
	if (typeof value === "boolean") return value ? "on" : "off"
	if (Array.isArray(value)) return value.length ? value.join(", ") : "none"
	if (value === "" || value === null) return "empty"
	return String(value)
}

/**
 * The gray tick beside a setting nobody has set, so it reads apart from a
 * value someone chose, even one equal to the default. `label` replaces the
 * screen-reader text when the default is better said in words.
 */
export function DefaultTick({
	value,
	legend,
	label,
}: {
	value?: unknown
	legend?: boolean
	label?: string
}) {
	const text = label ?? (legend ? "Default" : `Not set, using the default (${describeDefault(value)})`)
	return (
		<span
			className="inline-flex shrink-0 items-center gap-1 align-middle text-xs font-normal text-zinc-500"
			title={text}
		>
			<Check className="h-3.5 w-3.5" aria-hidden="true" />
			<span aria-hidden="true">Default</span>
			<span className="sr-only">{text}</span>
		</span>
	)
}

/** Puts a chosen setting back to unset, so it follows the default again */
export function ResetButton({ onReset, label = "Use default" }: { onReset: () => void; label?: string }) {
	return (
		<button
			type="button"
			onClick={onReset}
			className="shrink-0 rounded px-1.5 py-1 text-xs text-zinc-400 underline-offset-2 hover:text-zinc-200 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
		>
			{label}
		</button>
	)
}
