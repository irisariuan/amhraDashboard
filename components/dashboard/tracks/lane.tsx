"use client"
import { TimerIcon } from "@radix-ui/react-icons"
import { useRef, useState } from "react"
import { liveSender } from "@/lib/live-sender"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NumberDisplay } from "@/components/ui/number-display"
import { Slider } from "@/components/ui/slider"
import { useT } from "@/components/i18n/i18n-provider"

/**
 * A fader for a lane, heard while it is moved and sent for good when it is let
 * go. Let go again while it is being sent, the newest value follows after.
 * Reaches 200%, stretching to 500% when set higher, like the player's.
 */
export function Fader({
	volume,
	label,
	onDrag,
	onRelease,
}: {
	/** Linear: 1 is 100% */
	volume: number
	label: string
	/** While it is still held, a few times a second; false when it was refused */
	onDrag: (volume: number) => Promise<boolean>
	onRelease: (volume: number) => Promise<void>
}) {
	// With the end of the scale it began on, as the bot's value moves along
	const [held, setHeld] = useState<{ volume: number; max: number } | null>(null)
	const shown = held?.volume ?? volume
	const max = held?.max ?? (volume > 2 ? 500 : 200)
	const [live] = useState(liveSender)
	// Moved to, and not yet let go of there
	const moved = useRef<number | null>(null)
	const next = useRef<number | null>(null)
	const sending = useRef(false)
	const change = (to: number) => {
		moved.current = to
		setHeld({ volume: to, max })
		live.push(() => onDrag(to))
	}
	const release = async () => {
		const to = moved.current
		if (to === null) return
		moved.current = null
		if (sending.current) {
			next.current = to
			return
		}
		sending.current = true
		let sent = to
		try {
			for (;;) {
				await live.settle()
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
			setHeld(now => (now?.volume === sent && moved.current === null ? null : now))
		}
	}
	return (
		<Label className="flex items-center gap-2 text-xs font-normal text-zinc-400">
			<Slider
				max={max}
				steps={1}
				dots={25}
				// The queues around it scroll
				wheel="focused"
				value={Math.round(shown * 100)}
				aria-label={label}
				onChange={event => change(Number(event.target.value) / 100)}
				onPointerUp={release}
				// Back where it was by now, which has to be heard too
				onPointerCancel={release}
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
