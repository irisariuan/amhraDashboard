"use client"
import { AnimatePresence } from "framer-motion"
import { useRef, useState } from "react"
import { ListPlus } from "lucide-react"
import { unstable_serialize, useSWRConfig } from "swr"
import { notify } from "@/components/ui/toast"
import { WipeAway } from "@/components/shared/wipe-out"
import { useT } from "@/components/i18n/i18n-provider"
import { useSort } from "@/hooks/use-sort"
import { SongEditType, type QueueItem } from "@/lib/api/types"
import { editSong, moveMixSong, songKey, type MixError } from "@/lib/api/songs"
import type { getVideoDetails } from "@/lib/api/videos"
import { goTo } from "@/lib/go-to"
import type { MessageKey } from "@/lib/i18n/translate"
import { cn } from "@/lib/utils"
import { nameOf, songFailed } from "./song-toasts"
import { thumbnailFor } from "./video-card"
import { QueueEntry } from "./queue-item"

type VideoDetails = Awaited<ReturnType<typeof getVideoDetails>>

export const MIX_ERROR_TEXT: Record<MixError, MessageKey> = {
	not_native: "mix.error.notNative",
	not_connected: "mix.error.notConnected",
	full: "mix.error.full",
	not_found: "mix.error.notFound",
	rejected: "mix.error.rejected",
	failed: "mix.error.failed",
}

/**
 * Drag up or down to reorder, pushed to the bot on release. Where the bot can
 * mix, dragging sideways instead takes a song out of the queue and starts it
 * on a queue of its own, on top of whatever is playing.
 */
export function Queue({
	queue: fromBot,
	canMix,
	playerId,
}: {
	queue: QueueItem[]
	canMix: boolean
	playerId: string
}) {
	const t = useT()
	const { cache, mutate } = useSWRConfig()
	const list = useRef<HTMLUListElement>(null)
	// What was changed here, until the bot has it
	const [changed, setChanged] = useState<QueueItem[] | null>(null)
	const waiting = useRef<{ order: boolean; tell: () => Promise<void> }[]>([])
	const telling = useRef(false)
	const queue = changed ?? fromBot
	const byKey = keysFor(queue)

	/**
	 * Shows the queue as it will be while the bot is told; after that, the bot's
	 * own is the truth, or back as it was. The bot is told one thing at a time,
	 * and of several orders in a row only the newest.
	 */
	async function change(next: QueueItem[], tell: () => Promise<void>, order = false) {
		setChanged(next)
		const line = waiting.current
		if (order && line.at(-1)?.order) line.pop()
		line.push({ order, tell })
		if (telling.current) return
		telling.current = true
		try {
			while (line.length) {
				await line.shift()!.tell()
				if (!line.length) await mutate(songKey(playerId))
			}
		} finally {
			telling.current = false
			setChanged(null)
		}
	}

	const reorder = (next: QueueItem[]) =>
		void change(
			next,
			async () => {
				const ok = await editSong(playerId, SongEditType.SetQueue, { queue: next }).catch(() => false)
				// Why, where the server's moderation turned it down
				if (!ok) songFailed(t, "player.orderFailed")
			},
			true,
		)

	function split(item: QueueItem) {
		const index = queue.indexOf(item)
		void change(
			queue.filter(queued => queued !== item),
			async () => {
				const move = moveMixSong(playerId, { track: "1", index }, { track: "new" }, item.url).catch(() => ({ error: "failed" as const }))
				const about = { description: await nameOf(item.url), cover: thumbnailFor(item.url), icon: <ListPlus /> }
				const moving = notify.message(t("mix.movingToNew"), { ...about, duration: Infinity })
				const result = await move
				notify.dismiss(moving)
				if ("error" in result) {
					notify.error(t("mix.error.failed"), {
						description: result.error === "failed" ? t("toast.refused") : t(MIX_ERROR_TEXT[result.error]),
						cover: about.cover,
					})
				} else {
					notify.success(t("mix.movedToOwn"), { ...about, action: { label: t("toast.view"), run: () => goTo("tracks") } })
				}
			},
		)
	}

	const { order, held, away, said, moveTo } = useSort({
		root: list,
		ids: [...byKey.keys()],
		onSort: keys => reorder(keys.map(key => byKey.get(key)!)),
		nameOf: key => {
			const { url } = byKey.get(key)!
			return (cache.get(unstable_serialize(["video", url]))?.data as VideoDetails | undefined)?.title ?? url
		},
		list: true,
		onAside: canMix ? key => split(byKey.get(key)!) : undefined,
	})

	return (
		<>
			<ul ref={list} className="relative flex w-full min-w-0 flex-col gap-1.5">
				<AnimatePresence initial={false}>
					{order.map((key, at) => {
						const item = byKey.get(key)!
						return (
							<WipeAway
								key={key}
								as="li"
								tag={key}
								still
								className={cn(
									"transition-[scale] duration-200 ease-out data-ready:z-20 data-ready:scale-[1.015] motion-reduce:transition-none",
									held === key && "z-20 scale-[1.02]",
								)}
								inner={cn(
									"w-full select-none rounded-xl transition-[background-color,box-shadow] duration-200 pointer-fine:cursor-grab",
									// The songs it is dragged over don't show through
									held === key && "cursor-grabbing bg-panel shadow-[0_14px_36px_-12px_var(--amhra-shade),0_0_30px_-12px_rgba(92,225,255,0.6)]",
								)}
							>
								<QueueEntry
									playerId={playerId}
									index={at}
									value={item}
									canMix={canMix}
									splitting={away && held === key}
									onMove={to => moveTo(key, to)}
									last={at === order.length - 1}
								/>
							</WipeAway>
						)
					})}
				</AnimatePresence>
			</ul>
			<span role="status" className="sr-only">
				{said}
			</span>
		</>
	)
}

/**
 * The songs by a key each. The same video can be queued twice, so the URL
 * alone is not unique; the count of earlier copies tells them apart.
 */
function keysFor(queue: QueueItem[]) {
	const copies = new Map<string, number>()
	return new Map(
		queue.map(item => {
			const copy = copies.get(item.url) ?? 0
			copies.set(item.url, copy + 1)
			return [`${item.url}#${copy}`, item]
		}),
	)
}
