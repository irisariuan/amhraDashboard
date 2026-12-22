"use client"
import { Reorder } from "framer-motion"
import { useEffect, useRef, useState } from "react"
import { notify } from "@/components/ui/toast"
import { mutate } from "swr"
import { usePlayer } from "@/hooks/use-player"
import { SongEditType, type QueueItem } from "@/lib/api/types"
import { editSong, moveMixSong, songKey, type MixError } from "@/lib/api/songs"
import { goTo } from "@/lib/go-to"
import { ListPlus } from "lucide-react"
import { nameOf, songFailed } from "./song-toasts"
import { thumbnailFor } from "./video-card"
import { QueueEntry } from "./queue-item"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey } from "@/lib/i18n/translate"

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
	initQueue,
	playerId,
}: {
	initQueue: QueueItem[]
	playerId: string
}) {
	const t = useT()
	const { data } = usePlayer(playerId)

	const [syncedQueue, setSyncedQueue] = useState<QueueItem[]>(initQueue)
	const [queue, setQueue] = useState<QueueItem[]>(initQueue)
	// Keys are fixed per poll, so dragging one copy past another can't swap them
	const [keys, setKeys] = useState(() => keysFor(initQueue))
	// Each poll replaces the local order
	const [polled, setPolled] = useState(data)
	// Set while a drag or its commit is in flight, so a poll can't undo it
	const [busy, setBusy] = useState(false)
	// The window listener waiting for the current drag to end, if any
	const listening = useRef<(() => void) | null>(null)
	// Latest orders, for the window listener, which outlives the render that added it
	const queueRef = useRef(queue)
	const syncedRef = useRef(syncedQueue)
	useEffect(() => {
		queueRef.current = queue
		syncedRef.current = syncedQueue
	}, [queue, syncedQueue])
	if (data !== polled) {
		setPolled(data)
		if (data && !busy) {
			setQueue(data.queue)
			setKeys(keysFor(data.queue))
			// The polled order is the bot's own, so there is nothing to push.
			// Left at the first load, any click on the list sent the poll's
			// copy back as a "reorder", which could put back a song that had
			// finished playing since.
			setSyncedQueue(data.queue)
		}
	}

	async function split(item: QueueItem, index: number) {
		// Out of the list at once, and out of the synced order too, so the
		// reorder commit on the same release does not push the queue without
		// it before the bot has actually taken it.
		const rest = queue.filter(queued => queued !== item)
		setQueue(rest)
		setSyncedQueue(rest)
		queueRef.current = rest
		syncedRef.current = rest
		const move = moveMixSong(playerId, { track: "1", index }, { track: "new" }, item.url)
		const title = await nameOf(item.url)
		const about = { description: title, cover: thumbnailFor(item.url), icon: <ListPlus /> }
		const moving = notify.message(t("mix.movingToNew"), { ...about, duration: Infinity })
		const result = await move
		// Either way the next poll is the truth: without it, or back in place
		notify.dismiss(moving)
		if ("error" in result) {
			notify.error(t("mix.error.failed"), {
				description: result.error === "failed" ? t("toast.refused") : t(MIX_ERROR_TEXT[result.error]),
				cover: about.cover,
			})
		} else {
			notify.success(t("mix.movedToOwn"), { ...about, action: { label: t("toast.view"), run: () => goTo("tracks") } })
		}
		mutate(songKey(playerId))
	}

	// Runs when the drag ends anywhere, in or out of the list
	function commitReorder() {
		listening.current = null
		const latest = queueRef.current
		if (syncedRef.current !== latest && latest.length > 0) {
			syncedRef.current = latest
			setSyncedQueue(latest)
			editSong(playerId, SongEditType.SetQueue, { queue: latest })
				.then(ok => {
					// Why, where the server's moderation turned it down
					if (!ok) songFailed(t, "player.orderFailed")
				})
				.finally(() => {
					// A new drag that started meanwhile keeps polls held
					if (!listening.current) setBusy(false)
				})
		} else {
			setBusy(false)
		}
	}

	/** Plays a song next, or after all others */
	function move(item: QueueItem, to: "first" | "last") {
		const rest = queueRef.current.filter(queued => queued !== item)
		const order = to === "first" ? [item, ...rest] : [...rest, item]
		setBusy(true)
		queueRef.current = order
		setQueue(order)
		commitReorder()
	}

	useEffect(
		() => () => {
			if (listening.current) window.removeEventListener("pointerup", listening.current)
		},
		[],
	)

	return (
		<Reorder.Group
			axis="y"
			values={queue}
			onReorder={order => {
				setBusy(true)
				queueRef.current = order
				setQueue(order)
				if (!listening.current) {
					listening.current = commitReorder
					window.addEventListener("pointerup", commitReorder, { once: true })
				}
			}}
			className="flex flex-col w-full min-w-0 gap-1.5"
		>
			{queue.map((item, index) => (
				<QueueEntry
					playerId={playerId}
					index={index}
					value={item}
					onPlayNext={index > 0 ? () => move(item, "first") : undefined}
					onPlayLast={index < queue.length - 1 ? () => move(item, "last") : undefined}
					key={keys.get(item) ?? item.url}
					onSplit={data?.canMix ? () => split(item, index) : undefined}
				/>
			))}
		</Reorder.Group>
	)
}

/**
 * A React key for a queued song. The same video can be queued twice, so the
 * URL alone is not unique; the count of earlier copies tells them apart and
 * moves with the item when it is dragged.
 */
function keyFor(queue: QueueItem[], item: QueueItem) {
	let copy = 0
	for (const other of queue) {
		if (other === item) break
		if (other.url === item.url) copy++
	}
	return `${item.url}#${copy}`
}

/** Keys for a polled order, worked out once so they stay put while dragging. */
function keysFor(queue: QueueItem[]) {
	return new Map(queue.map(item => [item, keyFor(queue, item)]))
}
