"use client"
import { useEffect, useRef } from "react"
import {
	ExitIcon,
	LoopIcon,
	PauseIcon,
	PlayIcon,
	ShuffleIcon,
	SpeakerLoudIcon,
	SpeakerOffIcon,
	StopIcon,
	TrackNextIcon,
} from "@radix-ui/react-icons"
import { notify, undo } from "@/components/ui/toast"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { usePlaybackTime, usePlayer } from "@/hooks/use-player"
import { editSong, songKey } from "@/lib/api/songs"
import { SongEditType } from "@/lib/api/types"
import { formatClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import { FadeControls } from "./fade-controls"
import { SpeedControls } from "./speed-controls"
import type { MessageKey } from "@/lib/i18n/translate"
import { Radio } from "lucide-react"
import { songFailed } from "./song-toasts"
import { thumbnailFor } from "./video-card"
import { ScrubBar } from "./scrub-bar"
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
const DONE: Record<Undoable | SongEditType.Skip | SongEditType.Stop | SongEditType.Quit, Done> = {
	[SongEditType.Pause]: { button: "player.pause", text: "songEdit.pause", icon: <PauseIcon />, back: SongEditType.Resume },
	[SongEditType.Resume]: { button: "player.resume", text: "songEdit.resume", icon: <PlayIcon />, back: SongEditType.Pause },
	[SongEditType.Skip]: { button: "player.skip", text: "songEdit.skip", icon: <TrackNextIcon /> },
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
export function PlaybackBar({ guildId }: { guildId: string }) {
	const t = useT()
	const { data, isLoading } = usePlayer(guildId)
	const time = usePlaybackTime(data)
	if (isLoading) return <LoadingBar />
	if (!data) return null

	// The song it is about, as it was when the button was pressed
	const title = data.song?.title
	const cover = data.song && (data.song.thumbnails?.at(-1) ?? thumbnailFor(data.song.link))

	async function run(action: keyof typeof DONE) {
		const { button, text, icon, hint, back } = DONE[action]
		if (await editSong(guildId, action)) {
			notify.success(t(text), {
				description: hint ? t(hint) : title,
				icon,
				cover: hint ? undefined : cover,
				action: back && undo(t, () => void run(back)),
			})
		} else songFailed(t, "player.actionFailed", () => void run(action), { what: t(button) }, action === SongEditType.Skip)
		await mutate(songKey(guildId))
	}
	async function setLoop(loop: boolean) {
		if (await editSong(guildId, SongEditType.Loop, { loop })) {
			notify.success(t(loop ? "player.loopOn" : "player.loopOff"), {
				description: title,
				icon: <LoopIcon />,
				cover,
				action: undo(t, () => void setLoop(!loop)),
			})
		} else songFailed(t, "player.actionFailed", () => void setLoop(loop), { what: t("player.loop") })
		await mutate(songKey(guildId))
	}
	async function setRadio(autoSuggest: boolean) {
		if (await editSong(guildId, SongEditType.AutoSuggest, { autoSuggest })) {
			notify.success(t(autoSuggest ? "player.radioOn" : "player.radioOff"), {
				description: t(autoSuggest ? "player.radioOnHint" : "player.radioOffHint"),
				icon: <Radio />,
				action: undo(t, () => void setRadio(!autoSuggest)),
			})
		} else songFailed(t, "player.actionFailed", () => void setRadio(autoSuggest), { what: t("player.radio") })
		await mutate(songKey(guildId))
	}
	async function seek(seconds: number) {
		if (!(await editSong(guildId, SongEditType.SetTime, { sec: Math.round(seconds) }))) {
			songFailed(t, "player.seekFailed", () => void seek(seconds))
		}
		await mutate(songKey(guildId))
	}
	async function setVolume(volume: number) {
		if (
			!(await editSong(guildId, SongEditType.SetVolume, {
				volume: Number.parseFloat(volume.toFixed(3)),
			}))
		) {
			songFailed(t, "player.volumeFailed", () => void setVolume(volume))
		}
		await mutate(songKey(guildId))
	}

	const duration = data.song?.duration ?? 0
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
							onRelease={seek}
							formatter={formatClock}
						/>
					</div>
					<span className="w-10">{formatClock(duration)}</span>
				</div>
				{/* On a phone: transport on one row, volume and disconnect on the next */}
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap">
					<div className="flex w-full min-w-0 items-center justify-between gap-1 sm:w-auto sm:flex-1 sm:flex-wrap sm:justify-start">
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
						{data.song && (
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
						<Button
							variant="ghost"
							size="icon"
							className={cn(data.loop && "text-sky-300")}
							onClick={() => setLoop(!data.loop)}
							aria-label={t("player.loop")}
							aria-pressed={data.loop}
							title={t("player.loop")}
						>
							<LoopIcon />
						</Button>
						<Button
							variant="ghost"
							size="icon"
							className={cn(data.autoSuggest && "text-sky-300")}
							onClick={() => setRadio(!data.autoSuggest)}
							aria-label={t("player.radio")}
							aria-pressed={data.autoSuggest}
							title={t("player.radioHint")}
						>
							<ShuffleIcon />
						</Button>
						<FadeControls data={data} guildId={guildId} />
						<SpeedControls data={data} guildId={guildId} />
					</div>
					<div className="flex min-w-0 flex-1 items-center gap-2 sm:w-40 sm:flex-none">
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
						className="shrink-0 text-zinc-400 hover:text-red-400"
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
