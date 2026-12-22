"use client"
import { TimerIcon } from "@radix-ui/react-icons"
import { useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NumberDisplay } from "@/components/ui/number-display"
import { Slider } from "@/components/ui/slider"
import { PAST_PX } from "./timeline"
import { useT } from "@/components/i18n/i18n-provider"

/** Each lane's height, header and timeline alike, so the rows line up. */
export const LANE_CLASS = "h-28"

/** Where a dragged song would land on a lane, in pixels from the lanes' left edge. */
export interface Ghost {
	left: number
	width: number
}

/**
 * One row of the editor: its controls on the left, kept in view while the
 * timeline scrolls, and its songs sliding past the playhead on the right.
 * While a song is dragged over the timeline, the row reports where the
 * pointer is and shows where the song would land.
 */
export function LaneRow({
	header,
	width,
	offsetPx,
	onDragAt,
	onDrop,
	ghost,
	snapPx,
	children,
}: {
	header: React.ReactNode
	width: number
	/** Where the row's first song starts, from the timeline's left edge */
	offsetPx: number
	/** A drag is over the timeline at `clientX`; absent where nothing can be dropped */
	onDragAt?: (clientX: number, timeline: HTMLElement) => void
	onDrop?: () => void
	ghost?: Ghost | null
	/** An edge the dragged song is snapped to, drawn across every lane */
	snapPx?: number | null
	children: React.ReactNode
}) {
	return (
		<div className="flex border-b border-ink/5">
			<div
				className={cn(
					"sticky left-0 z-20 flex w-44 shrink-0 flex-col justify-center gap-1.5 border-r border-ink/10 bg-zinc-950 px-2.5 sm:w-60",
					LANE_CLASS,
				)}
			>
				{header}
			</div>
			<div
				data-lane-timeline
				className={cn("relative shrink-0 overflow-hidden", LANE_CLASS)}
				style={{ width }}
				onDragOver={event => {
					if (!onDragAt) return
					event.preventDefault()
					onDragAt(event.clientX, event.currentTarget)
				}}
				onDrop={event => {
					if (!onDrop) return
					event.preventDefault()
					onDrop()
				}}
			>
				<div className="absolute inset-y-0 flex items-stretch" style={{ left: offsetPx }}>
					{children}
				</div>
				{ghost && <GhostClip ghost={ghost} />}
				<Playhead />
				<SnapLine snapPx={snapPx} />
			</div>
		</div>
	)
}

/** Where the dragged song would land. */
export function GhostClip({ ghost }: { ghost: Ghost }) {
	return (
		<div
			className="pointer-events-none absolute inset-y-2 z-10 rounded-md border-2 border-dashed border-ink/70 bg-ink/10"
			style={{ left: ghost.left, width: ghost.width }}
			aria-hidden
		/>
	)
}

/** The edge a dragged song is snapped to. */
export function SnapLine({ snapPx }: { snapPx?: number | null }) {
	if (snapPx === null || snapPx === undefined) return null
	return (
		<div
			className="pointer-events-none absolute inset-y-0 z-20 w-px bg-amber-300"
			style={{ left: snapPx }}
			aria-hidden
		/>
	)
}

export function Playhead() {
	return (
		<div
			className="pointer-events-none absolute inset-y-0 z-10 w-px bg-red-400/90"
			style={{ left: PAST_PX }}
			aria-hidden
		/>
	)
}

/**
 * A fader for a lane, sent to the bot when it is let go rather than on every
 * step. Let go again while it is being sent, the newest value follows after.
 * Reaches 200%, stretching to 500% when set higher, like the player's.
 */
export function Fader({
	volume,
	label,
	onRelease,
}: {
	/** Linear: 1 is 100% */
	volume: number
	label: string
	onRelease: (volume: number) => Promise<void>
}) {
	const [held, setHeld] = useState<number | null>(null)
	const shown = held ?? volume
	const max = volume > 2 ? 500 : 200
	const next = useRef<number | null>(null)
	const sending = useRef(false)
	const release = async () => {
		if (held === null) return
		if (sending.current) {
			next.current = held
			return
		}
		if (held === volume) return setHeld(null)
		sending.current = true
		let sent = held
		try {
			for (;;) {
				// Without an answer too, a newer value still has to go out
				await onRelease(sent).catch(() => {})
				if (next.current === null || next.current === sent) break
				sent = next.current
				next.current = null
			}
		} finally {
			next.current = null
			sending.current = false
			// Shown until the bot's own value is there, unless it was moved again
			setHeld(now => (now === sent ? null : now))
		}
	}
	return (
		<Label className="flex items-center gap-2 text-xs font-normal text-zinc-400">
			<Slider
				max={max}
				step={1}
				// The lanes around it scroll sideways
				wheel="focused"
				value={Math.round(shown * 100)}
				aria-label={label}
				onChange={event => setHeld(Number(event.target.value) / 100)}
				onPointerUp={release}
				onPointerCancel={() => setHeld(null)}
				onKeyUp={release}
				onBlur={release}
				className="flex-1"
			/>
			<span className="w-10 shrink-0 text-right">
				<NumberDisplay value={Math.round(shown * 100)} format={percent => `${percent}%`} />
			</span>
		</Label>
	)
}

/** Seconds of silence between a track's songs, sent on Enter or when left. */
export function GapInput({
	gapMs,
	onCommit,
}: {
	gapMs: number
	onCommit: (gapMs: number) => void
}) {
	const t = useT()
	const [draft, setDraft] = useState<string | null>(null)
	const commit = () => {
		if (draft === null) return
		setDraft(null)
		const seconds = Number(draft)
		if (!Number.isFinite(seconds) || seconds < 0) return
		const ms = Math.round(Math.min(seconds, 600) * 1000)
		if (ms !== gapMs) onCommit(ms)
	}
	return (
		<Label className="flex items-center gap-1.5 text-xs font-normal text-zinc-400" title={t("tracks.gapTitle")}>
			<TimerIcon className="shrink-0" />
			<Input
				type="number"
				min={0}
				max={600}
				step={0.5}
				inputMode="decimal"
				value={draft ?? String(gapMs / 1000)}
				onChange={event => setDraft(event.target.value)}
				onBlur={commit}
				onKeyDown={event => {
					if (event.key === "Enter") event.currentTarget.blur()
					if (event.key === "Escape") {
						setDraft(null)
						event.currentTarget.blur()
					}
				}}
				aria-label={t("tracks.gapLabel")}
				className="h-6 w-[4.5rem] rounded-sm pointer-coarse:w-20 pointer-coarse:sm:w-24 pl-1.5 text-right text-xs tabular-nums sm:text-xs"
			/>
			<span>{t("tracks.gapUnit")}</span>
		</Label>
	)
}

/** A lane's small square buttons: loop, skip, swap, remove. */
export function LaneButton({
	label,
	onClick,
	active = false,
	danger = false,
	disabled = false,
	busy = false,
	children,
}: {
	label: string
	onClick: () => void
	active?: boolean
	danger?: boolean
	disabled?: boolean
	busy?: boolean
	children: React.ReactNode
}) {
	return (
		<Button
			type="button"
			variant="ghost"
			size="icon-sm"
			title={label}
			aria-label={label}
			aria-pressed={active || undefined}
			disabled={disabled}
			loading={busy}
			onClick={onClick}
			className={cn(
				"h-6 w-6 shrink-0 rounded-md text-zinc-400",
				active && "bg-sky-500/30 text-sky-200 hover:bg-sky-500/40 hover:text-sky-100",
				danger && "hover:text-red-400",
			)}
		>
			{children}
		</Button>
	)
}
