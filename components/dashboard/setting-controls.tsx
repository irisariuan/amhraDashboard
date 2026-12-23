"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import { NumberDisplay } from "@/components/ui/number-display"
import { Segmented } from "@/components/ui/segmented"
import { TimeLength } from "@/components/ui/time-range"
import { ScrubBar } from "@/components/dashboard/song/scrub-bar"
import { useT } from "@/components/i18n/i18n-provider"
import { LANG_TAGS } from "@/lib/i18n/config"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { UNIT_MS, type TimeUnit } from "@/lib/time-span"

/**
 * What each number among a server's settings is set with, and how it is
 * written: an amount on a slider, a length of time on a ruler, a count in
 * a number field, the last two with the usual values to pick beside them.
 * A number not named here gets a plain number field.
 */
type NumberControl = {
	/** The value in words, with its unit */
	text: (t: T, value: number) => string
} & (
	| { kind: "slider"; step: number }
	/** `one` is how many milliseconds the setting counts in; `unit` the smallest part shown */
	| { kind: "time"; one: number; unit: TimeUnit; presets: readonly number[] }
	| { kind: "count"; presets: number[] }
)

const SECOND = UNIT_MS.second
const MINUTE = UNIT_MS.minute
const HOUR = UNIT_MS.hour

/** 5400000 as "1 hr 30 min", in the shown language */
function spanText(t: T, ms: number) {
	const parts = [
		[Math.floor(ms / HOUR), "hour"],
		[Math.floor(ms / MINUTE) % 60, "minute"],
		[(ms % MINUTE) / SECOND, "second"],
	] as const
	return parts
		.filter(([n]) => n > 0)
		.map(([n, unit]) => new Intl.NumberFormat(LANG_TAGS[t.lang], { style: "unit", unit, unitDisplay: "short" }).format(n))
		.join(" ")
}

/** Zero in words of its own, as it switches the setting off or acts at once */
const orZero = (zero: MessageKey, text: (t: T, value: number) => string) => (t: T, value: number) => (value === 0 ? t(zero) : text(t, value))
const spanOf = (one: number) => (t: T, value: number) => spanText(t, value * one)
const percent = (_: T, value: number) => `${value}%`
/** How long one song blends into the next, in ms */
export const fadeText = orZero("settings.off", (_, ms) => (ms < SECOND ? `${ms} ms` : `${Number((ms / SECOND).toFixed(2))} s`))

export const CROSSFADE = { one: 1, unit: "ms", presets: [0, 2 * SECOND, 5 * SECOND, 10 * SECOND], text: fadeText } as const
export const SKIP_FADE = { one: 1, unit: "ms", presets: [0, 40, 250, SECOND], text: fadeText } as const

export const NUMBER_CONTROLS: Record<string, NumberControl> = {
	autoLeaveMs: { kind: "time", one: 1, unit: "second", presets: [5 * MINUTE, 15 * MINUTE, 30 * MINUTE, HOUR], text: orZero("serverSet.atOnce", spanOf(1)) },
	autoLeaveAloneMs: { kind: "time", one: 1, unit: "second", presets: [0, MINUTE, 5 * MINUTE, 15 * MINUTE], text: orZero("serverSet.atOnce", spanOf(1)) },
	volumeModifier: { kind: "slider", step: 0.01, text: (_, value) => `${value.toFixed(2)}×` },
	crossfadeMs: { kind: "time", ...CROSSFADE },
	skipFadeMs: { kind: "time", ...SKIP_FADE },
	queueLimit: { kind: "count", presets: [0, 3, 5, 10, 20], text: orZero("serverSet.noLimit", (_, value) => String(value)) },
	maxSongMinutes: { kind: "time", one: MINUTE, unit: "minute", presets: [0, 10, 30, 60], text: orZero("serverSet.noLimit", spanOf(MINUTE)) },
	voteSkipPercent: { kind: "slider", step: 1, text: orZero("serverSet.atOnce", percent) },
	playCooldownSec: { kind: "time", one: SECOND, unit: "second", presets: [0, 10, 30, 60], text: orZero("serverSet.noWait", spanOf(SECOND)) },
	maxVolume: { kind: "slider", step: 1, text: percent },
}

/** What a ruler or its field changes is saved this long (ms) after the last change */
const PAUSE = 700

