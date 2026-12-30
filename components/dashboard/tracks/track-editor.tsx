"use client"
import { LoopIcon, PlayPauseIcon, PlusIcon, TrackNextIcon, TrashIcon, useAdded } from "@/components/shared/icons"
import { useRef, useState } from "react"
import { notify, retry } from "@/components/ui/toast"
import { thumbnailFor } from "../song/video-card"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Bone, SkeletonView } from "@/components/ui/skeleton"
import { AudioLines } from "lucide-react"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { Timeline, type TimelineClip, type TimelineRow } from "@/components/ui/timeline"
import { useNow } from "@/hooks/use-now"
import { usePlayer } from "@/hooks/use-player"
import { useVideosDetails } from "@/hooks/use-video-details"
import {
	addMixSong,
	editSong,
	moveMixSong,
	songKey,
	type MixError,
	type TrackSettings,
	failure as whyFailed,
} from "@/lib/api/songs"
import {
	isYoutubeVideoUrl,
	MAX_MIX_TRACKS,
	SongEditType,
	type MixSong,
	type MixTrack,
	type SearchHit,
	type SongReply,
} from "@/lib/api/types"
import { searchYoutube } from "@/lib/api/videos"
import { formatClock } from "@/lib/format"
import { writeTime } from "@/lib/time-span"
import { cn } from "@/lib/utils"
import { SearchResults, useYoutubeSearch } from "../song/search-results"
import { Fader, GapInput, LaneButton } from "./lane"
import { addMove, applyMove, freeNumber, layOut, NEW_LANE, place, type Move } from "./timeline"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey } from "@/lib/i18n/translate"

const ERROR_TEXT: Record<MixError, MessageKey> = {
	not_connected: "mix.error.notConnected",
	full: "tracks.error.full",
	not_found: "tracks.error.notFound",
	rejected: "mix.error.rejected",
	failed: "tracks.error.failed",
}

/** How much of the queues is in view at first (ms) */
const SPAN_MS = 6 * 60_000
/** Room before the first song and after the last one, to drop a song there */
const ROOM_MS = 2 * 60_000
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** How often the playhead moves on */
const TICK_MS = 250
/** The column with the queues' controls */
const SIDE = "w-44 sm:w-60"
const LANE_HEIGHT = 112
const NEW_HEIGHT = 64

const midnightBefore = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)
/** A time since midnight, as the clock shows it */
const clock = (ms: number) => writeTime(((Math.round(ms / 1000) * 1000) % DAY + DAY) % DAY, "second", true)

/**
 * Every queue the guild has, as a track editor: one lane each, queue 1 on
 * top, all alike — each plays one song at a time, with its own volume, gap,
 * loop and pause. Time runs left to right, as on the clock; songs can be
 * dragged along a lane, between lanes, or out to a new queue.
 */
export function TrackEditor({ playerId }: { playerId: string }) {
	const t = useT()
	const { data, isLoading } = usePlayer(playerId, 1000)
	if (isLoading) return <EditorSkeleton />
	if (!data) {
		return <Empty icon={<AudioLines />} title={t("player.notInitialized")} className="h-full justify-center" />
	}
	if (!data.queues?.length) {
		return <Empty icon={<AudioLines />} title={t("tracks.tooOld")} className="h-full justify-center" />
	}
	return <Editor key={playerId} data={data} lanes={data.queues} playerId={playerId} />
}

/** The editor before it is known what is queued: the toolbar, a ruler and two lanes with songs */
export function EditorSkeleton() {
	const t = useT()
	const side = "flex w-44 shrink-0 border-r border-ink/10 px-2.5 sm:w-60"
	return (
		<SkeletonView fill className="flex h-full min-h-0 flex-col gap-3">
			<div className="flex flex-wrap items-center gap-2">
				<div className="flex min-w-0 flex-[1_1_24rem] flex-wrap items-center gap-2">
					<Bone className="h-10 min-w-48 flex-1" />
					<Bone className="h-10 w-36" />
					<Bone className="h-10 w-10" />
				</div>
				<Bone className="h-8 w-52" />
			</div>
			<div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-ink/10 bg-zinc-950">
				<div className={cn(side, "h-7 w-full items-center border-b border-r-0 bg-zinc-900 text-[11px] text-zinc-500 sm:w-full")}>
					{t("tracks.lanes")}
				</div>
				{[["w-52", "w-72", "w-40"], ["w-64", "w-44"]].map((songs, lane) => (
					<div key={lane} className="flex border-b border-ink/5" style={{ height: LANE_HEIGHT }}>
						<div className={cn(side, "flex-col justify-center gap-1.5")}>
							<div className="flex items-center gap-1.5">
								<Bone className="h-2.5 w-2.5 rounded-full" />
								<Bone className="h-3.5 w-14 rounded" />
								<Bone className="ml-auto h-6 w-[4.5rem] rounded-md" />
							</div>
							<Bone className="h-4 w-full rounded" />
							<Bone className="h-6 w-24 rounded" />
						</div>
						<div className="flex min-w-0 gap-2 overflow-hidden py-1.5 pl-[12%]">
							{songs.map(width => (
								<Bone key={width} className={cn("h-full rounded-md", width)} />
							))}
						</div>
					</div>
				))}
				<div className="flex h-16">
					<div className={cn(side, "items-center")}>
						<Bone className="h-9 w-28" />
					</div>
					<div className="m-2 flex-1 rounded-md border border-dashed border-ink/10" />
				</div>
			</div>
		</SkeletonView>
	)
}

