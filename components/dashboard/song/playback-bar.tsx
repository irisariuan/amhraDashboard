"use client"
import { useRef } from "react"
import { FastForward } from "lucide-react"
import {
	PauseIcon,
	PlayIcon,
	SpeakerLoudIcon,
	SpeakerOffIcon,
} from "@radix-ui/react-icons"
import { ExitIcon, PlayPauseIcon, SpeakerIcon, StopIcon, TrackNextIcon } from "@/components/shared/icons"
import { notify, undo } from "@/components/ui/toast"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { usePlaybackTime, usePlayer } from "@/hooks/use-player"
import { editSong, isFetched, songKey } from "@/lib/api/songs"
import { SongEditType } from "@/lib/api/types"
import { formatClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useBarHeight } from "@/lib/page-bars"
import { PlayerSettings } from "./player-settings"
import type { MessageKey } from "@/lib/i18n/translate"
import { songFailed } from "./song-toasts"
import { thumbnailFor } from "./video-card"
import { Waiting, waitingFor } from "./waiting"
import { type Marker, ScrubBar } from "./scrub-bar"
import { PlaybackBarSkeleton } from "./skeletons"
import { useT } from "@/components/i18n/i18n-provider"

type Undoable = SongEditType.Pause | SongEditType.Resume | SongEditType.Mute | SongEditType.Unmute
interface Done {
	/** The button's own name */
	button: MessageKey
	text: MessageKey
	icon: React.ReactNode
	/** Said under it instead of the song's name */
	hint?: MessageKey
	back?: Undoable
}

/** What each button's toast says, and what takes it back */
const DONE: Record<Undoable | SongEditType.Skip | SongEditType.SkipSegment | SongEditType.Stop | SongEditType.Quit, Done> = {
	[SongEditType.Pause]: { button: "player.pause", text: "songEdit.pause", icon: <PauseIcon />, back: SongEditType.Resume },
	[SongEditType.Resume]: { button: "player.resume", text: "songEdit.resume", icon: <PlayIcon />, back: SongEditType.Pause },
	[SongEditType.Skip]: { button: "player.skip", text: "songEdit.skip", icon: <TrackNextIcon /> },
	[SongEditType.SkipSegment]: { button: "player.skipNonMusic", text: "songEdit.skipSegment", icon: <FastForward /> },
	[SongEditType.Stop]: { button: "player.stop", text: "songEdit.stop", icon: <StopIcon /> },
	[SongEditType.Mute]: { button: "player.mute", text: "songEdit.mute", icon: <SpeakerOffIcon />, hint: "player.muteHint", back: SongEditType.Unmute },
	[SongEditType.Unmute]: { button: "player.unmute", text: "songEdit.unmute", icon: <SpeakerLoudIcon />, back: SongEditType.Mute },
	[SongEditType.Quit]: { button: "player.disconnect", text: "songEdit.quit", icon: <ExitIcon />, hint: "player.quitHint" },
}

/** Of five columns, by how many things stand after it */
const VOLUME_ENDS = ["max-sm:col-end-6", "max-sm:col-end-5", "max-sm:col-end-4"]

function Frame({ children }: { children: React.ReactNode }) {
	const bar = useRef<HTMLDivElement>(null)
	// On a phone, toasts stay above it (app/amhra-ui.css)
	useBarHeight(bar, "--playback-bar")
	return (
		<div
			ref={bar}
			data-page-bar="bottom"
			className="border-t border-ink/10 bg-bar/80 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur max-sm:sticky max-sm:bottom-0 max-sm:z-20 sm:-mr-[env(safe-area-inset-right)] sm:pl-4 sm:pr-[calc(1rem+env(safe-area-inset-right))] sm:pt-3 low:pb-[max(0.25rem,env(safe-area-inset-bottom))] low:pl-3 low:pr-[calc(0.75rem+env(safe-area-inset-right))] low:pt-1"
		>
			{children}
		</div>
	)
}

/** How far (s) the clock here can be past what the bot last said is fetched, while the song plays on */
const CLOCK_AHEAD = 2

/** The bar before it is known what plays, or on which server */
export function LoadingBar() {
	return (
		<Frame>
			<PlaybackBarSkeleton />
		</Frame>
	)
}

