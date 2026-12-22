import { apiFetch } from "./client"
import type { Log, LogLevel } from "./types"

/** Lines kept on the page as new ones come in, unless the bot holds more. */
const MAX_LINES = 2000

const OLD_LEVELS: Record<string, LogLevel> = {
	error: "error",
	experr: "error",
	errwn: "warn",
	warn: "warn",
}

/** A line as the bot sent it; a bot from before levels and areas says only a type. */
export function readLog(log: Log & { type?: string }): Log {
	if (log.level) return log
	return {
		...log,
		level: OLD_LEVELS[log.type ?? ""] ?? "info",
		area: log.type?.startsWith("exp") ? "dashboard" : "bot",
	}
}

/**
 * Puts what just came in on top of the lines so far, newest first. A line
 * already there was counted up, and takes its own place again.
 */
export function mergeLogs(now: Log[], add: Log[]): Log[] {
	const changed = new Map(add.map(log => [log.id, log]))
	const kept = now.map(log => {
		const next = changed.get(log.id)
		if (next) changed.delete(log.id)
		return next ?? log
	})
	return [...changed.values()].reverse().concat(kept).slice(0, Math.max(MAX_LINES, now.length))
}

/** Fetches the bot's log (admin only), newest first. */
export async function getLogs(): Promise<Log[]> {
	const res = await apiFetch("/api/log")
	if (!res.ok) throw new Error(`Failed to fetch logs (${res.status})`)
	const { content }: { content: Log[] } = await res.json()
	return content.map(readLog).reverse()
}
