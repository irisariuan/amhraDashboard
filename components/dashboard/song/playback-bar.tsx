"use client"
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
import { notify } from "@/components/ui/toast"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { usePlaybackTime, usePlayer } from "@/hooks/use-player"
import { editSong, failureText, songKey, type PlainSongAction } from "@/lib/api/songs"
import { FormatSongEditType, SongEditType } from "@/lib/api/types"
import { formatClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import { FadeControls } from "./fade-controls"
import { SpeedControls } from "./speed-controls"
import { ScrubBar } from "./scrub-bar"
import { PlaybackBarSkeleton } from "./skeletons"
import { useT } from "@/components/i18n/i18n-provider"

const FRAME =
	"border-t border-ink/10 bg-zinc-950/80 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur sm:px-4 sm:pt-3"

/** The bar before it is known what plays, or on which server */
export function LoadingBar() {
	return (
		<div className={FRAME}>
			<PlaybackBarSkeleton />
		</div>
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

	async function run(action: PlainSongAction) {
		if (await editSong(guildId, action)) notify.message(t(FormatSongEditType[action]))
		else notify.error(failureText(t, "player.actionFailed"))
		await mutate(songKey(guildId))
	}
	async function toggle<T extends Record<string, boolean>>(
		action: SongEditType,
		detail: T,
	) {
		if (await editSong(guildId, action as never, detail as never)) {
			notify.message(t(FormatSongEditType[action]))
		} else notify.error(failureText(t, "player.actionFailed"))
		await mutate(songKey(guildId))
	}
	async function seek(seconds: number) {
		if (!(await editSong(guildId, SongEditType.SetTime, { sec: Math.round(seconds) }))) {
			notify.error(failureText(t, "player.seekFailed"))
		}
		await mutate(songKey(guildId))
	}
	async function setVolume(volume: number) {
		if (
			!(await editSong(guildId, SongEditType.SetVolume, {
				volume: Number.parseFloat(volume.toFixed(3)),
			}))
		) {
			notify.error(failureText(t, "player.volumeFailed"))
		}
		await mutate(songKey(guildId))
	}

	const duration = data.song?.duration ?? 0
	// The bot allows up to 500%; show 0–200% unless the guild is already louder
	const volumeRange = Math.min(Math.max(2, data.volume), 5)

	return (
		<div className={FRAME}>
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
							onClick={() => toggle(SongEditType.Loop, { loop: !data.loop })}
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
							onClick={() =>
								toggle(SongEditType.AutoSuggest, { autoSuggest: !data.autoSuggest })
							}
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
		</div>
	)
}
