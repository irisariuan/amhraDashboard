"use client"
import { useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { formatClock } from "@/lib/format"
import { useVideoDetails } from "@/hooks/use-video-details"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import type { Action } from "@/components/ui/action-menu"
import { useContextActions } from "@/hooks/use-context-actions"
import { VideoDetails } from "./video-details"
import { MeshCanvas } from "@/components/shared/mesh-canvas"

/** The video id in any YouTube link form, for its thumbnail */
export function youtubeId(link: string): string | null {
	try {
		const url = new URL(link)
		if (url.hostname === "youtu.be") return url.pathname.slice(1).split("/")[0] || null
		const v = url.searchParams.get("v")
		if (v) return v
		return url.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1] ?? null
	} catch {
		return null
	}
}

export function thumbnailFor(link: string): string | null {
	const id = youtubeId(link)
	return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null
}

/** A small 16:9 cover with the length in its corner */
export function VideoThumb({
	src,
	duration,
	className,
}: {
	src: string | null
	duration?: number
	className?: string
}) {
	const [broken, setBroken] = useState(false)
	return (
		<span
			className={cn(
				"relative block aspect-video w-[4.5rem] shrink-0 overflow-hidden rounded-md bg-ink/5 ring-1 ring-ink/10",
				className,
			)}
		>
			{src && !broken ? (
				// Remote YouTube thumbnails, so not next/image
				// eslint-disable-next-line @next/next/no-img-element
				<img
					src={src}
					alt=""
					loading="lazy"
					onError={() => setBroken(true)}
					className="h-full w-full object-cover"
				/>
			) : (
				<MeshCanvas />
			)}
			{duration !== undefined && duration > 0 && (
				<span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 text-[10px] font-medium leading-4 tabular-nums text-white">
					{formatClock(duration)}
				</span>
			)}
		</span>
	)
}

/**
 * A song as a card: cover, title and channel, with room for a handle or
 * number in front (`leading`), tags under the title and buttons behind.
 */
export function VideoCard({
	href,
	title,
	subtitle,
	thumbnail,
	duration,
	leading,
	tags,
	trailing,
	details,
	loading,
	actions,
	className,
}: {
	href: string
	title: string
	subtitle?: React.ReactNode
	thumbnail: string | null
	duration?: number
	leading?: React.ReactNode
	tags?: React.ReactNode
	trailing?: React.ReactNode
	/** Full details on hover over the title */
	details?: boolean
	loading?: boolean
	/** On a right-click, before those for its link */
	actions?: Action[]
	className?: string
}) {
	const card = useRef<HTMLDivElement>(null)
	useContextActions(card, () => actions ?? [])
	const titleLink = (
		<a
			href={href}
			rel="noreferrer"
			target="_blank"
			className="block truncate text-sm font-medium text-zinc-100 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60 rounded-sm"
		>
			{title}
		</a>
	)
	return (
		<div
			ref={card}
			data-link={/^https?:/.test(href) ? href : undefined}
			data-loading={loading || undefined}
			className={cn(
				"group relative flex w-full min-w-0 items-center gap-3 rounded-xl border border-ink/5 bg-panel p-1.5 pr-2 transition-colors hover:border-ink/10 hover:bg-ink/[0.05]",
				className,
			)}
		>
			{leading}
			<VideoThumb src={thumbnail} duration={duration} />
			<div className="min-w-0 flex-1">
				{loading ? (
					<span className="block space-y-1.5" aria-hidden>
						<span className="amhra-shimmer block h-3 w-3/4 rounded" />
						<span className="amhra-shimmer block h-2.5 w-1/3 rounded" />
					</span>
				) : (
					<>
						{details ? (
							<HoverCard openDelay={350}>
								<HoverCardTrigger asChild>{titleLink}</HoverCardTrigger>
								<HoverCardContent className="w-80 p-3">
									<VideoDetails url={href} />
								</HoverCardContent>
							</HoverCard>
						) : (
							titleLink
						)}
						{(subtitle || tags) && (
							<span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
								{subtitle && <span className="truncate">{subtitle}</span>}
								{tags}
							</span>
						)}
					</>
				)}
			</div>
			{trailing}
		</div>
	)
}

/** A card for a bare YouTube link: looks the video up for its title */
export function VideoCardFromUrl({
	url,
	...rest
}: { url: string } & Omit<
	React.ComponentProps<typeof VideoCard>,
	"href" | "title" | "subtitle" | "thumbnail" | "duration" | "loading" | "details"
>) {
	const { data, isLoading } = useVideoDetails(url)
	return (
		<VideoCard
			href={url}
			title={data?.title ?? url}
			subtitle={data?.channel?.name}
			thumbnail={thumbnailFor(url) ?? data?.thumbnails?.at(-1)?.url ?? null}
			duration={data?.durationInSec}
			loading={isLoading && !data}
			details
			{...rest}
		/>
	)
}

/** A small tag under a song's title */
export function CardTag({ tone, children }: { tone: "amber" | "sky" | "violet"; children: React.ReactNode }) {
	return (
		<span
			className={cn(
				"rounded-full px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide",
				tone === "amber" && "bg-amber-400/10 text-amber-300",
				tone === "sky" && "bg-sky-400/10 text-sky-300",
				tone === "violet" && "bg-violet-400/10 text-violet-300",
			)}
		>
			{children}
		</span>
	)
}
