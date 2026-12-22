"use client"
import { useEffect, useRef, useState } from "react"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { editSong, songKey } from "@/lib/api/songs"
import { SongEditType, type SongReply } from "@/lib/api/types"
import { songFailed } from "./song-toasts"
import { Gauge } from "@/components/ui/gauge"
import { Segmented } from "@/components/ui/segmented"
import { ScrubBar } from "./scrub-bar"
import { useT } from "@/components/i18n/i18n-provider"

// The bot's bounds and step for SetSpeed
export const MAX_SPEED = 10
const STEP = 0.01
const PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2]
/** With the keys or by scrolling, it is sent this long (ms) after the last change */
const PAUSE = 400
/** After a typed digit it waits longer, past the time the gauge takes for the next one of the same number */
const TYPING_PAUSE = 1100

/** A speed on the bot's 0.01 step, within its bounds. */
export function stepSpeed(speed: number) {
	if (!Number.isFinite(speed)) return 1
	const stepped = Number((Math.round(speed / STEP) * STEP).toFixed(2))
	return Math.min(MAX_SPEED, Math.max(0, stepped))
}

export const times = (speed: number) => `${speed.toFixed(2)}×`

/**
 * Queue 1's playback speed, 0 to 10 on a 0.01 step, pitch kept; 0 holds the
 * song silent. Kept by whatever opens the dialog that shows `SpeedFields`, and
 * told by `openChange` when it does. Only the bot's Rust voice path can
 * stretch audio, so elsewhere the fields are shown but disabled.
 */
export function useSpeed(data: SongReply, playerId: string) {
	const t = useT()
	const speed = data.speed ?? 1
	const enabled = data.canSpeed ?? false
	const [typed, setTyped] = useState(speed.toFixed(2))
	// Follows the bot when it changes from elsewhere, as /speed does
	const [shown, setShown] = useState(speed)
	if (shown !== speed) {
		setShown(speed)
		setTyped(speed.toFixed(2))
	}

	// What was picked, until the bot has it
	const [draft, setDraft] = useState<number | null>(null)
	const picked = draft ?? speed
	// Turned to, but not sent yet
	const waiting = useRef<number | null>(null)
	// The pointer that turns it by hand
	const held = useRef<number | null>(null)
	const closed = useRef(true)
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
	useEffect(() => () => clearTimeout(timer.current), [])

	async function set(next: number) {
		clearTimeout(timer.current)
		waiting.current = null
		const value = stepSpeed(next)
		setTyped(value.toFixed(2))
		setDraft(value)
		try {
			if (!(await editSong(playerId, SongEditType.SetSpeed, { speed: value }))) {
				songFailed(t, "speed.failed", () => void set(value))
			}
			await mutate(songKey(playerId))
		} finally {
			// Unless it was turned on meanwhile
			setDraft(now => (now === value ? null : now))
		}
	}

	function turn(next: number) {
		// Still dragged while the closing dialog fades out
		if (closed.current) return
		setDraft(next)
		setTyped(next.toFixed(2))
		waiting.current = next
		// By hand, it is sent once let go of
		if (held.current === null) sendAfter(PAUSE)
	}

	function sendAfter(pause: number) {
		clearTimeout(timer.current)
		timer.current = setTimeout(() => {
			if (waiting.current !== null) set(waiting.current)
		}, pause)
	}

	function letGo(event: React.PointerEvent) {
		// Not another finger
		if (event.pointerId !== held.current) return
		held.current = null
		if (waiting.current !== null) set(waiting.current)
	}

	function openChange(open: boolean) {
		closed.current = !open
		if (open || held.current === null) return
		// Closed in the middle of a drag, which is dropped
		held.current = null
		waiting.current = null
		setDraft(null)
		setTyped(speed.toFixed(2))
	}

	function press(event: React.PointerEvent) {
		if (event.button !== 0 || held.current !== null) return
		held.current = event.pointerId
		clearTimeout(timer.current)
	}

	// After the gauge has taken the key. A "." changes nothing yet, but more is to come
	function typing(event: React.KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey || held.current !== null) return
		if (/^[\d.,-]$/.test(event.key) && waiting.current !== null) sendAfter(TYPING_PAUSE)
	}

	return { speed, enabled, picked, typed, setTyped, set, turn, press, letGo, typing, openChange }
}

/** The gauge, or a slider for fingers, and beside it, where there is room, the usual speeds and a field to type one in */
export function SpeedFields({
	enabled,
	picked,
	typed,
	setTyped,
	set,
	turn,
	press,
	letGo,
	typing,
}: Omit<ReturnType<typeof useSpeed>, "speed" | "openChange">) {
	const t = useT()
	return (
		<div className="flex flex-col items-center gap-4 sm:pointer-fine:flex-row sm:pointer-fine:justify-between">
			{/* The gauge takes every finger that lands on it, which would keep the popup from scrolling */}
			<div className="w-full sm:pointer-fine:hidden">
				<ScrubBar label={t("speed.title")} now={picked} totalValue={MAX_SPEED} enabled={enabled} scrolls sparks onRelease={set} formatter={times} />
			</div>
			<div className="hidden sm:pointer-fine:block" onPointerDown={press} onPointerUp={letGo} onPointerCancel={letGo} onKeyDown={typing}>
				<Gauge
					label={t("speed.title")}
					value={picked}
					onChange={turn}
					max={MAX_SPEED}
					step={STEP}
					size={176}
					format={times}
					disabled={!enabled}
					sparks
				/>
			</div>
			<div className="flex min-w-0 flex-col items-center gap-4">
				<Segmented
					small
					wrap
					className="justify-center tabular-nums sm:pointer-fine:max-w-46"
					aria-label={t("speed.title")}
					value={PRESETS.includes(picked) ? picked : null}
					options={PRESETS.map(preset => ({ value: preset, label: `${preset}×` }))}
					onChange={preset => preset !== null && set(preset)}
					disabled={!enabled}
				/>
				<form
					className="flex items-center gap-2"
					onSubmit={event => {
						event.preventDefault()
						set(Number.parseFloat(typed))
					}}
				>
					<Input
						type="number"
						min={0}
						max={MAX_SPEED}
						step={STEP}
						value={typed}
						disabled={!enabled}
						onChange={event => setTyped(event.target.value)}
						className="w-28 tabular-nums"
						aria-label={t("speed.title")}
					/>
					<Button type="submit" variant="secondary" disabled={!enabled}>
						{t("common.set")}
					</Button>
				</form>
			</div>
		</div>
	)
}
