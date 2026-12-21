"use client"
import { Spinner } from "@/components/shared/spinner"
import { useVideoDetails } from "@/hooks/use-video-details"
import { useT } from "@/components/i18n/i18n-provider"
import { thumbnailFor, VideoThumb } from "./video-card"

/** Cover, title, channel and length for a YouTube URL, as a small card. */
export function VideoDetails({ url }: { url: string }) {
	const t = useT()
	const { data, isLoading, error } = useVideoDetails(url)

	if (error && !data) {
		return (
			<p role="alert" className="text-sm text-red-400">
				{t("player.videoDetailsFailed")}
			</p>
		)
	}

	if (isLoading || !data) {
		return (
			<div data-loading className="grid place-items-center py-6">
				<Spinner />
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-3">
			<VideoThumb
				src={thumbnailFor(url) ?? data.thumbnails?.at(-1)?.url ?? null}
				duration={data.durationInSec}
				className="w-full rounded-lg"
			/>
			<div className="min-w-0 space-y-1 px-0.5">
				<a
					href={url}
					rel="noreferrer"
					target="_blank"
					className="line-clamp-2 font-medium leading-snug hover:underline"
				>
					{data.title}
				</a>
				{data.channel?.name && (
					<a
						href={data.channel.url}
						rel="noreferrer"
						target="_blank"
						className="block truncate text-sm text-zinc-400 hover:text-zinc-200"
					>
						{data.channel.name}
					</a>
				)}
			</div>
		</div>
	)
}
