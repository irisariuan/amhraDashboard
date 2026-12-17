"use client"
import { usePlayer } from "@/hooks/use-player"
import { NowPlaying } from "./now-playing"
import { Panels } from "./panels"
import { PlayerPlaceholder } from "./placeholder"
import { ScheduleBanner } from "./schedule"
import { HelpersPlaying } from "./helpers-playing"

/**
 * The player view for one guild: now-playing hero on the left, queue/history/
 * suggestions panels on the right. The persistent playback bar is rendered by
 * the shell so it stays fixed to the bottom.
 */
export function SongDashboard({ guildId }: { guildId: string }) {
	const { data, isLoading } = usePlayer(guildId)

	if (!data || isLoading) {
		return <PlayerPlaceholder showWaitedMessage={false} />
	}

	return (
		// On a phone the page scrolls as one; side by side, each column fits the screen
		<div className="flex flex-col lg:h-full">
			<ScheduleBanner
				guildId={guildId}
				schedules={data.schedules ?? []}
				isPlaying={data.isPlaying}
			/>
			<HelpersPlaying helpers={data.helpers ?? []} />
			<div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-2 lg:gap-8">
				<div className="flex min-w-0 items-center justify-center">
					<NowPlaying data={data} guildId={guildId} />
				</div>
				<div className="min-w-0 lg:min-h-0">
					<Panels data={data} guildId={guildId} />
				</div>
			</div>
		</div>
	)
}
