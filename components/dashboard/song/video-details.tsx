"use client"
import { VideoDetailsSkeleton } from "./skeletons"
import { useVideoDetails } from "@/hooks/use-video-details"
import { useT } from "@/components/i18n/i18n-provider"
import { thumbnailFor, VideoThumb } from "./video-card"
import { Marquee } from "@/components/shared/marquee"
import { Notice } from "@/components/ui/notice"

/** Cover, title, channel and length for a YouTube URL, as a small card. Nothing in it is cut off. `reason` says why it was picked */
export function VideoDetails({ url, reason }: { url: string; reason?: string | null }) {
	const t = useT()
	const { data, isLoading, error } = useVideoDetails(url)

	if (error && !data) {
		return (
			<Notice live tone="critical">{t("player.videoDetailsFailed")}</Notice>
		)
	}

	if (isLoading || !data) {
		return <VideoDetailsSkeleton />
	}

	return (
		<div className="flex flex-col gap-3">
			<VideoThumb
				src={thumbnailFor(url) ?? data.thumbnails?.at(-1)?.url ?? null}
				duration={data.durationInSec}
				className="w-full rounded-lg"
			/>
			<div className="min-w-0 space-y-1 px-0.5 pb-1">
				<a
					href={url}
					rel="noreferrer"
					target="_blank"
					className="block font-medium leading-snug [overflow-wrap:anywhere] hover:underline"
				>
					{data.title}
				</a>
				{data.channel?.name && (
					<a
						href={data.channel.url}
						rel="noreferrer"
						target="_blank"
						className="block text-sm text-zinc-400 hover:text-zinc-200"
					>
						<Marquee text={data.channel.name} className="truncate motion-reduce:whitespace-normal" />
					</a>
				)}
				{reason && <p className="text-sm text-sky-300/70 [overflow-wrap:anywhere]">{reason}</p>}
			</div>
		</div>
	)
}
