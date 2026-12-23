import { apiFetch } from "./client"
import { playerTarget } from "./players"
import { noteRefusal } from "./songs"
import type { ScheduledPlay } from "./types"

/** `refused`: the server's rules don't allow it, and `failure` in ./songs says which */
export type ScheduleError = "not_connected" | "need_time" | "not_found" | "invalid" | "refused"

/**
 * Schedule a video to cut in at `at` (epoch ms). Leaving `at` out times an
 * upcoming premiere to its start; anything else is refused with `need_time`.
 */
export async function addSchedule(
	playerId: string,
	url: string,
	at?: number,
	/** The queue to cut in on; queue 1 when left out */
	queue?: number,
): Promise<{ entry: ScheduledPlay } | { error: ScheduleError }> {
	const res = await apiFetch("/api/schedule/add", {
		method: "POST",
		body: {
			...playerTarget(playerId),
			url,
			...(at !== undefined ? { at } : {}),
			...(queue !== undefined && queue !== 1 ? { queue } : {}),
		},
	})
	if (res.ok) return { entry: await res.json() }
	switch (res.status) {
		case 403:
			await noteRefusal(res)
			return { error: "refused" }
		case 409:
			return { error: "not_connected" }
		case 422:
			return { error: "need_time" }
		case 404:
			return { error: "not_found" }
		default:
			return { error: "invalid" }
	}
}

/**
 * Answer a pending schedule, before or during its warning: drop it, or have it
 * play next instead of cutting in. "late" once it has already started.
 */
export async function respondToSchedule(
	playerId: string,
	id: string,
	action: "cancel" | "queue",
): Promise<"done" | "late" | "refused"> {
	const res = await apiFetch("/api/schedule/respond", {
		method: "POST",
		body: { ...playerTarget(playerId), id, action },
	})
	if (res.ok) return "done"
	if (res.status !== 403) return "late"
	await noteRefusal(res)
	return "refused"
}
