import type { NextRequest } from "next/server"
import { sendPicture } from "@/lib/server/cover-picture"
import { authHeaderFromCookies } from "@/lib/server/session"
import { videoPicture } from "@/lib/video-picture"

/** A video's own picture from YouTube. The page shows it from there, but may read the colours only of one from here (lib/readable-picture.ts) */
export async function GET(req: NextRequest) {
	const url = videoPicture(req.nextUrl.searchParams.get("src") ?? "")
	if (!url) return new Response(null, { status: 400 })
	if (!(await authHeaderFromCookies())) return new Response(null, { status: 401 })
	return sendPicture(url, "error")
}
