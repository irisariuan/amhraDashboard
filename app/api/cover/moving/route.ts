import type { NextRequest } from "next/server"
import { authHeaderFromCookies } from "@/lib/server/session"
import { pickVideo, videoFile } from "@/lib/server/moving-cover"

const HOST = "https://mvod.itunes.apple.com"
/** As the bot gives it (amhra lib/movingCoverPlan.ts) */
const PLAYLIST = /^\/itunes-assets\/[\w/.-]+\.m3u8$/
const TIMEOUT_MS = 15_000
const KEPT = 200

/** Where each playlist's video is; Apple never changes one */
const files = new Map<string, string>()

/** Gives up on an answer that does not begin in time, or when the page is gone; the video itself may take longer */
async function ask(url: string, gone: AbortSignal, headers?: HeadersInit) {
	const late = new AbortController()
	const timer = setTimeout(() => late.abort(), TIMEOUT_MS)
	try {
		return await fetch(url, { headers, cache: "no-store", redirect: "error", signal: AbortSignal.any([gone, late.signal]) })
	} finally {
		clearTimeout(timer)
	}
}

async function text(url: string, gone: AbortSignal) {
	const res = await ask(url, gone)
	if (!res.ok) throw new Error(`Apple answered ${res.status}`)
	return res.text()
}

async function fileOf(playlist: string, gone: AbortSignal) {
	const known = files.get(playlist)
	if (known) return known
	const variant = pickVideo(await text(playlist, gone), playlist)
	const file = variant && videoFile(await text(variant, gone), variant)
	if (!file) throw new Error("No video in Apple's playlist")
	files.set(playlist, file)
	if (files.size > KEPT) files.delete(files.keys().next().value!)
	return file
}

/**
 * An album's moving cover from Apple Music, as one silent mp4. Fetched here
 * rather than by the page, so Apple never sees who is looking. Apple serves it
 * as a playlist of parts, but they all lie in one file that browsers play as it is.
 */
export async function GET(req: NextRequest) {
	const path = req.nextUrl.searchParams.get("src") ?? ""
	if (!PLAYLIST.test(path) || path.includes("..")) return new Response(null, { status: 400 })
	if (!(await authHeaderFromCookies())) return new Response(null, { status: 401 })
	try {
		const file = await fileOf(HOST + path, req.signal)
		// Safari plays only what it can ask for in parts
		const range = req.headers.get("range")
		const res = await ask(file, req.signal, range ? { range } : undefined)
		if (res.status !== 200 && res.status !== 206) {
			await res.body?.cancel()
			return new Response(null, { status: res.status === 416 ? 416 : 502 })
		}
		const headers = new Headers({
			"content-type": "video/mp4",
			"accept-ranges": "bytes",
			"cache-control": "private, max-age=604800, immutable",
			"x-content-type-options": "nosniff",
		})
		for (const name of ["content-length", "content-range"]) {
			const value = res.headers.get(name)
			if (value) headers.set(name, value)
		}
		return new Response(res.body, { status: res.status, headers })
	} catch {
		return new Response(null, { status: 502 })
	}
}
