import { apiFetch } from "./client"
import type {
	LyricsDelayReply,
	LyricsReply,
	SearchHit,
	SearchResult,
	Suggestion,
	YoutubePlaylistData,
	YoutubeVideoData,
} from "./types"

/** Resolves a free-text query to the best-matching YouTube video. */
export async function searchYoutube(query: string): Promise<SearchResult> {
	const res = await apiFetch("/api/search", { method: "POST", body: { query } })
	return res.json()
}

/**
 * Matches for a query, for the live search dropdown: the top ones, or those
 * from the place an earlier answer gave as `next`, which is null at the end.
 *
 * Returns null rather than throwing: this runs on every keystroke, so a failed
 * request should leave the dropdown as it is, not break the form.
 */
export async function searchYoutubeMany(
	query: string,
	{ from, limit, signal }: { from?: number; limit: number; signal?: AbortSignal },
): Promise<{ hits: SearchHit[]; next: number | null } | null> {
	const res = await apiFetch("/api/search", {
		method: "POST",
		body: { query, limit, from },
		signal,
	}).catch(() => null)
	if (!res?.ok) return null
	const data: SearchResult | null = await res.json().catch(() => null)
	return data && { hits: data.results ?? [], next: data.next ?? null }
}

/** Video metadata for a YouTube URL; cached aggressively as it never changes. */
export async function getVideoDetails(url: string): Promise<YoutubeVideoData> {
	const res = await apiFetch("/api/getVideoDetail", {
		method: "POST",
		body: { url },
		cache: "force-cache",
	})
	return res.json()
}

/** Related-track suggestions for a guild's current/recent songs. */
export async function getSuggestions(playerId: string): Promise<Suggestion[]> {
	const res = await apiFetch(`/api/suggestions/${playerId}`)
	if (!res.ok) return []
	const { content }: { content: Suggestion[] } = await res.json()
	return content ?? []
}

/** What a playlist link holds, for previewing it before it is queued. */
export async function getPlaylistDetails(
	url: string,
): Promise<YoutubePlaylistData | null> {
	const res = await apiFetch("/api/getPlaylistDetail", {
		method: "POST",
		body: { url },
	}).catch(() => null)
	if (!res?.ok) return null
	return res.json()
}

/**
 * Lyrics for a guild's current track, or for `query` when the automatic match
 * was wrong; from `source` if it has them. Without one the bot shows what they
 * picked before, or subtitles in `lang`. Throws on a failed request so SWR can
 * tell "no lyrics" from "the lyrics service is down".
 */
export async function getLyrics(
	playerId: string,
	lang: string,
	query?: string,
	source?: string,
): Promise<LyricsReply> {
	const params = new URLSearchParams({ lang })
	if (query) params.set("q", query)
	if (source) params.set("source", source)
	const res = await apiFetch(`/api/lyrics/${playerId}?${params}`)
	if (!res.ok) throw new Error(`Lyrics request failed (${res.status})`)
	return res.json()
}

/**
 * Has the bot try this kind of source first for every song, or with null go
 * back to choosing by itself. False when the request failed.
 */
export async function rememberLyricsSource(playerId: string, link: string | null, source: string | null): Promise<boolean> {
	const res = await apiFetch(`/api/lyrics/${playerId}/source`, {
		method: "POST",
		body: { link, source },
	}).catch(() => null)
	return Boolean(res?.ok)
}

/**
 * Sets the playing song's lyrics delay for everyone who plays it, or with null
 * returns it to the bot-wide default. `link` must be the playing track; null
 * when the request failed or the song changed meanwhile.
 */
export async function setLyricsDelay(
	playerId: string,
	link: string,
	delayMs: number | null,
	/** Each source has its own; LRCLIB's when left out */
	source?: string,
): Promise<LyricsDelayReply | null> {
	const res = await apiFetch(`/api/lyrics/${playerId}/delay`, {
		method: "POST",
		body: { link, delayMs, source },
	}).catch(() => null)
	if (!res?.ok) return null
	return res.json()
}
