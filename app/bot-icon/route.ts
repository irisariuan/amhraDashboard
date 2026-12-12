import { readFile } from "node:fs/promises"
import path from "node:path"
import { botFetch } from "@/lib/server/bot"

// The dashboard's logo and tab icon: the bot's current Discord profile
// picture, so changing the bot's avatar changes the dashboard too. Served from
// this origin for every visitor, signed in or not. If the bot or Discord can't
// be reached, the bundled Amhra icon is served instead.

const FRESH_MS = 60 * 60 * 1000
const RETRY_MS = 5 * 60 * 1000
const TIMEOUT_MS = 3000

interface Picture {
	bytes: Uint8Array<ArrayBuffer>
	type: string
}

let cached: { picture: Picture | null; until: number } | null = null
let pending: Promise<Picture | null> | null = null

async function fetchAvatar(): Promise<Picture | null> {
	try {
		const res = await botFetch("/bot/avatar", {
			signal: AbortSignal.timeout(TIMEOUT_MS),
		})
		if (!res.ok) return null
		const { avatarUrl } = (await res.json()) as { avatarUrl?: unknown }
		if (typeof avatarUrl !== "string") return null
		const url = new URL(avatarUrl)
		// Only ever fetch from Discord's own image host
		if (url.protocol !== "https:" || url.hostname !== "cdn.discordapp.com")
			return null
		const image = await fetch(url, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
			cache: "no-store",
		})
		const type = image.headers.get("content-type") ?? ""
		if (!image.ok || !type.startsWith("image/")) return null
		return { bytes: new Uint8Array(await image.arrayBuffer()), type }
	} catch {
		return null
	}
}

async function avatar(): Promise<Picture | null> {
	if (cached && cached.until > Date.now()) return cached.picture
	pending ??= fetchAvatar().then((picture) => {
		// A failure is retried sooner, a stale picture is kept meanwhile
		const keep = picture ?? cached?.picture ?? null
		cached = { picture: keep, until: Date.now() + (picture ? FRESH_MS : RETRY_MS) }
		pending = null
		return keep
	})
	return pending
}

let fallback: Picture | null = null

async function bundledIcon(): Promise<Picture> {
	fallback ??= {
		bytes: new Uint8Array(
			await readFile(path.join(process.cwd(), "public", "amhra-icon.png")),
		),
		type: "image/png",
	}
	return fallback
}

export async function GET() {
	const live = await avatar()
	const picture = live ?? (await bundledIcon())
	return new Response(picture.bytes, {
		headers: {
			"content-type": picture.type,
			// The fallback is only cached briefly, so the real picture shows
			// up soon after the bot comes back
			"cache-control": live
				? "public, max-age=3600, stale-while-revalidate=86400"
				: "public, max-age=300",
		},
	})
}
