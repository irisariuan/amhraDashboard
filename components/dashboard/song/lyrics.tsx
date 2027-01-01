"use client"
import { MagnifyingGlassIcon, ResetIcon } from "@/components/shared/icons"
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { notify, retry } from "@/components/ui/toast"
import { songFailed } from "./song-toasts"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { LyricsSkeleton } from "./skeletons"
import { lyricsKey, useLyrics } from "@/hooks/use-lyrics"
import { type Away, useFollowLine } from "@/hooks/use-follow-line"
import { useWordsShape } from "@/hooks/use-words-shape"
import { usePlaybackTime } from "@/hooks/use-player"
import { editSong, songKey, isFetched } from "@/lib/api/songs"
import { type LyricLine, type LyricsSource, SongEditType, type SongReply } from "@/lib/api/types"
import { rememberLyricsSource, setLyricsDelay } from "@/lib/api/videos"
import { cn } from "@/lib/utils"
import { useI18n, useT } from "@/components/i18n/i18n-provider"
import { LANG_TAGS } from "@/lib/i18n/config"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Empty, GLOW_ROOM } from "@/components/ui/empty"
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion"
import { ArrowDown, ArrowUp, MicVocal } from "lucide-react"
import { LyricsTiming } from "./lyrics-timing"

/** The bot refuses delays beyond this either way */
const MAX_DELAY_MS = 10_000
/** Changes this close together are sent as one change */
const DELAY_SAVE_MS = 500

/** The menu's way back to what the bot would show by itself */
const AUTOMATIC = "automatic"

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
 * Lyrics for the playing track, from the places the bot finds them: LRCLIB,
 * YouTube Music and the video's subtitles, with a menu to switch between them.
 *
 * Synced lyrics follow playback, scrolling the current line into view and
 * seeking when a line is clicked; plain lyrics are shown as text. The match is
 * guessed from the YouTube title, so a search box can replace it.
 */
