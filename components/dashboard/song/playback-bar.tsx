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
import { toast } from "sonner"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { usePlaybackTime, usePlayer } from "@/hooks/use-player"
import { editSong, songKey, type PlainSongAction } from "@/lib/api/songs"
import { FormatSongEditType, SongEditType } from "@/lib/api/types"
import { formatClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import { FadeControls } from "./fade-controls"
import { SpeedControls } from "./speed-controls"
import { ScrubBar } from "./scrub-bar"

/**
 * Persistent bottom playback bar: mini track info, transport controls, seek and
 * volume — the always-visible control surface of the player.
 */
export function PlaybackBar({ guildId }: { guildId: string }) {
	const { data } = usePlayer(guildId)
	const time = usePlaybackTime(data)
	if (!data) return null

	async function run(action: PlainSongAction) {
		if (await editSong(guildId, action)) toast(FormatSongEditType[action])
		else toast("Failed to run")
		await mutate(songKey(guildId))
	}
	async function toggle<T extends Record<string, boolean>>(
		action: SongEditType,
		detail: T,
	) {
		if (await editSong(guildId, action as never, detail as never)) {
			toast(FormatSongEditType[action])
		} else toast("Failed to run")
		await mutate(songKey(guildId))
	}
	async function seek(seconds: number) {
		if (!(await editSong(guildId, SongEditType.SetTime, { sec: Math.round(seconds) }))) {
			toast("Failed to seek")
		}
		mutate(songKey(guildId))
	}
	async function setVolume(volume: number) {
		if (
			!(await editSong(guildId, SongEditType.SetVolume, {
				volume: Number.parseFloat(volume.toFixed(3)),
			}))
		) {
			toast("Failed to set volume")
		}
		mutate(songKey(guildId))
	}

	const duration = data.song?.duration ?? 0
	// The bot allows up to 500%; show 0–200% unless the guild is already louder
	const volumeRange = Math.min(Math.max(2, data.volume), 5)

	return (
		<div className="border-t border-white/10 bg-zinc-950/80 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur sm:px-4 sm:pt-3">
			<div className="mx-auto max-w-5xl flex flex-col gap-1 sm:gap-2">
				{/* seek */}
				<div className="flex items-center gap-3 text-xs tabular-nums text-zinc-400">
					<span className="w-10 text-right">{formatClock(Math.max(time, 0))}</span>
					<div className="flex-1">
						<ScrubBar
							label="Seek"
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
									aria-label="Resume"
									title="Resume"
								>
									<PlayIcon />
								</Button>
							) : (
								<Button
									size="icon"
									className="h-11 w-11 rounded-full sm:h-10 sm:w-10 sm:rounded-md"
									onClick={() => run(SongEditType.Pause)}
									aria-label="Pause"
									title="Pause"
								>
									<PauseIcon />
								</Button>
							))}
						{data.song && (
							<Button
								variant="ghost"
								size="icon"
								onClick={() => run(SongEditType.Skip)}
								aria-label="Skip"
								title="Skip"
							>
								<TrackNextIcon />
							</Button>
						)}
						<Button
							variant="ghost"
							size="icon"
							onClick={() => run(SongEditType.Stop)}
							aria-label="Stop"
							title="Stop"
						>
							<StopIcon />
						</Button>
						<Button
							variant="ghost"
							size="icon"
							className={cn(data.loop && "text-indigo-400")}
							onClick={() => toggle(SongEditType.Loop, { loop: !data.loop })}
							aria-label="Loop"
							aria-pressed={data.loop}
							title="Loop"
						>
							<LoopIcon />
						</Button>
						<Button
							variant="ghost"
							size="icon"
							className={cn(data.autoSuggest && "text-indigo-400")}
							onClick={() =>
								toggle(SongEditType.AutoSuggest, { autoSuggest: !data.autoSuggest })
							}
							aria-label="Radio"
							aria-pressed={data.autoSuggest}
							title="Radio: keep playing songs picked from your listening"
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
							aria-label={data.isMuting ? "Unmute" : "Mute"}
							title={data.isMuting ? "Unmute" : "Mute"}
						>
							{data.isMuting ? <SpeakerOffIcon /> : <SpeakerLoudIcon />}
						</Button>
						<div className="flex-1">
							<ScrubBar
								label="Volume"
								now={data.volume}
								totalValue={volumeRange}
								enabled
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
						aria-label="Disconnect bot"
						title="Disconnect bot"
					>
						<ExitIcon />
					</Button>
				</div>
			</div>
		</div>
	)
}
