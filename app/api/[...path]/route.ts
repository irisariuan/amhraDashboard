import { type NextRequest, NextResponse } from "next/server"
import { botFetch } from "@/lib/server/bot"
import { authHeaderFromCookies } from "@/lib/server/session"

// Authenticated proxy for all non-auth bot endpoints (player, logs, settings,
// suggestions, …). Reads the session/anonymous token from httpOnly cookies and
// forwards it as an Authorization header so the browser never handles it.
async function proxy(req: NextRequest, path: string[]) {
	const auth = await authHeaderFromCookies()
	const search = req.nextUrl.search
	const isWrite = req.method === "POST"
	const res = await botFetch(`/${path.join("/")}${search}`, {
		method: req.method,
		auth,
		contentType: isWrite ? "application/json" : null,
		body: isWrite ? await req.text() : undefined,
		// Polled answers (player, logs, servers, suggestions) are often the
		// same as last time, above all while paused or idle. The bot tags each
		// answer, and a browser already holding the tagged answer is told so
		// in a few bytes instead of being sent it again.
		ifNoneMatch: isWrite ? null : req.headers.get("if-none-match"),
	})
	const etag = res.headers.get("etag")
	// Always asked anew, never served from the browser's cache unchecked
	const caching: Record<string, string> = etag
		? { etag, "cache-control": "private, no-cache" }
		: {}
	if (res.status === 304) {
		return new NextResponse(null, { status: 304, headers: caching })
	}
	const contentType = res.headers.get("content-type") ?? "application/json"
	// Bytes, as fonts are not text
	const body = await res.arrayBuffer()
	// A font has its version in its address, so it is never asked for again
	const kept = res.headers.get("cache-control")
	return new NextResponse(body.byteLength ? body : null, {
		status: res.status,
		headers: { "content-type": contentType, ...caching, ...(kept?.includes("max-age") && { "cache-control": kept }) },
	})
}

export async function GET(
	req: NextRequest,
	ctx: { params: Promise<{ path: string[] }> },
) {
	return proxy(req, (await ctx.params).path)
}

export async function POST(
	req: NextRequest,
	ctx: { params: Promise<{ path: string[] }> },
) {
	return proxy(req, (await ctx.params).path)
}

export async function DELETE(
	req: NextRequest,
	ctx: { params: Promise<{ path: string[] }> },
) {
	return proxy(req, (await ctx.params).path)
}
