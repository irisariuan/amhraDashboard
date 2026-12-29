import { apiFetch } from "./client"
import { HelpersUnsupported } from "./helpers"

/**
 * The bot's song cache, as GET /api/admin/cache serves it (amhra), for the
 * same admins as the helper bots: the songs it keeps on disk, so that it need
 * not download them again.
 */
export interface CachedSong {
	/** The YouTube video's */
	id: string
	/** Null when the bot does not know it without asking YouTube */
	title: string | null
	bytes: number
	/** When it was last played or downloaded */
	usedAt: number
	/** `in-use` is playing or up next. Only an idle song can be changed */
	state: "idle" | "in-use" | "downloading"
}

export interface CacheReply {
	bytes: number
	/** Null without a limit */
	maxBytes: number | null
	/** The last used first */
	songs: CachedSong[]
}

export interface CacheCleared {
	songs: number
	freedBytes: number
	/** Files that could not be deleted */
	failed: number
	/** Songs left, as they were in use */
	kept: number
}

const PATH = "/api/admin/cache"
const pathOf = (id: string) => `${PATH}/${encodeURIComponent(id)}`

export const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`

/** Throws {@link HelpersUnsupported} as the helper bots do */
export async function getCache(): Promise<CacheReply> {
	const res = await apiFetch(PATH)
	if (res.status === 404) throw new HelpersUnsupported("old-bot")
	if (res.status === 403) throw new HelpersUnsupported("forbidden")
	if (!res.ok) throw new Error(`cache ${res.status}`)
	return res.json()
}

const ERRORS = ["not-cached", "in-use", "downloading", "off", "too-large", "download-failed"] as const
export type CacheError = (typeof ERRORS)[number] | "failed"

async function errorOf(res: Response): Promise<CacheError> {
	const { error } = (await res.json().catch(() => ({}))) as { error?: string }
	return ERRORS.find(known => known === error) ?? "failed"
}

/** Null once it is deleted */
export async function deleteCached(id: string): Promise<CacheError | null> {
	const res = await apiFetch(pathOf(id), { method: "DELETE" }).catch(() => null)
	if (!res) return "failed"
	return res.ok ? null : errorOf(res)
}

/** Waits for the download, up to a minute; `running` when it takes longer */
export async function refetchCached(id: string): Promise<CacheError | "done" | "running"> {
	const res = await apiFetch(`${pathOf(id)}/refetch`, { method: "POST" }).catch(() => null)
	if (!res) return "failed"
	if (res.status === 202) return "running"
	return res.ok ? "done" : errorOf(res)
}

/** Deletes every song that is not in use. Null when the bot refused or did not answer */
export async function clearCache(): Promise<CacheCleared | null> {
	const res = await apiFetch(PATH, { method: "DELETE" }).catch(() => null)
	return res?.ok ? res.json() : null
}
