import type { NextRequest } from "next/server"
import { sendPicture } from "@/lib/server/cover-picture"
import { authHeaderFromCookies } from "@/lib/server/session"

/** As the bot gives it (amhra lib/movingCoverPlan.ts) */
const PICTURE = /^\/image\/thumb\/[\w/.-]+$/

/** An artist's name in their own lettering, see-through around it, from Apple Music. Fetched here rather than by the page, so Apple never sees who is looking. */
export async function GET(req: NextRequest) {
	const path = req.nextUrl.searchParams.get("src") ?? ""
	if (!PICTURE.test(path) || path.includes("..")) return new Response(null, { status: 400 })
	if (!(await authHeaderFromCookies())) return new Response(null, { status: 401 })
	return sendPicture(`https://is1-ssl.mzstatic.com${path}/1000x1000bb.webp`, "error")
}
