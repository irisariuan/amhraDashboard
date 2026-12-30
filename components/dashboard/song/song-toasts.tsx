"use client"
import { ListMinus, ListPlus, ListVideo } from "lucide-react"
import { mutate } from "swr"
import { notify, retry, undo } from "@/components/ui/toast"
import { addSong, editSong, failure, getSong, songKey } from "@/lib/api/songs"
import { SongEditType, type QueueItem, type RadioSong } from "@/lib/api/types"
import { getVideoDetails } from "@/lib/api/videos"
import { goTo } from "@/lib/go-to"
import type { MessageKey, T, Vars } from "@/lib/i18n/translate"
import { thumbnailFor } from "./video-card"

/** Not held up longer than this (ms) for a song's name */
const NAME_WAIT = 1200

/** Says that a player action failed and why, with a button to do it again where that may help. `once`: not to be done twice, so only if it surely did not happen */
export function songFailed(t: T, title: MessageKey, again?: () => void, vars?: Vars, once = false) {
	const { why, final, known } = failure(t)
	notify.error(t(title, vars), { description: why, action: again && !final && (known || !once) ? retry(t, again) : undefined })
}

/** A song's name, or its link while that is not to be had */
export async function nameOf(url: string) {
	const details = getVideoDetails(url).catch(() => null)
	const found = await Promise.race([details, new Promise<null>(done => setTimeout(done, NAME_WAIT, null))])
	return found?.title ?? url
}

/** Queues a song and says so, with a button to take it out again. False when it failed */
export async function addToQueue(t: T, playerId: string, url: string, title?: string): Promise<boolean> {
	const result = await addSong(playerId, url)
	void mutate(songKey(playerId))
	if (result === "failed") {
		songFailed(t, "player.addToQueueFailed", () => void addToQueue(t, playerId, url, title))
		return false
	}
	void (async () => {
		const name = title ?? (await nameOf(url))
		const cover = thumbnailFor(url)
		// Premieres cannot play until they start, so the bot schedules them
		if (result === "scheduled") {
			notify.success(t("player.premiereScheduled"), {
				description: t("player.premiereHint", { title: name }),
				cover,
				action: { label: t("toast.view"), run: () => goTo("scheduled") },
			})
			return
		}
		notify.success(t("player.addedToQueue"), {
			description: name,
			icon: <ListPlus />,
			cover,
			action: undo(t, () => void takeOut(t, playerId, url, name)),
		})
	})()
	return true
}

/** Undoes adding a song: takes its last copy out of the queue */
async function takeOut(t: T, playerId: string, url: string, title: string) {
	const now = await getSong(playerId).catch(() => null)
	const index = now?.queue.findLastIndex(item => item.url === url) ?? -1
	if (now && index < 0) {
		notify.info(t("player.alreadyOut"), { description: t("player.alreadyOutHint"), cover: thumbnailFor(url) })
	} else if (now && (await editSong(playerId, SongEditType.RemoveSong, { index, url }))) {
		notify.success(t("player.removedFromQueue"), { description: title, icon: <ListMinus />, cover: thumbnailFor(url) })
	} else {
		songFailed(t, "player.removeFromQueueFailed", () => void takeOut(t, playerId, url, title))
	}
	void mutate(songKey(playerId))
}

/** Takes a song out of the queue and says so, with a button to put it back where it was */
export async function removeFromQueue(t: T, playerId: string, item: QueueItem, index: number, title: string) {
	if (await editSong(playerId, SongEditType.RemoveSong, { index, url: item.url })) {
		notify.success(t("player.removedFromQueue"), {
			description: title,
			icon: <ListMinus />,
			cover: thumbnailFor(item.url),
			action: undo(t, () => void putBack(t, playerId, item, index, title)),
		})
	} else {
		// Another song may be at its place by now, so it is not simply tried again
		songFailed(t, "player.removeFromQueueFailed")
	}
	void mutate(songKey(playerId))
}

/** Takes a song off the radio's list, where another takes its place */
export async function removeFromRadio(t: T, playerId: string, { url, title }: RadioSong) {
	if (await editSong(playerId, SongEditType.RemoveRadioSong, { url })) {
		notify.success(t("player.removedFromRadio"), { description: title, icon: <ListMinus />, cover: thumbnailFor(url) })
	} else {
		songFailed(t, "player.removeFromRadioFailed")
	}
	void mutate(songKey(playerId))
}

async function putBack(t: T, playerId: string, item: QueueItem, index: number, title: string) {
	const copies = (queue: QueueItem[]) => queue.filter(({ url }) => url === item.url).length
	const now = await getSong(playerId).catch(() => null)
	let back = false
	if (now) {
		back = await editSong(playerId, SongEditType.SetQueue, {
			queue: now.queue.toSpliced(index, 0, item),
			before: now.queue.map(({ url }) => url),
		})
		// The bot leaves it out for someone held to a limit
		const after = back ? await getSong(playerId).catch(() => null) : null
		if (after) back = copies(after.queue) > copies(now.queue)
		// They may still add it like any song, which puts it last
		if (!back) back = (await addSong(playerId, item.url)) === "queued"
	}
	if (back) {
		notify.success(t("player.backInQueue"), { description: title, icon: <ListVideo />, cover: thumbnailFor(item.url) })
	} else {
		songFailed(t, "toast.undoFailed", () => void putBack(t, playerId, item, index, title))
	}
	void mutate(songKey(playerId))
}