function Editor({
	data,
	lanes: told,
	playerId,
}: {
	data: SongReply
	lanes: MixTrack[]
	playerId: string
}) {
	const t = useT()
	const [busy, setBusy] = useState<string | null>(null)
	// Midnight, so that the ruler has whole hours and minutes on the clock
	const [origin] = useState(() => midnightBefore(Date.now()))
	const now = useNow(true, TICK_MS)

	// Queue 1 is not one of the mix's places
	const maxQueues = (data.mix?.maxTracks ?? MAX_MIX_TRACKS) + 1
	const receivedAt = data.receivedAt ?? now
	const refresh = () => mutate(songKey(playerId))
	const { moves, add, settled } = useMoves(playerId, refresh)
	// Moves show at once, over every reply until the bot has answered them
	const lanes = moves.reduce<MixTrack[]>((all, move) => applyMove(all, move, receivedAt), told)
	const full = lanes.length >= maxQueues
	const named = useNamedLanes(lanes)
	// The clock can be up to a tick behind a reply that only just came
	const at = Math.max(now, receivedAt)
	const songs = layOut(named, receivedAt, at)
	const least = Math.floor((Math.min(at, ...songs.map(song => song.start)) - ROOM_MS) / MINUTE) * MINUTE
	const most = Math.ceil((Math.max(at, ...songs.map(song => song.end)) + ROOM_MS) / MINUTE) * MINUTE

	const running = useRef<Promise<void> | null>(null)
	/** One at a time: another meanwhile is dropped, or with `wait` comes after it */
	async function act(key: string, run: () => Promise<boolean>, failure: MessageKey, wait = false) {
		if (running.current && !wait) return
		while (running.current) await running.current.catch(() => {})
		const job = (async () => {
			setBusy(key)
			try {
				if (!(await run())) {
					const { why, final } = whyFailed(t)
					notify.error(t(failure), { description: why, action: final ? undefined : retry(t, () => void act(key, run, failure, wait)) })
				}
				await refresh()
			} finally {
				running.current = null
				setBusy(null)
			}
		})()
		running.current = job
		await job
	}

	const setLane = (lane: MixTrack, settings: TrackSettings) =>
		act(
			// Which one, so only the button that was pressed says it is busy
			`set:${lane.id}:${Object.keys(settings)[0]}`,
			() => editSong(playerId, SongEditType.SetMixTrack, { track: lane.id, ...settings }),
			"tracks.queueGone",
			settings.volume !== undefined,
		)

	const landing = (id: string, lane: string, start: number) =>
		lane === NEW_LANE && full ? null : place(start, songs.filter(song => song.id !== id), lane, at)

	function move(id: string, lane: string, start: number) {
		const from = songs.find(song => song.id === id)
		const to = landing(id, lane, start)
		if (from?.index == null || !to) return
		add({
			url: from.song.url,
			from: { track: from.lane, index: from.index },
			to: { track: lane === NEW_LANE ? freeNumber(lanes) : lane, index: to.index, gapMs: to.gapMs },
			at,
			isNew: lane === NEW_LANE,
		})
	}

	function remove(id: string) {
		const song = songs.find(one => one.id === id)
		if (song?.index == null) return
		const { lane, index } = song
		void act(
			`remove:${lane}:${index}`,
			async () => {
				await settled()
				return editSong(playerId, SongEditType.RemoveMixSong, { track: lane, index, url: song.song.url })
			},
			"tracks.removeSongFailed",
		)
	}

	const rows: TimelineRow[] = [
		...lanes.map(lane => ({
			id: lane.id,
			name: t("tracks.queueN", { n: lane.id }),
			height: LANE_HEIGHT,
			label: (
				<LaneHeader
					lane={lane}
					busy={busy}
					onSet={settings => setLane(lane, settings)}
					onDragVolume={volume => editSong(playerId, SongEditType.SetMixTrack, { track: lane.id, volume, dragging: true })}
					onSkip={() =>
						act(
							`skip:${lane.id}`,
							() => editSong(playerId, SongEditType.SkipMixTrack, { track: lane.id, url: (lane.playing ?? lane.loading)?.url }),
							"tracks.skipFailed",
						)
					}
					onRemove={
						// Queue 1 is the guild's own, and stays
						lane.id === "1"
							? undefined
							: () =>
									act(
										`remove:${lane.id}`,
										() => editSong(playerId, SongEditType.RemoveMixTrack, { track: lane.id }),
										"tracks.queueGone",
									)
					}
				/>
			),
		})),
		{
			id: NEW_LANE,
			name: t("tracks.newQueue"),
			height: NEW_HEIGHT,
			empty: full ? t("tracks.allQueues") : t("tracks.dragHere"),
			label: (
				<Button
					variant="ghost"
					size="sm"
					disabled={full}
					loading={busy === "add-track"}
					icon={<PlusIcon className="mr-1.5" />}
					onClick={() => act("add-track", () => editSong(playerId, SongEditType.AddMixTrack, {}), ERROR_TEXT.full)}
					className="text-zinc-400 hover:text-ink"
				>
					{full ? t("tracks.noRoom") : t("tracks.addQueue")}
				</Button>
			),
		},
	]

	const stalled = new Set(lanes.flatMap(lane => (lane.stalled ? [lane.id] : [])))
	const clips = songs.map(({ id, lane, song, start, end, state }): TimelineClip => {
		const waits = state === "playing" && stalled.has(lane)
		const length = song.durationMs ? formatClock(song.durationMs / 1000) : null
		return {
			id,
			row: lane,
			start: start - origin,
			end: end - origin,
			label: song.title ?? song.url,
			detail:
				state === "loading"
					? t("tracks.clipLoading")
					: waits
						? t("player.stalled")
					: state === "playing" && length
						? `${formatClock(positionAt(lanes, lane, receivedAt, at) / 1000)} / ${length}`
						: (length ?? t("tracks.lengthUnknown")),
			fixed: state !== "queued",
			playing: state === "playing",
			loading: state === "loading" || waits,
			unsure: !song.durationMs,
		}
	})
	// The silence before each song, from the end of the one before it or from now
	const gaps = songs.flatMap((song, i) => {
		const start = songs[i - 1]?.lane === song.lane ? songs[i - 1].end : at
		const ms = song.start - start
		return song.state === "queued" && ms >= 100
			? [{ row: song.lane, start: start - origin, end: song.start - origin, label: `${Math.round(ms / 100) / 10}s` }]
			: []
	})

	return (
		<div className="flex h-full min-h-0 flex-col gap-3">
			<Toolbar playerId={playerId} lanes={lanes} full={full} maxQueues={maxQueues} onChanged={refresh} />
			<Timeline
				aria-label={t("tracks.lanes")}
				className="min-h-0 flex-1 content-start"
				side={SIDE}
				rows={rows}
				clips={clips}
				gaps={gaps}
				begin={least - origin}
				length={most - origin}
				now={at - origin}
				tick={TICK_MS}
				follow={SPAN_MS}
				write={clock}
				fixedLength
				landAt={(clip, lane, start) => {
					const to = landing(clip.id, lane, start + origin)
					return to && to.start - origin
				}}
				onChange={(id, to) => move(id, to.row, to.start + origin)}
				onRemove={remove}
				onOpen={id => window.open(songs.find(song => song.id === id)?.song.url, "_blank", "noopener,noreferrer")}
			/>
		</div>
	)
}

