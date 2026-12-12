import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { OAUTH_STATE_COOKIE } from "@/lib/server/session"

export const dynamic = "force-dynamic"

/**
 * Kicks off the Discord OAuth flow (login or account linking). A random state
 * goes to Discord and into a short-lived cookie, so /api/register only accepts
 * a code from a flow this browser started. Without it, someone could send a
 * signed-in user to /api/register with their own code and link their Discord
 * to that user's account.
 */
export async function GET() {
	const invite = process.env.NEXT_PUBLIC_INVITE_LINK
	if (!invite) return NextResponse.redirect(new URL("/", process.env.NEXT_PUBLIC_URL))
	const state = randomBytes(24).toString("base64url")
	const url = new URL(invite)
	url.searchParams.set("state", state)
	const res = NextResponse.redirect(url)
	res.cookies.set(OAUTH_STATE_COOKIE, state, {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "lax",
		path: "/api/register",
		maxAge: 600,
	})
	return res
}
