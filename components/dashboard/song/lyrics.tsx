"use client"
import { MagnifyingGlassIcon, MinusIcon, PlusIcon, ResetIcon } from "@radix-ui/react-icons"
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { notify, retry } from "@/components/ui/toast"
import { songFailed } from "./song-toasts"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { LyricsSkeleton } from "./skeletons"
import { useLyrics } from "@/hooks/use-lyrics"
import { usePlaybackTime } from "@/hooks/use-player"
import { editSong, songKey } from "@/lib/api/songs"
import { type LyricLine, SongEditType, type SongReply } from "@/lib/api/types"
import { setLyricsDelay } from "@/lib/api/videos"
import { cn } from "@/lib/utils"
import { useT } from "@/components/i18n/i18n-provider"
import { Empty } from "@/components/ui/empty"
import { MicVocal } from "lucide-react"
import { NumberDisplay } from "@/components/ui/number-display"

/** After a manual scroll, leave the user in charge for this long */
const MANUAL_SCROLL_HOLD_MS = 4000
/** One press of the delay buttons; shift-click moves ten times as far */
const DELAY_STEP_MS = 100
/** The bot refuses delays beyond this either way */
const MAX_DELAY_MS = 10_000
/** Presses this close together are sent as one change */
const DELAY_SAVE_MS = 500

/** Index of the line showing at `ms`, or -1 before the first one. */
function lineIndexAt(lines: LyricLine[], ms: number) {
	let lo = 0
	let hi = lines.length - 1
	let found = -1
	while (lo <= hi) {
		const mid = (lo + hi) >> 1
		if (lines[mid].time <= ms) {
			found = mid
			lo = mid + 1
		} else hi = mid - 1
	}
	return found
}

/**
 * Lyrics for the playing track, from LRCLIB via the bot.
 *
 * Synced lyrics follow playback, scrolling the current line into view and
 * seeking when a line is clicked; plain lyrics are shown as text. The match is
 * guessed from the YouTube title, so a search box can replace it.
 */