/** Quiet this long (ms), a move is sent: held keys make many */
const SETTLE_MS = 300

/** Moves of songs, sent one after the other. `moves` are those the bot's replies may not have yet. */
function useMoves(playerId: string, refresh: () => Promise<unknown>) {
	const t = useT()
	const [moves, setMoves] = useState<readonly Move[]>([])
	const list = useRef<readonly Move[]>([])
	const working = useRef<Promise<void> | null>(null)
	const set = (next: readonly Move[]) => {
		list.current = next
		setMoves(next)
	}

	async function work() {
		while (list.current.length) {
			const wait = list.current[0].at + SETTLE_MS - Date.now()
			if (wait > 0 && list.current.length === 1) {
				await new Promise(done => setTimeout(done, wait))
				continue
			}
			const [move, ...rest] = list.current
			set([{ ...move, sent: true }, ...rest])
			// Without an answer it is told as failed too
			const result = await moveMixSong(playerId, move.from, { ...move.to, track: move.isNew ? NEW_LANE : move.to.track }, move.url).catch(
				() => ({ error: "failed" as const }),
			)
			const failed = "error" in result
			if (failed) notify.error(t("mix.error.failed"), { description: t(ERROR_TEXT[result.error]), cover: thumbnailFor(move.url) })
			await refresh().catch(() => {})
			// Those after it counted on it
			set(failed ? [] : list.current.slice(1))
		}
		working.current = null
	}

	return {
		moves,
		add: (move: Move) => {
			set(addMove(list.current, move))
			working.current ??= work()
		},
		/** Once the bot has them all */
		settled: async () => {
			await working.current
		},
	}
}

