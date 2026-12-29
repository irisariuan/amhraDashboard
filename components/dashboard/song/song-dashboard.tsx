"use client"
import { Music } from "lucide-react"
import type { RefObject } from "react"
import { Empty } from "@/components/ui/empty"
import { useT } from "@/components/i18n/i18n-provider"
import { cn } from "@/lib/utils"
import { usePlayer } from "@/hooks/use-player"
import { NowPlaying } from "./now-playing"
import { Panels } from "./panels"
import { PlayerSkeleton } from "./skeletons"
import { ScheduleBanner } from "./schedule"
import { HelpersPlaying } from "./helpers-playing"

/**
 * The view of one player: now-playing hero on the left, queue/history/
 * suggestions panels on the right. The persistent playback bar is rendered by
 * the shell so it stays fixed to the bottom.
 */
export function SongDashboard({
	playerId,
	moving,
	coverRef,
	openable,
	onOpen,
}: {
	playerId: string
	/** The song's moving cover fills the page behind this */
	moving: boolean
	/** The small cover, for the moving one to grow out of */
	coverRef: RefObject<HTMLDivElement | null>
	/** The ids of the players they may open */
	openable: ReadonlySet<string>
	onOpen: (playerId: string) => void
}) {
	const t = useT()
	const { data, isLoading } = usePlayer(playerId)

	if (isLoading) return <PlayerSkeleton />
	if (!data) {
		return <Empty icon={<Music />} title={t("player.notInitialized")} className="h-full justify-center" />
	}

	return (
		// On a phone the page scrolls as one; side by side, each column fits the screen
		<div className="isolate flex flex-col lg:h-full">
			<ScheduleBanner
				playerId={playerId}
				schedules={data.schedules ?? []}
				isPlaying={data.isPlaying}
			/>
			<HelpersPlaying helpers={data.helpers ?? []} openable={openable} onOpen={onOpen} />
			<div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-2 lg:gap-8">
				<div className={cn("flex min-w-0 justify-center", moving ? "items-end" : "items-center")}>
					<NowPlaying data={data} playerId={playerId} moving={moving} coverRef={coverRef} />
				</div>
				<div className="min-w-0 lg:min-h-0">
					<Panels data={data} playerId={playerId} />
				</div>
			</div>
		</div>
	)
}