export function Lyrics({ data, playerId }: { data: SongReply; playerId: string }) {
	const t = useT()
	const link = data.song?.link ?? null
	// A search belongs to the track it was typed for; a new song drops it
	const [search, setSearch] = useState<{ query: string; link: string | null } | null>(null)
	const query = search && search.link === link ? search.query : null
	const [draft, setDraft] = useState("")

	const { data: reply, error, isLoading } = useLyrics(playerId, link, query)
	// Without a search, an answer for another track is stale
	const lyrics = reply && (query || reply.link === link) ? reply.content : null

	// The delay is the playing song's, shared with everyone who plays it. The
	// synced times arrive already moved by `reply.delayMs`; a change shows at
	// once by moving them the difference, and is saved after a pause
	const savedDelay = reply?.delayMs ?? 0
	const [draftDelay, setDraftDelay] = useState<{ ms: number; link: string | null } | null>(null)
	const delayMs = draftDelay && draftDelay.link === link ? draftDelay.ms : savedDelay
	const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
	useEffect(() => () => clearTimeout(saveTimer.current), [])
	const synced = useMemo(() => {
		const shift = delayMs - savedDelay
		if (!lyrics?.synced || !shift) return lyrics?.synced ?? null
		return lyrics.synced.map(line => ({ ...line, time: Math.max(0, line.time + shift) }))
	}, [lyrics, delayMs, savedDelay])

	async function saveDelay(ms: number | null) {
		if (!link) return
		const saved = await setLyricsDelay(playerId, link, ms)
		if (!saved) {
			notify.error(t("lyrics.delayFailed"), { description: t("toast.refused"), action: retry(t, () => void saveDelay(ms)) })
			setDraftDelay(null)
			return
		}
		// A nudge already shows its value, and may have been followed by another
		if (ms === null) setDraftDelay({ ms: saved.delayMs, link })
		await mutate(["lyrics", playerId, link, query])
	}

	function nudgeDelay(by: number) {
		const ms = Math.max(-MAX_DELAY_MS, Math.min(MAX_DELAY_MS, delayMs + by))
		setDraftDelay({ ms, link })
		clearTimeout(saveTimer.current)
		saveTimer.current = setTimeout(() => saveDelay(ms), DELAY_SAVE_MS)
	}

	function resetDelay() {
		clearTimeout(saveTimer.current)
		saveDelay(null)
	}

	function submit(event: React.FormEvent) {
		event.preventDefault()
		const value = draft.trim()
		if (value) setSearch({ query: value, link })
	}

	const searchForm = (
		<form onSubmit={submit} className="flex items-center gap-2 px-2">
			<Input
				type="search"
				value={draft}
				onChange={event => setDraft(event.target.value)}
				placeholder={t("lyrics.searchPlaceholder")}
				className="h-8 flex-1 text-sm"
			/>
			<Button type="submit" size="icon" variant="ghost" className="h-8 w-8" title={t("lyrics.search")}>
				<MagnifyingGlassIcon />
			</Button>
			{query && (
				<Button
					type="button"
					size="icon"
					variant="ghost"
					className="h-8 w-8"
					title={t("lyrics.backToAuto")}
					onClick={() => {
						setSearch(null)
						setDraft("")
					}}
				>
					<ResetIcon />
				</Button>
			)}
		</form>
	)

	if (!link && !query) {
		return <Empty small icon={<MicVocal />} title={t("lyrics.playSomething")} />
	}
	let body: React.ReactNode
	if (isLoading || (!error && !reply)) {
		// The search field stays, so another song can be searched for at once
		body = <LyricsSkeleton />
	} else if (error) {
		body = <Empty small icon={<MicVocal />} title={t("lyrics.unavailable")} />
	} else if (!lyrics) {
		body = <Empty small icon={<MicVocal />} title={query ? t("lyrics.notFoundFor", { query }) : t("lyrics.notFoundSong")} />
	} else if (!lyrics.synced && !lyrics.plain) {
		body = <Empty small icon={<MicVocal />} title={lyrics.instrumental ? t("lyrics.instrumental") : t("lyrics.notFound")} />
	} else {
		// A search is nearly always for the playing song, so it follows too
		const canFollow = Boolean(lyrics.synced && data.song)
		body = (
			<>
				<div className="flex items-baseline justify-between gap-2 px-2">
					<div className="min-w-0">
						<p className="truncate text-sm font-medium">{lyrics.trackName}</p>
						<p className="truncate text-xs text-zinc-500">
							{lyrics.artistName}
							{lyrics.albumName ? ` · ${lyrics.albumName}` : ""}
						</p>
					</div>
					<span className="flex-none text-[10px] uppercase tracking-wide text-zinc-500">
						{canFollow ? t("lyrics.synced") : t("lyrics.plain")} · LRCLIB
					</span>
				</div>
				{canFollow && synced && (
					<DelayControl
						delayMs={delayMs}
						onNudge={nudgeDelay}
						onReset={resetDelay}
					/>
				)}
				{canFollow && synced ? (
					<SyncedLyrics lines={synced} data={data} playerId={playerId} />
				) : (
					<p className="whitespace-pre-line px-2 text-sm leading-7 text-zinc-300">
						{lyrics.plain ?? lyrics.synced?.map(line => line.text).join("\n")}
					</p>
				)}
			</>
		)
	}

	return (
		<div className="flex flex-col gap-3 pb-4">
			{searchForm}
			{body}
		</div>
	)
}

