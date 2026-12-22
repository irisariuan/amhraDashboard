import { apiFetch } from "./client"
import type { Log, LogLevel } from "./types"

/** Lines kept on the page as new ones come in, unless more were loaded. */
const MAX_LINES = 2000
/** That many more may come before they are cut: a search that is open starts over then */
const SPARE_LINES = 500
/** Lines the page begins with, and gets each time more are needed */
export const LOG_PART = 100

export interface LogCounts {
	lines: number
	errors: number
	warnings: number
}

export interface LogPage {
	/** Newest first */
	lines: Log[]
	/** The place to go on from for older ones. Null once these are all, as an older bot sends them */
	next: number | null
	/** Lines from before the oldest here that were counted up since, by id. A search may have found them */
	again?: ReadonlyMap<number, Log>
	/** How many lines are kept: more, once older ones were loaded */
	most?: number
	/** About where the whole log begins, as an id */
	oldest?: number | null
	/** About the lines in the bot's memory; an older bot does not say */
	counts?: LogCounts
}

export interface LogSearch {
	before?: number
	text?: string
	level?: string
	area?: string
	guildId?: string
	/** The areas as they are shown here, so that they can be searched for */
	areaNames?: [string, string][]
}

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
 * Puts what just came in in its place among the lines so far, newest first. A
 * line already there was counted up. One from before the oldest here was too,
 * and is kept apart, as that part is not loaded.
 */
export function mergeLogs(now: LogPage, add: Log[], counts?: LogCounts): LogPage {
	const changed = new Map(add.map(log => [log.id, log]))
	const kept = now.lines.map(log => {
		const next = changed.get(log.id)
		if (next) changed.delete(log.id)
		return next ?? log
	})
	const oldest = now.next === null ? undefined : now.lines.at(-1)?.id
	const isOlder = (log: Log) => oldest !== undefined && log.id !== undefined && log.id < oldest
	const older = [...changed.values()].filter(isOlder)
	const again = older.length > 0 ? new Map([...(now.again ?? []), ...older.map((log): [number, Log] => [log.id!, log])]) : now.again
	const lines = [...changed.values()]
		.reverse()
		.filter(log => !isOlder(log))
		.concat(kept)
		.sort((a, b) => (a.id === undefined || b.id === undefined ? 0 : b.id - a.id))
	const { next, most = MAX_LINES } = now
	if (lines.length <= most + SPARE_LINES) return { lines, next, most, again, counts }
	// What no longer fits can be loaded again, where the bot does that
	const left = lines.slice(0, most)
	return { lines: left, next: counts ? (left[most - 1].id ?? null) : null, most, again, counts }
}

/** The line, or what it became since: it may have been counted up */
export function latestOf(log: Log, again: LogPage["again"]): Log {
	const later = log.id === undefined ? undefined : again?.get(log.id)
	return later && (later.count ?? 1) > (log.count ?? 1) ? later : log
}

/** Puts older lines after the ones so far, if these still end where the older ones begin. */
export function addOlderLogs(now: LogPage, older: Log[], next: number | null, from: number): LogPage {
	if (now.next !== from) return now
	const there = new Set(now.lines.map(log => log.id))
	const lines = [...now.lines, ...older.filter(log => !there.has(log.id)).map(log => latestOf(log, now.again))]
	return { ...now, lines, next, most: Math.max(now.most ?? MAX_LINES, lines.length) }
}

/**
 * The newest lines, after the connection was away. They go on top of those on
 * the page if nothing is missing in between, or else take their place.
 */
export function catchUp(now: LogPage | undefined, fresh: LogPage): LogPage {
	const oldest = fresh.lines.at(-1)?.id
	const newest = now?.lines[0]?.id
	if (!now || fresh.next === null || oldest === undefined || newest === undefined || oldest > newest) return fresh
	return mergeLogs(now, fresh.lines.toReversed(), fresh.counts)
}

/** Fetches a part of the bot's log (admin only), newest first. An older bot sends all it has in memory. */
export async function getLogs(search: LogSearch = {}, signal?: AbortSignal): Promise<LogPage> {
	const query = new URLSearchParams({ limit: String(LOG_PART) })
	if (search.before !== undefined) query.set("before", String(search.before))
	if (search.text) {
		query.set("q", search.text.slice(0, 200))
		query.set("names", (search.areaNames ?? []).map(pair => pair.join(":")).join(","))
	}
	if (search.level) query.set("level", search.level)
	if (search.area) query.set("area", search.area)
	if (search.guildId) query.set("guild", search.guildId)
	const res = await apiFetch(`/api/log?${query}`, { signal })
	if (!res.ok) throw new Error(`Failed to fetch logs (${res.status})`)
	const { content, next = null, oldest, counts }: { content: Log[]; next?: number | null; oldest?: number | null; counts?: LogCounts } = await res.json()
	return { lines: content.map(readLog).reverse(), next, oldest, counts }
}