/** How far into its song a queue is */
function positionAt(lanes: readonly MixTrack[], id: string, receivedAt: number, now: number) {
	const lane = lanes.find(one => one.id === id)
	if (!lane?.playing) return 0
	const position = lane.playing.positionMs + (lane.paused || lane.stalled ? 0 : (now - receivedAt) * (lane.speed ?? 1))
	return Math.min(position, lane.playing.durationMs ?? Infinity)
}

/** The bot names songs it looked up; one queued by `/play` comes by URL alone, and its title and length are looked up here. */
function useNamedLanes(lanes: readonly MixTrack[]) {
	const songs = lanes.flatMap(lane => [lane.playing, lane.loading, ...lane.queue])
	const details = useVideosDetails([...new Set(songs.flatMap(song => (song && song.title === null ? [song.url] : [])))])
	const name = <T extends MixSong | null>(song: T): T => {
		const found = song && song.title === null ? details.get(song.url) : undefined
		return song && found ? { ...song, title: found.title, durationMs: found.durationInSec ? found.durationInSec * 1000 : null } : song
	}
	return lanes.map(lane => ({ ...lane, playing: name(lane.playing), loading: name(lane.loading), queue: lane.queue.map(name) }))
}

/** A queue's controls: its number, pause, loop, skip, remove, volume and gap. */
function LaneHeader({
	lane,
	busy,
	onSet,
	onDragVolume,
	onSkip,
	onRemove,
}: {
	lane: MixTrack
	busy: string | null
	onSet: (settings: TrackSettings) => Promise<void>
	/** While its volume is still held */
	onDragVolume: (volume: number) => Promise<boolean>
	onSkip: () => void
	/** Absent for queue 1, which cannot be removed */
	onRemove?: () => void
}) {
	const t = useT()
	const waiting = lane.queue.length
	const paused = lane.paused ?? false
	const setting = busy?.startsWith(`set:${lane.id}:`) ?? false
	return (
		<div className="flex min-w-0 flex-1 flex-col gap-1.5 text-zinc-100">
			<div className="flex items-center gap-1.5">
				<span className="truncate text-sm font-medium">
					{/* The lane header is narrow on a phone, and the buttons need the room */}
					<span className="hidden sm:inline">{t("tracks.queueN", { n: lane.id })}</span>
					<span className="sm:hidden">{t("tracks.queueShort", { n: lane.id })}</span>
				</span>
				<span className="ml-auto flex">
					<LaneButton
						label={paused ? t("tracks.resumeQueue") : t("tracks.pauseQueue")}
						active={paused}
						disabled={setting || (!paused && !lane.playing && lane.dueInMs === null)}
						busy={busy === `set:${lane.id}:paused`}
						onClick={() => onSet({ paused: !paused })}
					>
						<PlayPauseIcon paused={paused} />
					</LaneButton>
					<LaneButton
						label={lane.loop ? t("tracks.stopLoop") : t("tracks.loopQueue")}
						active={lane.loop}
						disabled={setting}
						busy={busy === `set:${lane.id}:loop`}
						onClick={() => onSet({ loop: !lane.loop })}
					>
						<LoopIcon />
					</LaneButton>
					<LaneButton
						label={t("tracks.skipQueue")}
						disabled={!lane.playing && !waiting}
						busy={busy === `skip:${lane.id}`}
						onClick={onSkip}
					>
						<TrackNextIcon />
					</LaneButton>
					{onRemove && (
						<LaneButton
							label={t("tracks.removeQueue")}
							danger
							busy={busy === `remove:${lane.id}`}
							onClick={onRemove}
						>
							<TrashIcon />
						</LaneButton>
					)}
				</span>
			</div>
			<Fader
				volume={lane.volume}
				label={t("tracks.volumeLabel", { n: lane.id })}
				onDrag={onDragVolume}
				onRelease={volume => onSet({ volume: Math.round(volume * 100) / 100 })}
			/>
			<div className="flex items-center gap-2">
				<GapInput gapMs={lane.gapMs} onCommit={gapMs => onSet({ gapMs })} />
				{lane.loop && (
					<span className="hidden items-center gap-1 text-[10px] tracking-wide text-zinc-500 uppercase sm:flex">
						<LoopIcon /> {t("tracks.repeats")}
					</span>
				)}
			</div>
		</div>
	)
}