function DelayControl({
	delayMs,
	onNudge,
	onReset,
}: {
	delayMs: number
	onNudge: (by: number) => void
	onReset: () => void
}) {
	const t = useT()
	const step = (sign: number) => (event: React.MouseEvent) =>
		onNudge(sign * DELAY_STEP_MS * (event.shiftKey ? 10 : 1))
	return (
		<div className="flex items-center gap-1 px-2 text-xs text-zinc-400">
			<span className="mr-auto">{t("lyrics.timing")}</span>
			<Button
				size="icon"
				variant="ghost"
				className="h-7 w-7"
				title={t("lyrics.sooner")}
				disabled={delayMs <= -MAX_DELAY_MS}
				onClick={step(-1)}
			>
				<MinusIcon />
			</Button>
			<span className="w-14 text-center" aria-live="polite">
				<NumberDisplay value={delayMs} format={ms => `${ms > 0 ? "+" : ""}${(ms / 1000).toFixed(1)} s`} />
			</span>
			<Button
				size="icon"
				variant="ghost"
				className="h-7 w-7"
				title={t("lyrics.later")}
				disabled={delayMs >= MAX_DELAY_MS}
				onClick={step(1)}
			>
				<PlusIcon />
			</Button>
			<Button
				size="icon"
				variant="ghost"
				className="h-7 w-7"
				title={t("lyrics.resetTiming")}
				onClick={onReset}
			>
				<ResetIcon />
			</Button>
		</div>
	)
}

function SyncedLyrics({
	lines,
	data,
	playerId,
}: {
	lines: LyricLine[]
	data: SongReply
	playerId: string
}) {
	const t = useT()
	const time = usePlaybackTime(data)
	const current = lineIndexAt(lines, time * 1000)
	const containerRef = useRef<HTMLDivElement>(null)
	const manualUntil = useRef(0)

	// Scroll the panel's own viewport, not the page: scrollIntoView would move
	// every scrollable ancestor, including the window on a phone
	useEffect(() => {
		if (Date.now() < manualUntil.current) return
		const container = containerRef.current
		const viewport = container?.closest<HTMLElement>("[data-radix-scroll-area-viewport]")
		const line = container?.querySelector<HTMLElement>(`[data-line="${Math.max(current, 0)}"]`)
		if (!viewport || !line) return
		const lineTop = line.getBoundingClientRect().top - viewport.getBoundingClientRect().top
		viewport.scrollTo({
			top: viewport.scrollTop + lineTop - viewport.clientHeight / 3,
			behavior: "smooth",
		})
	}, [current])

	function holdScroll() {
		manualUntil.current = Date.now() + MANUAL_SCROLL_HOLD_MS
	}

	const canSeek = data.canSeek
	const seek = useCallback(
		async (line: LyricLine) => {
			if (!canSeek) return
			if (!(await editSong(playerId, SongEditType.SetTime, { sec: Math.floor(line.time / 1000) }))) {
				songFailed(t, "player.seekFailed")
			}
			manualUntil.current = 0
			mutate(songKey(playerId))
		},
		[canSeek, playerId, t],
	)

	return (
		<div
			ref={containerRef}
			onWheel={holdScroll}
			onTouchMove={holdScroll}
			className="flex flex-col px-1"
		>
			{lines.map((line, index) => (
				<Line
					key={`${index}-${line.time}`}
					index={index}
					line={line}
					state={index === current ? "current" : index < current ? "past" : "future"}
					seekable={data.canSeek}
					onSeek={seek}
				/>
			))}
		</div>
	)
}

// Memoised so the 100 ms playback tick only re-renders the lines whose state moved
const Line = memo(function Line({
	index,
	line,
	state,
	seekable,
	onSeek,
}: {
	index: number
	line: LyricLine
	state: "past" | "current" | "future"
	seekable: boolean
	onSeek: (line: LyricLine) => void
}) {
	const className = useMemo(
		() =>
			cn(
				"h-auto justify-start whitespace-normal rounded-md px-2 py-1 text-left font-normal leading-snug transition-[color,font-size,background-color] duration-300 disabled:cursor-default disabled:opacity-100",
				state === "current" && "text-base font-semibold text-sky-200",
				state === "past" && "text-zinc-500",
				state === "future" && "text-zinc-300",
				state === "current" && "hover:text-sky-200",
			),
		[state],
	)
	return (
		<Button
			type="button"
			variant="ghost"
			data-line={index}
			disabled={!seekable}
			onClick={() => onSeek(line)}
			className={className}
			aria-current={state === "current" ? "true" : undefined}
		>
			{line.text || "♪"}
		</Button>
	)
})