export function Lyrics({ data, playerId }: { data: SongReply; playerId: string }) {
	const t = useT()
	const lang = LANG_TAGS[t.lang]
	const link = data.song?.link ?? null
	// A search belongs to the track it was typed for; a new song drops it
	const [search, setSearch] = useState<{ query: string; link: string | null } | null>(null)
	const query = search && search.link === link ? search.query : null
	const [draft, setDraft] = useState("")
	const [timing, setTiming] = useState(false)

	// A picked source belongs to the song and search it was picked for
	const [picked, setPicked] = useState<{ source: string; link: string | null; query: string | null } | null>(null)
	const wanted = picked && picked.link === link && picked.query === query ? picked.source : null

	const { data: reply, error, isLoading } = useLyrics(playerId, lang, link, query, wanted)
	// The menu stays while another source loads, or fails to
	const [known, setKnown] = useState<{ sources: LyricsSource[]; link: string | null; query: string | null } | null>(null)
	const answered = reply && (query || reply.link === link) ? reply.sources : undefined
	if (answered && (known?.sources !== answered || known.link !== link || known.query !== query)) {
		setKnown({ sources: answered, link, query })
	}
	const sources = known && known.link === link && known.query === query ? known.sources : []
	const source = reply ? (reply.source ?? null) : wanted
	// Without a search, an answer for another track is stale
	const lyrics = reply && (query || reply.link === link) ? reply.content : null

	// The delay is the playing song's for this source, shared with everyone who plays it. The
	// synced times arrive already moved by `reply.delayMs`; a change shows at
	// once by moving them the difference, and is saved after a pause
	const savedDelay = reply?.delayMs ?? 0
	const [draftDelay, setDraftDelay] = useState<{ ms: number; link: string | null; source: string | null } | null>(null)
	const delayMs = draftDelay && draftDelay.link === link && draftDelay.source === source ? draftDelay.ms : savedDelay
	const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
	useEffect(() => () => clearTimeout(saveTimer.current), [])
	const synced = useMemo(() => {
		const shift = delayMs - savedDelay
		if (!lyrics?.synced || !shift) return lyrics?.synced ?? null
		return lyrics.synced.map(line => ({ ...line, time: Math.max(0, line.time + shift) }))
	}, [lyrics, delayMs, savedDelay])

	async function saveDelay(ms: number | null) {
		if (!link) return
		const saved = await setLyricsDelay(playerId, link, ms, source ?? undefined)
		if (!saved) {
			notify.error(t("lyrics.delayFailed"), { description: t("toast.refused"), action: retry(t, () => void saveDelay(ms)) })
			setDraftDelay(null)
			return
		}
		// A change already shows its value, and may have been followed by another
		if (ms === null) setDraftDelay({ ms: saved.delayMs, link, source })
		await mutate(lyricsKey(playerId, lang, link, query, wanted))
	}

	function changeDelay(ms: number) {
		setDraftDelay({ ms, link, source })
		clearTimeout(saveTimer.current)
		saveTimer.current = setTimeout(() => saveDelay(ms), DELAY_SAVE_MS)
	}

	function resetDelay() {
		clearTimeout(saveTimer.current)
		saveDelay(null)
	}

	// The bot remembers a pick for the songs after this one too. One at a time,
	// so the last pick is the one that stays
	const saving = useRef<Promise<unknown>>(Promise.resolve())
	const remember = (id: string | null) => {
		const saved = saving.current.then(() => rememberLyricsSource(playerId, link, id))
		saving.current = saved
		return saved
	}

	async function pickSource(id: string) {
		if (id !== AUTOMATIC) {
			setPicked({ source: id, link, query })
			void remember(id)
			return
		}
		const forgotten = await remember(null)
		setPicked(null)
		if (!forgotten && reply?.picked) {
			notify.error(t("lyrics.automaticFailed"), { description: t("toast.refused"), action: retry(t, () => void pickSource(id)) })
			return
		}
		await mutate(lyricsKey(playerId, lang, link, query, null))
	}

	function submit(event: React.FormEvent) {
		event.preventDefault()
		const value = draft.trim()
		if (!value) return
		setSearch({ query: value, link })
		// The lyrics it finds follow the song, but not while the box is typed in
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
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
		return <Empty small icon={<MicVocal />} title={t("lyrics.playSomething")} className={GLOW_ROOM} />
	}
	let body: React.ReactNode
	if (isLoading || (!error && !reply)) {
		// The search field stays, so another song can be searched for at once
		body = <LyricsSkeleton />
	} else if (error) {
		body = <Empty small icon={<MicVocal />} title={wanted ? t("lyrics.sourceFailed") : t("lyrics.unavailable")} />
	} else if (!lyrics) {
		body = <Empty small icon={<MicVocal />} title={query ? t("lyrics.notFoundFor", { query }) : t("lyrics.notFoundSong")} />
	} else if (!lyrics.synced && !lyrics.plain) {
		body = <Empty small icon={<MicVocal />} title={lyrics.instrumental ? t("lyrics.instrumental") : t("lyrics.notFound")} />
	} else {
		// A search is nearly always for the playing song, so it follows too
		const canFollow = Boolean(lyrics.synced && data.song)
		body = (
			<>
				<div className="mx-2 flex items-baseline justify-between gap-2">
					<div className="amhra-bare min-w-0">
						<p className="truncate text-sm font-medium">{lyrics.trackName}</p>
						<p className="truncate text-xs text-zinc-500">
							{lyrics.artistName}
							{lyrics.albumName ? ` · ${lyrics.albumName}` : ""}
						</p>
					</div>
					<span className="amhra-bare flex-none text-[10px] uppercase tracking-wide text-zinc-500">
						{canFollow ? t("lyrics.synced") : t("lyrics.plain")}
						{sources.length ? (lyrics.credit ? ` · ${lyrics.credit}` : "") : " · LRCLIB"}
					</span>
				</div>
				{canFollow && synced && (
					<LyricsTiming lines={synced} data={data} delayMs={delayMs} maxMs={MAX_DELAY_MS} onChange={changeDelay} onReset={resetDelay} open={timing} onOpenChange={setTiming} />
				)}
				{canFollow && synced ? (
					<SyncedLyrics lines={synced} data={data} playerId={playerId} still={timing} />
				) : (
					<PlainLyrics text={lyrics.plain ?? lyrics.synced?.map(line => line.text).join("\n") ?? ""} />
				)}
			</>
		)
	}

	return (
		<div className="flex flex-col gap-3 pb-4">
			{searchForm}
			{sources.length > 0 && (
				<SourceMenu sources={sources} value={source} automatic={Boolean(wanted || reply?.picked)} onPick={id => void pickSource(id)} />
			)}
			{body}
		</div>
	)
}