/** Saves a value that changes many times in a row, such as while it is dragged, once it rests and is let go */
function useRestingSave(saved: number, unset: boolean, save: (value: number) => unknown) {
	// What was picked, until it is saved
	const [draft, setDraft] = useState<number | null>(null)
	const waiting = useRef<number | null>(null)
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

	async function flush() {
		clearTimeout(timer.current)
		const value = waiting.current
		waiting.current = null
		if (value === null) return
		// Back where it was
		if (value === saved && !unset) return setDraft(null)
		try {
			await save(value)
		} finally {
			// Unless it was changed on meanwhile
			setDraft(now => (now === value && waiting.current === null ? null : now))
		}
	}
	const flushNow = useEffectEvent(() => void flush())
	const rest = () => {
		clearTimeout(timer.current)
		timer.current = setTimeout(() => void flush(), PAUSE)
	}

	// Held still to look closer, it is not picked yet
	const pressed = useRef(false)
	function press() {
		if (pressed.current) return
		pressed.current = true
		clearTimeout(timer.current)
		const ends = new AbortController()
		const release = () => {
			ends.abort()
			pressed.current = false
			if (waiting.current !== null) rest()
		}
		window.addEventListener("pointerup", release, { signal: ends.signal })
		window.addEventListener("pointercancel", release, { signal: ends.signal })
	}
	// Another server opened, or another page: what was picked still counts
	useEffect(() => () => flushNow(), [])

	function change(value: number) {
		setDraft(value)
		waiting.current = value
		if (!pressed.current) rest()
	}
	const leave = () => {
		if (!pressed.current) void flush()
	}
	return { shown: draft ?? saved, picked: draft !== null, change, flush, press, leave }
}

/** The usual values, one of them lit when it is the one in use */
export function Presets({
	label,
	value,
	presets,
	text,
	gray,
	disabled,
	onPick,
}: {
	label: string
	value: number
	presets: number[]
	text: (value: number) => string
	/** Nobody chose the value */
	gray: boolean
	disabled: boolean
	onPick: (value: number) => void
}) {
	return (
		<Segmented<number | null>
			small
			wrap
			keeps={gray}
			muted={gray}
			className="tabular-nums"
			aria-label={label}
			value={presets.includes(value) ? value : null}
			options={presets.map(preset => ({ value: preset, label: text(preset) }))}
			disabled={disabled}
			onChange={preset => preset !== null && onPick(preset)}
		/>
	)
}

/** A length of time: the usual ones to pick, or any other on the ruler */
export function TimeSetting({
	label,
	value,
	max,
	control,
	unset,
	disabled,
	onSave,
}: {
	label: string
	value: number
	max: number
	control: Omit<Extract<NumberControl, { kind: "time" }>, "kind">
	unset: boolean
	disabled: boolean
	onSave: (value: number) => unknown
}) {
	const { shown, picked, change, flush, press, leave } = useRestingSave(value, unset, onSave)
	const t = useT()
	return (
		<div className="space-y-3" onBlur={leave} onPointerDown={press}>
			<Presets
				label={label}
				value={shown}
				presets={control.presets.filter(preset => preset <= max)}
				text={preset => control.text(t, preset)}
				gray={unset && !picked}
				disabled={disabled}
				onPick={preset => {
					change(preset)
					void flush()
				}}
			/>
			<TimeLength
				aria-label={label}
				value={shown * control.one}
				max={max * control.one}
				unit={control.unit}
				shortest={0}
				gray={unset && !picked}
				disabled={disabled}
				onChange={ms => change(Math.round(ms / control.one))}
				beside={<span className="flex min-h-10 min-w-0 items-center text-sm text-zinc-400">{control.text(t, shown)}</span>}
			/>
		</div>
	)
}

/** An amount between two ends, with its value beside it */
export function SliderSetting({
	label,
	value,
	min,
	max,
	control,
	unset,
	none,
	disabled,
	onSave,
}: {
	label: string
	/** Null when there is none, as with no cap: the slider then stands at its end */
	value: number | null
	min: number
	max: number
	control: Extract<NumberControl, { kind: "slider" }>
	unset: boolean
	/** What no value means, in words */
	none: string
	disabled: boolean
	onSave: (value: number) => unknown
}) {
	const t = useT()
	const fit = (to: number) => Number(Math.min(Math.max(Math.round(to / control.step) * control.step, min), max).toFixed(4))
	return (
		<div className="flex items-center gap-4 pt-1">
			<ScrubBar
				label={label}
				now={value ?? max}
				totalValue={max}
				steps={control.step}
				enabled={!disabled}
				gray={unset}
				scrolls
				sparks
				onRelease={to => onSave(fit(to))}
				formatter={to => control.text(t, fit(to))}
			/>
			<span className="w-16 shrink-0 text-right text-sm text-zinc-300">
				{value === null ? none : <NumberDisplay value={value} format={now => control.text(t, now)} />}
			</span>
		</div>
	)
}
