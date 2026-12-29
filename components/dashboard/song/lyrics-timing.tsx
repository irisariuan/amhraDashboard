"use client"
import { ResetIcon } from "@/components/shared/icons"
import { AudioWaveform } from "lucide-react"
import { useMemo, useState } from "react"
import { useT } from "@/components/i18n/i18n-provider"
import { Button } from "@/components/ui/button"
import { Fold } from "@/components/ui/fold"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NumberDisplay } from "@/components/ui/number-display"
import { Timeline, type TimelineClip } from "@/components/ui/timeline"
import { usePlaybackTime } from "@/hooks/use-player"
import type { LyricLine, SongReply } from "@/lib/api/types"

/** One step of the number, in seconds */
const STEP = 0.1
/** A dragged line goes to whole ones of these (ms) */
const FINE_MS = 10
/** How much of the song the timeline shows at first */
const SPAN_MS = 20_000
/** How long the last line is drawn, when the song does not say where it ends */
const LAST_MS = 5000
const ROWS = [{ id: "lines" }]

const write = (ms: number) => `${ms > 0 ? "+" : ""}${Number((ms / 1000).toFixed(2))} s`

/** How much sooner or later the lines of a song show: drag them against the playhead, or set the number */
export function LyricsTiming({
	lines,
	data,
	delayMs,
	maxMs,
	onChange,
	onReset,
	open,
	onOpenChange,
}: {
	/** With the delay in */
	lines: LyricLine[]
	data: SongReply
	delayMs: number
	/** The furthest either way */
	maxMs: number
	onChange: (ms: number) => void
	onReset: () => void
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const t = useT()
	return (
		<Fold
			icon={<AudioWaveform />}
			title={t("lyrics.timing")}
			hint={<NumberDisplay value={delayMs} format={write} />}
			open={open}
			onOpenChange={onOpenChange}
			className="mx-2"
		>
			<div className="grid gap-3">
				{open && <Lines lines={lines} data={data} delayMs={delayMs} maxMs={maxMs} onChange={onChange} />}
				<p className="text-xs text-zinc-400">{t("lyrics.timingHint")}</p>
				<div className="flex items-end gap-2">
					<Seconds delayMs={delayMs} maxMs={maxMs} onChange={onChange} />
					<Button variant="ghost" size="icon" title={t("lyrics.resetTiming")} aria-label={t("lyrics.resetTiming")} onClick={onReset}>
						<ResetIcon />
					</Button>
				</div>
			</div>
		</Fold>
	)
}

function Lines({ lines, data, delayMs, maxMs, onChange }: Omit<Parameters<typeof LyricsTiming>[0], "onReset" | "open" | "onOpenChange">) {
	const t = useT()
	const now = usePlaybackTime(data) * 1000
	const last = lines[lines.length - 1]?.time ?? 0
	const length = Math.max((data.song?.duration ?? 0) * 1000, last + LAST_MS)
	const clips = useMemo(
		() =>
			lines.flatMap((line, i): TimelineClip[] => {
				const end = lines[i + 1]?.time ?? length
				// Two lines at once: the later one is the one that shows
				return end > line.time ? [{ id: String(i), row: "lines", start: line.time, end, label: line.text || "♪" }] : []
			}),
		[lines, length],
	)
	return (
		<Timeline
			aria-label={t("lyrics.timing")}
			rows={ROWS}
			clips={clips}
			length={length}
			unit="ms"
			now={Math.min(now, length)}
			follow={SPAN_MS}
			together={{ least: -maxMs - delayMs, most: maxMs - delayMs }}
			onChange={(id, to) => {
				const by = to.start - lines[Number(id)].time
				onChange(Math.round((delayMs + by) / FINE_MS) * FINE_MS)
			}}
		/>
	)
}

function Seconds({ delayMs, maxMs, onChange }: Pick<Parameters<typeof LyricsTiming>[0], "delayMs" | "maxMs" | "onChange">) {
	const t = useT()
	// What is typed, such as "0." or nothing, until the delay is another one
	const [typed, setTyped] = useState<{ text: string; ms: number } | null>(null)
	const max = maxMs / 1000
	return (
		<Label className="grid flex-1 gap-1.5 text-xs font-normal text-zinc-400">
			{t("lyrics.seconds")}
			<Input
				type="number"
				numpad="digits"
				min={-max}
				max={max}
				step={STEP}
				// The bot's own default can be between two steps
				showInvalid={false}
				value={typed?.ms === delayMs ? typed.text : String(delayMs / 1000)}
				onChange={event => {
					const text = event.target.value
					const ms = text === "" ? delayMs : Math.round(Math.max(-max, Math.min(max, Number(text))) * 1000)
					setTyped({ text, ms })
					if (ms !== delayMs) onChange(ms)
				}}
				onBlur={() => setTyped(null)}
			/>
		</Label>
	)
}
