"use client"
import { useEffect, useRef } from "react"
import { FastForward } from "lucide-react"
import {
	ExitIcon,
	PauseIcon,
	PlayIcon,
	SpeakerLoudIcon,
	SpeakerOffIcon,
	StopIcon,
	TrackNextIcon,
} from "@radix-ui/react-icons"
import { notify, undo } from "@/components/ui/toast"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { usePlaybackTime, usePlayer } from "@/hooks/use-player"
import { editSong, isFetched, songKey } from "@/lib/api/songs"
import { SongEditType } from "@/lib/api/types"
import { formatClock } from "@/lib/format"
import { PlayerSettings } from "./player-settings"
import type { MessageKey } from "@/lib/i18n/translate"
import { songFailed } from "./song-toasts"
import { thumbnailFor } from "./video-card"
import { Waiting } from "./waiting"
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

function Frame({ children }: { children: React.ReactNode }) {
	const bar = useRef<HTMLDivElement>(null)
	// On a phone, toasts stay above it (app/amhra-ui.css)
	useEffect(() => {
		const root = document.documentElement
		const sizes = new ResizeObserver(() => root.style.setProperty("--playback-bar", `${bar.current?.offsetHeight ?? 0}px`))
		sizes.observe(bar.current!)
		return () => {
			sizes.disconnect()
			root.style.removeProperty("--playback-bar")
		}
	}, [])
	return (
		<div
			ref={bar}
			className="border-t border-ink/10 bg-zinc-950/80 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur sm:px-4 sm:pt-3"
		>
			{children}
		</div>
	)
}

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

	async function run(action: keyof typeof DONE) {
		const { button, text, icon, hint, back } = DONE[action]
		if (await editSong(playerId, action)) {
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
		if (!(await editSong(playerId, SongEditType.SetTime, { sec }))) {
			songFailed(t, "player.seekFailed", () => void seek(seconds))
		}
		await mutate(songKey(playerId))
	}
	async function setVolume(volume: number) {
		if (
			!(await editSong(playerId, SongEditType.SetVolume, {
				volume: Number.parseFloat(volume.toFixed(3)),
			}))
		) {
			songFailed(t, "player.volumeFailed", () => void setVolume(volume))
		}
		await mutate(songKey(playerId))
	}

	const duration = data.song?.duration ?? 0
	const markers: Marker[] = []
	if (data.song) {
		for (const [from, to] of data.nonMusic ?? []) markers.push({ from, to, label: t("player.nonMusic") })
		// The bot takes only what is below it, and a jump is rounded down to a whole second
		if (data.fetchedMs != null) markers.push({ from: Math.max(0, data.fetchedMs - 1) / 1000, closed: true, label: t("player.processing") })
	}
	// Skipping to the song's end only starts the next one
	const skipTo = data.skipToTimestamp
	const processing = !!skipTo && duration - skipTo > 1 && !isFetched(data, skipTo)
	// The bot allows up to 500%; show 0–200% unless the guild is already louder
	const volumeRange = Math.min(Math.max(2, data.volume), 5)

	return (
		<Frame>
			<div className="mx-auto max-w-5xl flex flex-col gap-1 sm:gap-2">
				{/* seek */}
				<div className="flex items-center gap-3 text-xs tabular-nums text-zinc-400">
					<span className="w-10 text-right">{formatClock(Math.max(time, 0))}</span>
					<div className="flex-1">
						<ScrubBar
							label={t("player.seek")}
							seeks
							now={Math.max(time, 0)}
							totalValue={duration || 1}
							enabled={data.canSeek && !!data.song}
							markers={markers}
							onRelease={seek}
							formatter={formatClock}
						/>
					</div>
					<span className="w-10">{formatClock(duration)}</span>
				</div>
				{/* On a phone: transport on one row, volume and disconnect on the next */}
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap">
					<div className="flex w-full min-w-0 items-center justify-between gap-1 sm:w-auto sm:flex-wrap sm:justify-start">
						{data.song &&
							(data.paused ? (
								<Button
									size="icon"
									className="h-11 w-11 rounded-full sm:h-10 sm:w-10 sm:rounded-md"
									onClick={() => run(SongEditType.Resume)}
									aria-label={t("player.resume")}
									title={t("player.resume")}
								>
									<PlayIcon />
								</Button>
							) : (
								<Button
									size="icon"
									className="h-11 w-11 rounded-full sm:h-10 sm:w-10 sm:rounded-md"
									onClick={() => run(SongEditType.Pause)}
									aria-label={t("player.pause")}
									title={t("player.pause")}
								>
									<PauseIcon />
								</Button>
							))}
						{(data.song || data.loading) && (
							<Button
								variant="ghost"
								size="icon"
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
							onClick={() => run(SongEditType.Stop)}
							aria-label={t("player.stop")}
							title={t("player.stop")}
						>
							<StopIcon />
						</Button>
						<PlayerSettings data={data} playerId={playerId} />
						<Waiting data={data} short className="sm:ml-2" />
					</div>
					{/* It comes and goes, so it sits where no other button moves: after the volume on a phone */}
					{!!skipTo && (
						<Button
							variant="secondary"
							size="sm"
							className="order-1 shrink-0 sm:order-none"
							onClick={() => run(SongEditType.SkipSegment)}
							disabled={processing}
							title={t(processing ? "player.processing" : "player.skipNonMusic")}
						>
							{/* On a phone only the icon, in the colour of the parts, or the volume would have no room */}
							<span className="max-sm:sr-only">{t("player.skipNonMusic")}</span>
							<FastForward className="size-4 text-[#ffc21a]" />
						</Button>
					)}
					<div className="flex min-w-0 flex-1 items-center gap-2 sm:ml-auto sm:w-40 sm:flex-none">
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
							{data.isMuting ? <SpeakerOffIcon /> : <SpeakerLoudIcon />}
						</Button>
						<div className="flex-1">
							<ScrubBar
								label={t("player.volume")}
								now={data.volume}
								totalValue={volumeRange}
								enabled
								sparks
								onRelease={setVolume}
								formatter={v => `${(v * 100).toFixed(0)}%`}
							/>
						</div>
					</div>
					<Button
						variant="ghost"
						size="icon"
						className="order-2 shrink-0 text-zinc-400 hover:text-red-400 sm:order-none"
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
