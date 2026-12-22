"use client"
import { DragHandleDots2Icon, MixIcon, TrashIcon } from "@radix-ui/react-icons"
import { Reorder, useDragControls, useReducedMotion, type PanInfo } from "framer-motion"
import { useState } from "react"
import { notify } from "@/components/ui/toast"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { editSong, failureText, songKey } from "@/lib/api/songs"
import { SongEditType, type QueueItem } from "@/lib/api/types"
import { formatClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import { CardTag, VideoCardFromUrl } from "./video-card"
import { ArrowDownToLine, ArrowUpToLine, Trash2 } from "lucide-react"
import { ActionArea, ActionMenu, type Action } from "@/components/ui/action-menu"
import { useVideoDetails } from "@/hooks/use-video-details"
import { useMotionBlur } from "@/components/shared/motion-blur"
import { SOFT_SPRING } from "@/components/shared/slide-highlight"
import { useT } from "@/components/i18n/i18n-provider"

/** How far sideways a song has to be pulled before letting go mixes it in. */
const SPLIT_DISTANCE = 96

export function QueueEntry({
	guildId,
	index,
	value,
	onSplit,
	onPlayNext,
	onPlayLast,
}: {
	guildId: string
	index: number
	value: QueueItem
	/** Mix this song in now; absent where the bot cannot mix */
	onSplit?: () => void
	/** Absent for the song that is next already */
	onPlayNext?: () => void
	onPlayLast?: () => void
}) {
	const t = useT()
	const controls = useDragControls()
	const [splitting, setSplitting] = useState(false)
	const reduce = useReducedMotion()
	const blur = useMotionBlur<HTMLLIElement>()

	function drag(_event: PointerEvent, info: PanInfo) {
		if (onSplit) setSplitting(Math.abs(info.offset.x) >= SPLIT_DISTANCE)
	}

	function dragEnd(_event: PointerEvent, info: PanInfo) {
		setSplitting(false)
		if (onSplit && Math.abs(info.offset.x) >= SPLIT_DISTANCE) onSplit()
	}

	async function remove() {
		if (await editSong(guildId, SongEditType.RemoveSong, { index })) {
			notify.success(t("player.removedFromQueue"))
		} else {
			notify.error(failureText(t, "player.removeFromQueueFailed"))
		}
		mutate(songKey(guildId))
	}

	const { data: details } = useVideoDetails(value.url)
	const title = details?.title ?? value.url
	const actions: Action[] = [
		{ label: t("player.playNext"), icon: <ArrowUpToLine />, disabled: !onPlayNext, run: () => onPlayNext?.() },
		{ label: t("player.playLast"), icon: <ArrowDownToLine />, disabled: !onPlayLast, run: () => onPlayLast?.() },
		{ label: t("player.removeFromQueue"), icon: <Trash2 />, danger: true, apart: true, run: remove },
	]

	return (
		<Reorder.Item
			{...blur}
			value={value}
			dragListener={false}
			dragControls={controls}
			// Free to move both ways where a sideways pull means something, but
			// locked to whichever way the drag starts, so a reorder never mixes
			// a song in and a mix-in never reorders the queue
			drag={onSplit ? true : "y"}
			dragDirectionLock
			onDrag={drag}
			onDragEnd={dragEnd}
			// Lifted while held; springs, so letting go mid-way settles smoothly
			whileDrag={reduce ? undefined : { scale: 1.02, zIndex: 20 }}
			transition={SOFT_SPRING}
			className="relative w-full min-w-0 rounded-xl"
		>
			<ActionArea title={title} actions={actions}>
				<VideoCardFromUrl
					url={value.url}
					className={cn(
						splitting && "amhra-ring border-transparent bg-sky-400/10 hover:bg-sky-400/10",
					)}
					leading={
						<>
							<button
								type="button"
								data-no-hold
								onPointerDown={e => controls.start(e)}
								className="grid h-10 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-md text-zinc-600 hover:text-zinc-300 active:cursor-grabbing active:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60"
								aria-label={onSplit ? t("player.dragOrMix") : t("player.dragToReorder")}
								title={onSplit ? t("player.dragOrMix") : t("player.dragToReorder")}
							>
								<DragHandleDots2Icon />
							</button>
							<span className="w-5 shrink-0 text-right text-xs tabular-nums text-zinc-500">
								{index + 1}
							</span>
						</>
					}
					tags={
						<>
							{value.seek ? (
								<CardTag tone="amber">{t("player.resumesAt", { time: formatClock(value.seek) })}</CardTag>
							) : null}
							{value.repeating && <CardTag tone="violet">{t("player.loopTag")}</CardTag>}
							{splitting && (
								<CardTag tone="sky">
									<span className="inline-flex items-center gap-1">
										<MixIcon />
										{t("player.releaseToMix")}
									</span>
								</CardTag>
							)}
						</>
					}
					trailing={
						<>
							<Button
								variant="ghost"
								size="icon"
								className="h-9 w-9 shrink-0 text-zinc-400 pointer-coarse:hidden hover:text-red-400 active:text-red-400 can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100"
								onClick={remove}
								aria-label={t("player.removeFromQueue")}
								title={t("player.removeFromQueue")}
							>
								<TrashIcon />
							</Button>
							<ActionMenu
								title={title}
								actions={actions}
								className="h-9 w-9 shrink-0 text-zinc-400 can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100 can-hover:data-[state=open]:opacity-100"
							/>
						</>
					}
				/>
			</ActionArea>
		</Reorder.Item>
	)
}
