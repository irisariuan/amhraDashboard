import type { NextRequest } from "next/server"
import { authHeaderFromCookies } from "@/lib/server/session"

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
/** A cover this size is well under a megabyte */
const MAX_BYTES = 5 * 1024 * 1024

/**
 * An album's cover from the Cover Art Archive, by its MusicBrainz release
 * group. Fetched here rather than by the page, so the archive never sees who
 * is looking.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
	const { id } = await ctx.params
	if (!ID.test(id)) return new Response(null, { status: 400 })
	if (!(await authHeaderFromCookies())) return new Response(null, { status: 401 })
	const res = await fetch(`https://coverartarchive.org/release-group/${id}/front-500`, {
		signal: AbortSignal.timeout(15_000),
		cache: "no-store",
	}).catch(() => null)
	const type = res?.headers.get("content-type") ?? ""
	const fits = Number(res?.headers.get("content-length") ?? 0) <= MAX_BYTES
	const usable = res?.ok && fits && /^image\/(jpeg|png|gif|webp)$/.test(type)
	if (!usable) await res?.body?.cancel()
	const image = usable ? await res.arrayBuffer().catch(() => null) : null
	if (!image || image.byteLength > MAX_BYTES) return new Response(null, { status: res?.status === 404 ? 404 : 502 })
	return new Response(image, {
		headers: {
			"content-type": type,
			"cache-control": "private, max-age=604800",
			"x-content-type-options": "nosniff",
		},
	})
}
