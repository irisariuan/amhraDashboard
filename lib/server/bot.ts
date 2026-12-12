// Server-side helper for talking to the Amhra bot API. API_URL already includes
// the `/api` prefix (e.g. http://localhost:5001/api).
const BOT_API = process.env.API_URL ?? "http://localhost:5001/api"

export function botUrl(path: string): string {
	return `${BOT_API}${path.startsWith("/") ? path : `/${path}`}`
}

interface BotRequestInit {
	method?: string
	body?: BodyInit | null
	auth?: string | null
	contentType?: string | null
	/** The browser's ETag for this resource, so an unchanged answer is a bodiless 304 */
	ifNoneMatch?: string | null
	/** Gives up on the request, e.g. AbortSignal.timeout(ms) */
	signal?: AbortSignal
}

/** Status botFetch answers with when the bot can't be reached at all. */
export const BOT_UNREACHABLE = 503

let lastWarned = 0

/**
 * Forwards a request to the bot, attaching an Authorization header if given.
 * Never throws: if the bot can't be reached (not running, wrong API_URL), it
 * answers 503 with `{ error: "bot_unreachable" }`, so callers' `!res.ok`
 * checks handle it instead of the route crashing with a 500.
 */
export async function botFetch(path: string, init: BotRequestInit = {}): Promise<Response> {
	const headers: Record<string, string> = {}
	if (init.auth) headers.Authorization = init.auth
	if (init.contentType) headers["Content-Type"] = init.contentType
	if (init.ifNoneMatch) headers["If-None-Match"] = init.ifNoneMatch
	try {
		return await fetch(botUrl(path), {
			method: init.method ?? "GET",
			headers,
			body: init.body,
			cache: "no-store",
			signal: init.signal,
		})
	} catch (error) {
		// At most one line a minute, naming the address, so a wrong API_URL or
		// a stopped bot is plain in the logs without flooding them
		if (Date.now() - lastWarned > 60_000) {
			lastWarned = Date.now()
			const cause = (error as { cause?: { code?: string } })?.cause?.code ?? (error as Error)?.name
			console.error(`Bot API unreachable at ${BOT_API} (${cause ?? "unknown error"})`)
		}
		return Response.json(
			{ error: "bot_unreachable", message: "The Amhra bot is offline. Try again in a minute." },
			{ status: BOT_UNREACHABLE },
		)
	}
}
