import type { NextRequest } from "next/server"
import { botFetch } from "@/lib/server/bot"
import { authHeaderFromCookies } from "@/lib/server/session"

// Next waits for open answers before it stops, and this one never ends by
// itself: without this, each restart would hang until the last page closed
const stopping = new AbortController()
// Not in development, which loads this file again at every edit
if (process.env.NODE_ENV === "production") {
	for (const signal of ["SIGTERM", "SIGINT"] as const) process.once(signal, () => stopping.abort())
}

export const dynamic = "force-dynamic"

/** The bot restarting cuts its answer off; for the page that is an end like any other, not a fault to log. */
function untilItEnds(body: ReadableStream<Uint8Array>) {
	const reader = body.getReader()
	return new ReadableStream<Uint8Array>({
		async pull(controller) {
			try {
				const { done, value } = await reader.read()
				if (done) controller.close()
				else controller.enqueue(value)
			} catch {
				controller.close()
			}
		},
		cancel: reason => reader.cancel(reason),
	})
}

/**
 * The bot's live updates (amhra lib/server/stream.ts), passed on as they come.
 * Apart from the catch-all proxy, which reads each answer to its end before it
 * passes it on; this one has no end.
 */
export async function GET(req: NextRequest) {
	const res = await botFetch(`/stream${req.nextUrl.search}`, {
		auth: await authHeaderFromCookies(),
		// The page closed: the bot can stop looking on its behalf
		signal: AbortSignal.any([req.signal, stopping.signal]),
	})
	if (!res.ok || !res.headers.get("content-type")?.startsWith("text/event-stream")) {
		await res.body?.cancel()
		// 200 with something else would be no stream either
		return new Response(null, { status: res.ok ? 502 : res.status })
	}
	return new Response(res.body && untilItEnds(res.body), {
		headers: {
			"content-type": "text/event-stream; charset=utf-8",
			// no-transform keeps compression from holding messages back
			"cache-control": "no-cache, no-transform",
			"x-accel-buffering": "no",
		},
	})
}
