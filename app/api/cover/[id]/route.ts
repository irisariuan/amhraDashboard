import type { NextRequest } from "next/server"
import { sendPicture } from "@/lib/server/cover-picture"
import { authHeaderFromCookies } from "@/lib/server/session"

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/**
 * An album's cover from the Cover Art Archive, by its MusicBrainz release
 * group. Fetched here rather than by the page, so the archive never sees who
 * is looking.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
	const { id } = await ctx.params
	if (!ID.test(id)) return new Response(null, { status: 400 })
	if (!(await authHeaderFromCookies())) return new Response(null, { status: 401 })
	return sendPicture(`https://coverartarchive.org/release-group/${id}/front-500`)
}
