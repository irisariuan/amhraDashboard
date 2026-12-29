"use client"
import { MixIcon } from "@radix-ui/react-icons"
import { DragHandleDots2Icon, TrashIcon } from "@/components/shared/icons"
import { Button } from "@/components/ui/button"
import type { QueueItem } from "@/lib/api/types"
import { formatClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import { removeFromQueue } from "./song-toasts"
import { CardTag, VideoCardFromUrl } from "./video-card"
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, Trash2 } from "lucide-react"
import { ActionMenu, type Action } from "@/components/ui/action-menu"
import { useVideoDetails } from "@/hooks/use-video-details"
import { useT } from "@/components/i18n/i18n-provider"

/** A song in the queue, which `useSort` moves by its handle or the whole card */
export function QueueEntry({
	playerId,
	index,
	last,
	value,
	canMix,
	splitting,
	onMove,
}: {
	playerId: string
	index: number
	last: boolean
	value: QueueItem
	/** Pulled aside, it goes on a queue of its own */
	canMix: boolean
	/** Pulled that far, so letting go does it */
	splitting: boolean
	onMove: (to: number) => void
}) {
	const t = useT()
	const { data: details } = useVideoDetails(value.url)
	const title = details?.title ?? value.url
	const remove = () => void removeFromQueue(t, playerId, value, index, title)
	const actions: Action[] = [
		{ label: t("player.playNext"), icon: <ArrowUpToLine />, disabled: index === 0, run: () => onMove(0) },
		{ label: t("sort.earlier"), icon: <ArrowUp />, disabled: index === 0, run: () => onMove(index - 1) },
		{ label: t("sort.later"), icon: <ArrowDown />, disabled: last, run: () => onMove(index + 1) },
		{ label: t("player.playLast"), icon: <ArrowDownToLine />, disabled: last, run: () => onMove(Infinity) },
		{ label: t("player.removeFromQueue"), icon: <Trash2 />, danger: true, apart: true, run: remove },
	]

	return (
		<VideoCardFromUrl
			url={value.url}
			actions={actions}
			className={cn(
				splitting && "amhra-ring border-transparent bg-sky-400/10 hover:bg-sky-400/10",
			)}
			leading={
				<>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						data-grip=""
						data-no-hold=""
						data-no-pull=""
						// The whole song moves with the finger, not just its handle
						data-no-rubber=""
						data-rubber={undefined}
						className="w-6 shrink-0 cursor-grab touch-none rounded-md text-zinc-600 hover:bg-transparent hover:text-zinc-300 active:scale-100 active:cursor-grabbing active:text-zinc-200"
						aria-label={canMix ? t("player.dragOrMix") : t("player.dragToReorder")}
						title={canMix ? t("player.dragOrMix") : t("player.dragToReorder")}
					>
						<DragHandleDots2Icon />
					</Button>
					<span className="w-5 shrink-0 text-right text-xs tabular-nums text-zinc-500">
						{index + 1}
					</span>
				</>
			}
			tags={
				<>
					{/* First, as the end of the card is out of sight by then */}
					{splitting && (
						<CardTag tone="info">
							<MixIcon />
							{t("player.releaseToMix")}
						</CardTag>
					)}
					{value.seek ? (
						<CardTag tone="warning">{t("player.resumesAt", { time: formatClock(value.seek) })}</CardTag>
					) : null}
					{value.repeating && <CardTag>{t("player.loopTag")}</CardTag>}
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
	)
}
