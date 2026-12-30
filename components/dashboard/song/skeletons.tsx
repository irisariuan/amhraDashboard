"use client"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Spinner } from "@/components/shared/spinner"
import { Bone, BoneText, SkeletonView } from "@/components/ui/skeleton"
import { useT } from "@/components/i18n/i18n-provider"
import { cn } from "@/lib/utils"

/*
  What the player and its lists look like while they load, each with the
  frames and spacing of what it stands for: change the two together.
*/

/** Songs in a list: VideoCard before its video is known. A suggested one has its reason and a button too */
function SongRows({ count, suggested }: { count: number; suggested?: boolean }) {
	return (
		<div className="flex flex-col gap-1.5">
			{Array.from({ length: count }, (_, i) => (
				<div key={i} className="flex items-center gap-3 rounded-xl border border-ink/5 bg-panel p-1.5 pr-2">
					<Bone className="aspect-video w-[4.5rem] rounded-md" />
					<div className="min-w-0 flex-1">
						<BoneText className={cn("text-sm", i % 2 ? "w-1/2" : "w-3/4")} />
						<BoneText className="mt-0.5 w-1/3 text-xs" />
						{suggested && <BoneText className="mt-0.5 w-2/5 text-xs" />}
					</div>
					{suggested && <Bone className="h-9 w-9" />}
				</div>
			))}
		</div>
	)
}

const TABS = ["player.tabQueue", "player.tabScheduled", "player.tabLyrics", "player.tabSuggestions", "player.tabHistory"] as const

/** The player: its cover in Amhra's colours, the search field, the tabs and the queue */
export function PlayerSkeleton() {
	const t = useT()
	return (
		<SkeletonView fill icon={false} className="flex flex-col beside:h-full">
			<div className="grid gap-4 beside:min-h-0 beside:flex-1 beside:grid-cols-2 beside:gap-8 low:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] low:gap-5">
				<div className="flex min-w-0 items-center justify-center">
					<div className="flex w-full items-center gap-4 low:gap-3 lg:w-auto lg:flex-col lg:gap-5">
						<div className="relative grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl shadow-2xl shadow-shade ring-1 ring-ink/10 sm:h-32 sm:w-32 low:size-28 lg:h-64 lg:w-64 lg:rounded-2xl">
							<MeshCanvas />
							<span data-loading-icon className="relative grid">
								<Spinner decorative white />
							</span>
						</div>
						<div className="flex min-w-0 flex-1 flex-col lg:w-72 lg:flex-none lg:items-center">
							<BoneText className="w-4/5 text-lg leading-tight sm:text-2xl low:text-xl" />
							<BoneText className="w-2/5 text-sm" />
						</div>
					</div>
				</div>
				<div className="flex min-w-0 flex-col gap-3 beside:min-h-0 beside:overflow-hidden">
					<div className="flex gap-2">
						<Bone className="h-10 flex-1" />
						<Bone className="h-10 w-10" />
					</div>
					<div className="flex h-10 max-w-full items-center gap-1 self-start overflow-hidden whitespace-nowrap rounded-xl border border-ink/5 bg-panel p-1 text-sm font-medium text-zinc-400">
						{TABS.map((tab, i) => (
							// The first one is open when it comes
							<span key={tab} className={cn("rounded-(--radius-inside) px-3 py-1.5", i === 0 && "bg-zinc-950 text-ink outline -outline-offset-1 outline-ink/10")}>
								{t(tab)}
							</span>
						))}
					</div>
					<SongRows count={5} />
				</div>
			</div>
		</SkeletonView>
	)
}

export function SuggestionsSkeleton() {
	return (
		<SkeletonView>
			<SongRows count={6} suggested />
		</SkeletonView>
	)
}

/** The song's name and its lines, under the search field, which stands already */
export function LyricsSkeleton() {
	return (
		<SkeletonView className="flex flex-col gap-3">
			<div className="flex items-baseline justify-between gap-2 px-2">
				<div className="min-w-0 flex-1">
					<BoneText className="w-40 text-sm" />
					<BoneText className="w-28 text-xs" />
				</div>
				<BoneText className="w-20 text-[10px]" />
			</div>
			<div className="flex h-7 items-center justify-between px-2 text-xs">
				<BoneText className="w-32" />
				<BoneText className="w-28" />
			</div>
			<div className="px-2 text-sm leading-7">
				{["w-3/5", "w-4/5", "w-1/2", "w-2/3", "w-3/4", "w-2/5", "w-3/5", "w-1/2"].map((width, i) => (
					<BoneText key={i} className={width} />
				))}
			</div>
		</SkeletonView>
	)
}

/** The card over a song's title */
export function VideoDetailsSkeleton() {
	return (
		<SkeletonView className="flex flex-col gap-3">
			<Bone className="aspect-video w-full" />
			<div className="space-y-1 px-0.5">
				<BoneText className="w-4/5 leading-snug" />
				<BoneText className="w-2/5 text-sm" />
			</div>
		</SkeletonView>
	)
}

/** The playback bar's controls. The loading animation is on the player above them */
export function PlaybackBarSkeleton() {
	return (
		<SkeletonView quiet icon={false} className="mx-auto flex max-w-5xl flex-col gap-1 sm:gap-2 low:flex-row low:items-center">
			<div className="flex items-center gap-3 text-xs low:order-2 low:min-w-0 low:flex-1 low:gap-2">
				<BoneText className="w-10" />
				<div className="flex h-5 flex-1 items-center">
					<Bone className="h-1.5 w-full rounded-full" />
				</div>
				<BoneText className="w-10" />
			</div>
			<div className="grid grid-cols-5 items-center gap-y-1 max-sm:justify-items-center sm:flex sm:gap-x-2 low:contents">
				<div className="contents min-w-0 flex-1 items-center gap-1 sm:flex low:order-1 low:flex-none low:gap-0">
					<Bone className="h-11 w-11 rounded-full max-sm:col-start-3 max-sm:row-start-1 sm:h-10 sm:w-10 sm:rounded-md" />
					{["max-sm:col-start-4", "max-sm:col-start-2", "max-sm:col-start-5"].map(place => (
						<span key={place} className={cn("grid h-10 w-10 place-items-center max-sm:row-start-1", place)}>
							<Bone className="h-5 w-5 rounded-md" />
						</span>
					))}
				</div>
				<div className="flex h-10 min-w-0 items-center gap-4 pl-2 max-sm:col-span-full max-sm:row-start-2 max-sm:w-full sm:w-40 low:order-3 low:w-28 low:gap-3">
					<Bone className="h-5 w-5 rounded-md" />
					<Bone className="h-1.5 flex-1 rounded-full" />
				</div>
				<span className="grid h-10 w-10 place-items-center low:order-4 max-sm:col-start-1 max-sm:row-start-1">
					<Bone className="h-5 w-5 rounded-md" />
				</span>
			</div>
		</SkeletonView>
	)
}
