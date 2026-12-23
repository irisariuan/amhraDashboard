"use client"

import { useState } from "react"
import { Segmented } from "@/components/ui/segmented"
import { TimeLength } from "@/components/ui/time-range"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey } from "@/lib/i18n/translate"
import { UNIT_MS } from "@/lib/time-span"

export type PeriodUnit = "minute" | "hour" | "day"

export const PERIOD_LABELS: Record<PeriodUnit, MessageKey> = {
	minute: "playLimits.minutes",
	hour: "playLimits.hours",
	day: "playLimits.days",
}

/** How far the ruler goes when it counts in each unit */
const REACH: Record<PeriodUnit, number> = {
	minute: 3 * UNIT_MS.hour,
	hour: 7 * UNIT_MS.day,
	day: 365 * UNIT_MS.day,
}

/** A period as an amount of its largest whole unit */
export function splitPeriod(ms: number): { amount: number; unit: PeriodUnit } {
	const unit = (["day", "hour"] as const).find(one => ms % UNIT_MS[one] === 0) ?? "minute"
	return { amount: Math.round(ms / UNIT_MS[unit]), unit }
}

/** Picks a length from a minute to a year: the ruler counts in minutes, hours or days */
export function PeriodPicker({ label, value, onChange }: { label: string; /** In ms */ value: number; onChange: (ms: number) => void }) {
	const t = useT()
	const [opened] = useState(() => ({ value, unit: splitPeriod(value).unit }))
	const [unit, setUnit] = useState(opened.unit)
	// One that was typed before there was a ruler can be longer than it, such as 600 minutes
	const reach = (of: PeriodUnit) => (of === opened.unit ? Math.max(REACH[of], opened.value) : REACH[of])
	return (
		<div className="grid gap-3">
			<Segmented<PeriodUnit>
				small
				aria-label={t("playLimits.periodUnit")}
				value={unit}
				options={(Object.keys(PERIOD_LABELS) as PeriodUnit[]).map(of => ({ value: of, label: t(PERIOD_LABELS[of]) }))}
				onChange={to => {
					// 3 hours become 3 days
					onChange(Math.min(Math.max(Math.round(value / UNIT_MS[unit]), 1) * UNIT_MS[to], reach(to)))
					setUnit(to)
				}}
			/>
			{/* Anew for each unit, to look at all of its ruler */}
			<TimeLength key={unit} aria-label={label} value={value} max={reach(unit)} unit={unit} onChange={onChange} />
		</div>
	)
}
