"use client"
import { Check } from "lucide-react"
import { useT } from "@/components/i18n/i18n-provider"
import type { T } from "@/lib/i18n/translate"

/** The default as words, for placeholders and the tick's label */
export function describeDefault(t: T, value: unknown): string {
	if (typeof value === "boolean") return value ? t("admin.on") : t("admin.off")
	if (Array.isArray(value)) return value.length ? value.join(t("common.listSeparator")) : t("admin.none")
	if (value === "" || value === null) return t("admin.empty")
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
	const t = useT()
	const text =
		label ?? (legend ? t("admin.default") : t("admin.notSetUsing", { value: describeDefault(t, value) }))
	return (
		<span
			className="inline-flex shrink-0 items-center gap-1 align-middle text-xs font-normal text-zinc-500"
			title={text}
		>
			<Check className="h-3.5 w-3.5" aria-hidden="true" />
			<span aria-hidden="true">{t("admin.default")}</span>
			<span className="sr-only">{text}</span>
		</span>
	)
}

/** Puts a chosen setting back to unset, so it follows the default again */
export function ResetButton({ onReset, label }: { onReset: () => void; label?: string }) {
	const t = useT()
	return (
		<button
			type="button"
			onClick={onReset}
			className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-zinc-400 transition-colors duration-150 hover:bg-white/[0.06] hover:text-zinc-100 active:bg-white/[0.09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60"
		>
			{label ?? t("admin.useDefault")}
		</button>
	)
}
