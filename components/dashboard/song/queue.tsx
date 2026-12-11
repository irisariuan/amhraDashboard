"use client"
import { Reorder } from "framer-motion"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { mutate } from "swr"
import { usePlayer } from "@/hooks/use-player"
import { SongEditType, type QueueItem } from "@/lib/api/types"
import { editSong, moveMixSong, songKey, type MixError } from "@/lib/api/songs"
import { QueueEntry } from "./queue-item"

const MIX_ERROR_TEXT: Record<MixError, string> = {
	not_native: "More than one queue needs the bot's Rust voice engine (USE_RUST_VOICE), which is off",
	not_connected: "The bot needs to be in a voice channel to play more than one queue",
	full: "The bot has all the queues it can — remove one in Tracks first",
	not_found: "That song is no longer in the queue",
	rejected: "The bot didn't accept that — it may need updating",
	failed: "Couldn't move that song",
}

/**
 * Drag up or down to reorder, pushed to the bot on release. Where the bot can
 * mix, dragging sideways instead takes a song out of the queue and starts it
 * on a queue of its own, on top of whatever is playing.
 */
export function Queue({
	initQueue,
	guildId,
}: {
	initQueue: QueueItem[]
	guildId: string
}) {
	const { data } = usePlayer(guildId)

	const [syncedQueue, setSyncedQueue] = useState<QueueItem[]>(initQueue)
	const [queue, setQueue] = useState<QueueItem[]>(initQueue)
	// Keys are fixed per poll, so dragging one copy past another can't swap them
	const [keys, setKeys] = useState(() => keysFor(initQueue))
	// Each poll replaces the local order
	const [polled, setPolled] = useState(data)
	// Set while a drag or its commit is in flight, so a poll can't undo it
	const busy = useRef(false)
	if (data !== polled) {
		setPolled(data)
		if (data && !busy.current) {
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
		toast("Moving to a new queue…")
		const result = await moveMixSong(guildId, { track: "1", index }, { track: "new" }, item.url)
		// Either way the next poll is the truth: without it, or back in place
		toast("error" in result ? MIX_ERROR_TEXT[result.error] : "Moved to a queue of its own — see Tracks")
		mutate(songKey(guildId))
	}

	function commitReorder() {
		if (syncedQueue !== queue && queue.length > 0) {
			editSong(guildId, SongEditType.SetQueue, { queue }).finally(() => {
				busy.current = false
			})
			setSyncedQueue(queue)
		} else {
			busy.current = false
		}
	}

	return (
		<Reorder.Group
			axis="y"
			values={queue}
			onReorder={order => {
				busy.current = true
				setQueue(order)
			}}
			onMouseUp={commitReorder}
			onTouchEnd={commitReorder}
			className="flex flex-col w-full min-w-0 gap-1"
		>
			{queue.map((item, index) => (
				<QueueEntry
					guildId={guildId}
					index={index}
					value={item}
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