/**
 * Persistent bottom playback bar: mini track info, transport controls, seek and
 * volume — the always-visible control surface of the player.
 */
export function PlaybackBar({ playerId }: { playerId: string }) {
	const t = useT()
	const { data, isLoading } = usePlayer(playerId)
	const time = usePlaybackTime(data)
	if (isLoading) return <LoadingBar />
	if (!data) return null

	// The song it is about, as it was when the button was pressed
	const title = data.song?.title ?? data.loading?.title ?? undefined
	const cover = data.song ? (data.song.thumbnails?.at(-1) ?? thumbnailFor(data.song.link)) : data.loading && thumbnailFor(data.loading.url)

	const url = data.song?.link ?? data.loading?.url

	async function run(action: keyof typeof DONE) {
		const { button, text, icon, hint, back } = DONE[action]
		// Only this song, if someone else skips it first or it ends meanwhile
		const ok = action === SongEditType.Skip || action === SongEditType.SkipSegment ? editSong(playerId, action, { url }) : editSong(playerId, action)
		if (await ok) {
			notify.success(t(text), {
				description: hint ? t(hint) : title,
				icon,
				cover: hint ? undefined : cover,
				action: back && undo(t, () => void run(back)),
			})
		} else songFailed(t, "player.actionFailed", () => void run(action), { what: t(button) }, action === SongEditType.Skip)
		await mutate(songKey(playerId))
	}
	async function seek(seconds: number) {
		// Rounded up, it could be just past what is fetched
		const sec = data && isFetched(data, Math.round(seconds)) ? Math.round(seconds) : Math.floor(seconds)
		if (!(await editSong(playerId, SongEditType.SetTime, { sec, url }))) {
			songFailed(t, "player.seekFailed", () => void seek(seconds))
		}
		await mutate(songKey(playerId))
	}
	const sendVolume = (volume: number, dragging?: boolean) =>
		editSong(playerId, SongEditType.SetVolume, { volume: Number.parseFloat(volume.toFixed(3)), dragging })
	async function setVolume(volume: number) {
		if (!(await sendVolume(volume))) {
			songFailed(t, "player.volumeFailed", () => void setVolume(volume))
		}
		await mutate(songKey(playerId))
	}

	const duration = data.song?.duration ?? 0
	const markers: Marker[] = []
	if (data.song) {
		for (const [from, to] of data.nonMusic ?? []) markers.push({ from, to, label: t("player.nonMusic") })
		// The bot takes only what is below it, and a jump is rounded down to a whole second
		if (data.fetchedMs != null) {
			const edge = Math.max(0, data.fetchedMs - 1) / 1000
			// The clock here runs on between two answers of the bot, so it may be a little past what was
			// fetched then. Further past it, the song waits there for its audio
			const ahead = time > edge && time - edge < CLOCK_AHEAD * Math.max(1, data.speed ?? 1)
			markers.push({ from: ahead ? time : edge, closed: true, label: t("player.processing") })
		}
	}
	// Skipping to the song's end only starts the next one
	const skipTo = data.skipToTimestamp
	const processing = !!skipTo && duration - skipTo > 1 && !isFetched(data, skipTo)
	// The bot allows up to 500%; show 0–200% unless the guild is already louder
	const volumeRange = Math.min(Math.max(2, data.volume), 5)

	// On a phone, how many things stand after the volume
	const beside = Number(!!skipTo) + Number(!!data.song && !!waitingFor(data))

	return (
		<Frame>
			{/* Held sideways, all in one row, with the seek bar between the buttons and the volume */}
			<div className="mx-auto flex max-w-5xl flex-col gap-1 sm:gap-2 low:flex-row low:items-center">
				{/* seek */}
				<div className="flex items-center gap-3 low:order-2 low:min-w-0 low:flex-1 low:gap-2 text-xs tabular-nums text-zinc-400">
					<span className="w-10 text-right">{formatClock(Math.max(time, 0))}</span>
					<div className="flex-1">
						<ScrubBar
							label={t("player.seek")}
							seeks
							now={Math.max(time, 0)}
							totalValue={duration || 1}
							enabled={!!data.song}
							markers={markers}
							onRelease={seek}
							formatter={formatClock}
						/>
					</div>
					<span className="w-10">{formatClock(duration)}</span>
				</div>
				{/* On a phone: play in the middle of five, and the volume on the next row with what comes and goes */}
				<div className="grid grid-cols-5 items-center gap-y-1 max-sm:justify-items-center sm:flex sm:gap-x-2 low:contents">
					<div className="contents min-w-0 items-center gap-1 sm:flex sm:flex-wrap low:order-1 low:shrink-0 low:flex-nowrap low:gap-0">
						{data.song && (
							<Button
								size="icon"
								className="h-11 w-11 rounded-full max-sm:col-start-3 max-sm:row-start-1 sm:h-10 sm:w-10 sm:rounded-md"
								onClick={() => run(data.paused ? SongEditType.Resume : SongEditType.Pause)}
								aria-label={t(data.paused ? "player.resume" : "player.pause")}
								title={t(data.paused ? "player.resume" : "player.pause")}
							>
								<PlayPauseIcon paused={data.paused} />
							</Button>
						)}
						{(data.song || data.loading) && (
							<Button
								variant="ghost"
								size="icon"
								className="max-sm:col-start-4 max-sm:row-start-1"
								onClick={() => run(SongEditType.Skip)}
								aria-label={t("player.skip")}
								title={t("player.skip")}
							>
								<TrackNextIcon />
							</Button>
						)}
						<Button
							variant="ghost"
							size="icon"
							className="max-sm:col-start-2 max-sm:row-start-1"
							onClick={() => run(SongEditType.Stop)}
							aria-label={t("player.stop")}
							title={t("player.stop")}
						>
							<StopIcon />
						</Button>
						<PlayerSettings data={data} playerId={playerId} className="max-sm:col-start-5 max-sm:row-start-1" />
						{/* With nothing to pause yet, it is in that place */}
						<Waiting data={data} short className={cn("sm:ml-2", data.song ? "max-sm:row-start-2" : "max-sm:col-start-3 max-sm:row-start-1")} />
					</div>
					{/* It comes and goes, so it sits where no other button moves */}
					{!!skipTo && (
						<Button
							variant="secondary"
							size="sm"
							className="shrink-0 max-sm:row-start-2 low:order-3"
							onClick={() => run(SongEditType.SkipSegment)}
							disabled={processing}
							title={t(processing ? "player.processing" : "player.skipNonMusic")}
						>
							{/* On a phone only the icon, in the colour of the parts, or the volume would have no room */}
							<span className="max-sm:sr-only low:sr-only">{t("player.skipNonMusic")}</span>
							<FastForward className="size-4 text-[#ffc21a]" />
						</Button>
					)}
					<div className={cn("flex min-w-0 items-center gap-2 max-sm:col-start-1 max-sm:row-start-2 max-sm:w-full sm:ml-auto sm:w-40 low:order-3 low:ml-0 low:w-28 low:gap-1", VOLUME_ENDS[beside])}>
						<Button
							variant="ghost"
							size="icon"
							className="shrink-0"
							onClick={() =>
								run(data.isMuting ? SongEditType.Unmute : SongEditType.Mute)
							}
							aria-label={data.isMuting ? t("player.unmute") : t("player.mute")}
							title={data.isMuting ? t("player.unmute") : t("player.mute")}
						>
							<SpeakerIcon muted={data.isMuting} />
						</Button>
						<div className="flex-1">
							<ScrubBar
								label={t("player.volume")}
								now={data.volume}
								totalValue={volumeRange}
								enabled
								sparks
								onRelease={setVolume}
								onDrag={volume => sendVolume(volume, true)}
								formatter={v => `${(v * 100).toFixed(0)}%`}
							/>
						</div>
					</div>
					<Button
						variant="ghost"
						size="icon"
						className="shrink-0 text-zinc-400 hover:text-red-400 low:order-4 max-sm:col-start-1 max-sm:row-start-1"
						onClick={() => run(SongEditType.Quit)}
						aria-label={t("player.disconnect")}
						title={t("player.disconnect")}
					>
						<ExitIcon />
					</Button>
				</div>
			</div>
		</Frame>
	)
}