/** Add a song to a queue, or to a new one. */
function Toolbar({
	playerId,
	lanes,
	full,
	maxQueues,
	onChanged,
}: {
	playerId: string
	lanes: MixTrack[]
	full: boolean
	maxQueues: number
	onChanged: () => void
}) {
	const t = useT()
	const [input, setInput] = useState("")
	const [chosen, setTarget] = useState<string>("1")
	const [adding, setAdding] = useState(false)
	const [done, added] = useAdded()
	const containerRef = useRef<HTMLDivElement>(null)
	// A queue that has gone falls back to queue 1
	const target = chosen === "new" || lanes.some(lane => lane.id === chosen) ? chosen : "1"
	const blocked = target === "new" && full
	const search = useYoutubeSearch(input, !isYoutubeVideoUrl(input))

	/** A picked match, a link, or else the best match for what was typed */
	async function add(hit?: SearchHit) {
		const query = input.trim()
		if (!query || adding || blocked) return
		setAdding(true)
		search.setOpen(false)
		try {
			let url = hit?.url ?? query
			if (!hit && !isYoutubeVideoUrl(query)) {
				const found = await searchYoutube(query).catch(() => null)
				if (!found?.url) {
					notify.error(t("schedule.error.notFound"), { description: t("player.searchFailedHint", { query }) })
					return
				}
				url = found.url
			}
			const result = await addMixSong(playerId, url, target === "new" ? undefined : target)
			if ("error" in result) {
				notify.error(t("player.addToQueueFailed"), { description: t(ERROR_TEXT[result.error]), cover: thumbnailFor(url) })
				return
			}
			added()
			setInput("")
			search.clear()
			onChanged()
		} finally {
			setAdding(false)
		}
	}

	function submit(event: React.FormEvent) {
		event.preventDefault()
		// A loaded dropdown already holds the answer, so do not search again
		add(search.chosen)
	}

	return (
		<div className="flex flex-wrap items-center gap-2">
			<form onSubmit={submit} className="flex min-w-0 flex-[1_1_24rem] flex-wrap items-center gap-2">
				<div ref={containerRef} className="relative min-w-48 flex-1">
					<Input
						type="search"
						placeholder={t("tracks.inputPlaceholder")}
						value={input}
						onChange={event => setInput(event.target.value)}
						onFocus={() => search.hits.length && search.setOpen(true)}
						onKeyDown={search.onKeyDown}
						disabled={adding}
						autoComplete="off"
						aria-expanded={search.open}
						aria-controls={search.listId}
						aria-activedescendant={search.activeId}
						aria-autocomplete="list"
						role="combobox"
					/>
					<SearchResults anchor={containerRef} search={search} disabled={adding || blocked} onPick={add} />
				</div>
				<Select value={target} onValueChange={setTarget}>
					<SelectTrigger className="w-36" aria-label={t("tracks.targetLabel")}>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{lanes.map(lane => (
							<SelectItem key={lane.id} value={lane.id}>
								{t("tracks.queueN", { n: lane.id })}
							</SelectItem>
						))}
						<SelectItem value="new" disabled={full}>
							{t("tracks.newQueue")}
						</SelectItem>
					</SelectContent>
				</Select>
				<Button type="submit" disabled={blocked || !input.trim()} loading={adding} icon={<PlusIcon done={done} />}>
					{adding ? t("common.adding") : t("common.add")}
				</Button>
			</form>
			<span className="text-xs tabular-nums text-zinc-500">
				{t("tracks.queueCount", { count: lanes.length, max: maxQueues })}
			</span>
		</div>
	)
}