/** Which of the places that have the song's lyrics to show them from */
function SourceMenu({
	sources,
	value,
	automatic,
	onPick,
}: {
	sources: LyricsSource[]
	value: string | null
	/** Whether there is a pick to go back from */
	automatic: boolean
	onPick: (id: string) => void
}) {
	const { t, lang } = useI18n()
	const name = (source: LyricsSource) => {
		if (source.kind === "lrclib") return "LRCLIB"
		if (source.kind === "youtube-music") return "YouTube Music"
		let language = source.language ?? ""
		try {
			language = new Intl.DisplayNames([LANG_TAGS[lang]], { type: "language" }).of(language) ?? language
		} catch {
			// Not a code Intl knows; shown as it is
		}
		const notes = [source.label, source.auto && t("lyrics.auto")].filter(Boolean).join(", ")
		return t("lyrics.captions", { language: notes ? `${language} (${notes})` : language })
	}
	return (
		<div className="px-2">
			<Select value={value ?? ""} onValueChange={onPick}>
				<SelectTrigger aria-label={t("lyrics.source")} className="h-8 text-sm">
					<SelectValue placeholder={t("lyrics.source")} />
				</SelectTrigger>
				<SelectContent>
					{automatic && <SelectItem value={AUTOMATIC}>{t("lyrics.automatic")}</SelectItem>}
					{sources.map(source => (
						<SelectItem key={source.id} value={source.id}>{name(source)}</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	)
}

function PlainLyrics({ text }: { text: string }) {
	const ref = useRef<HTMLParagraphElement>(null)
	useWordsShape(ref, text)
	return <p ref={ref} className="amhra-bare mx-2 w-fit whitespace-pre-line text-sm leading-7 text-zinc-300">{text}</p>
}

function SyncedLyrics({
	lines,
	data,
	playerId,
	still,
}: {
	lines: LyricLine[]
	data: SongReply
	playerId: string
	/** Does not scroll along: the timing above it is being set */
	still: boolean
}) {
	const t = useT()
	const time = usePlaybackTime(data)
	const current = lineIndexAt(lines, time * 1000)
	const containerRef = useRef<HTMLDivElement>(null)
	useWordsShape(containerRef, lines)
	// Not while the view it is in goes away, which would scroll the next one
	const here = useIsPresent()
	const { away, back } = useFollowLine(containerRef, Math.max(current, 0), still || !here)

	const song = data.song?.link
	const seek = useCallback(
		async (line: LyricLine) => {
			if (!(await editSong(playerId, SongEditType.SetTime, { sec: Math.floor(line.time / 1000), url: song }))) {
				songFailed(t, "player.seekFailed")
			}
			mutate(songKey(playerId))
		},
		[playerId, song, t],
	)

	return (
		<div>
			<div ref={containerRef} className="amhra-bare mx-1 flex w-fit flex-col">
				{lines.map((line, index) => (
					<Line
						key={`${index}-${line.time}`}
						index={index}
						line={line}
						state={index === current ? "current" : index < current ? "past" : "future"}
						processing={!isFetched(data, Math.floor(line.time / 1000))}
						onSeek={seek}
					/>
				))}
			</div>
			{/* Beside the lines, which are only as wide as their words: this is in the middle of the whole panel */}
			<BackToLine away={away} onBack={back} />
		</div>
	)
}

/** Floats over the lyrics, just above the playback bar, while the current line is out of sight */
function BackToLine({ away, onBack }: { away: Away; onBack: () => void }) {
	const t = useT()
	const reduce = useReducedMotion()
	const Arrow = away === "up" ? ArrowUp : ArrowDown
	const hidden = { opacity: 0, y: reduce ? 0 : 12, scale: reduce ? 1 : 0.9 }
	return (
		// Not sticky: on a phone that would stick to the panel, which does not scroll there
		<div className="flex justify-center">
			<AnimatePresence>
				{away && (
					<motion.div
						// A finger that starts here scrolls the lyrics
						data-no-rubber
						initial={hidden}
						animate={{ opacity: 1, y: 0, scale: 1 }}
						exit={{ ...hidden, pointerEvents: "none" }}
						transition={{ type: "spring", stiffness: 500, damping: 34 }}
						className="fixed bottom-[calc(var(--playback-bar,0px)+1rem)] z-10"
					>
						<Button type="button" variant="outline" size="sm" onClick={onBack} icon={<Arrow aria-hidden className="h-3.5 w-3.5" />} className="h-8 gap-1.5 rounded-full bg-page/85 text-xs shadow-lg backdrop-blur-md hover:bg-page">
							{t("lyrics.backToLine")}
						</Button>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	)
}

// Memoised so the 100 ms playback tick only re-renders the lines whose state moved
const Line = memo(function Line({
	index,
	line,
	state,
	processing,
	onSeek,
}: {
	index: number
	line: LyricLine
	state: "past" | "current" | "future"
	/** Not fetched yet, so it cannot be moved to */
	processing: boolean
	onSeek: (line: LyricLine) => void
}) {
	const t = useT()
	const className = useMemo(
		() =>
			cn(
				"h-auto justify-start whitespace-normal rounded-md px-2 py-1 text-left font-normal leading-snug transition-[color,font-size,background-color] duration-300 disabled:cursor-default disabled:opacity-100",
				state === "current" && "text-base font-semibold text-sky-200",
				state === "past" && "text-zinc-500",
				state === "future" && "text-zinc-300",
				state === "current" && "hover:text-sky-200",
				processing && "text-zinc-600",
			),
		[state, processing],
	)
	return (
		<Button
			type="button"
			variant="ghost"
			data-line={index}
			data-sung={state === "past" || undefined}
			disabled={processing}
			title={processing ? t("player.processing") : undefined}
			onClick={() => onSeek(line)}
			className={className}
			aria-current={state === "current" ? "true" : undefined}
		>
			{line.text || "♪"}
		</Button>
	)
})
