import { apiFetch } from "./client"

/**
 * How the main bot and its helpers show in Discord, as amhra's
 * /api/admin/botProfile serves it. Web admins with the "Bot profile" flag.
 */

export const PRESENCE_STATUSES = ["online", "idle", "dnd", "invisible"] as const
export type PresenceStatus = (typeof PRESENCE_STATUSES)[number]

export const ACTIVITY_KINDS = ["playing", "listening", "watching", "competing", "streaming", "custom"] as const
export type ActivityKind = (typeof ACTIVITY_KINDS)[number]

export interface Presence {
	status: PresenceStatus
	activity: { kind: ActivityKind; text: string; url?: string } | null
}

export interface BotProfileHelper {
	id: string
	label: string | null
	enabled: boolean
	state: "connecting" | "online" | "failed" | "offline"
	userId: string | null
	username: string | null
	avatarUrl: string | null
	/** Missing from bots older than helper banners */
	bannerUrl?: string | null
	/** "About me"; empty when it has none, null when Discord did not say, missing from bots older than it */
	description?: string | null
	/** Its own status; null means it shows the one for every helper */
	presence: Presence | null
}

export interface BotProfileReply {
	main: {
		userId: string | null
		username: string | null
		avatarUrl: string | null
		bannerUrl: string | null
		description?: string | null
		presence: Presence | null
	}
	/** The status every helper shows unless it has its own */
	helpersPresence: Presence | null
	helpers: BotProfileHelper[]
}

/** "main", "helpers" (every helper), or one helper's id */
export type PresenceTarget = string

export class BotProfileUnsupported extends Error {
	constructor(readonly reason: "old-bot" | "forbidden") {
		super(reason)
	}
}

export async function getBotProfile(): Promise<BotProfileReply> {
	const res = await apiFetch("/api/admin/botProfile")
	if (res.status === 404) throw new BotProfileUnsupported("old-bot")
	if (res.status === 403) throw new BotProfileUnsupported("forbidden")
	if (!res.ok) throw new Error(`botProfile ${res.status}`)
	return res.json()
}

/** What went wrong saving, for the page to say */
export interface SaveError {
	error: "bad-request" | "rate-limited" | "discord-refused" | "not-found" | "maybe-applied" | "main-picture-failed" | "failed"
	/** Discord's own words, when it refused */
	message?: string
	/** Seconds to wait, when rate limited */
	retryAfter?: number | null
}

async function saveError(res: Response): Promise<SaveError> {
	if (res.status === 404) return { error: "not-found" }
	const body: Partial<SaveError> | null = await res.json().catch(() => null)
	if (body?.error === "rate-limited" || body?.error === "discord-refused") {
		return { error: body.error, message: body.message, retryAfter: body.retryAfter ?? null }
	}
	// Discord timed out: the change may still have gone through
	if (body?.error === "maybe-applied" || res.status === 504) return { error: "maybe-applied" }
	if (body?.error === "main-picture-failed") return { error: "main-picture-failed" }
	if (res.status === 400) return { error: "bad-request" }
	return { error: "failed" }
}

/** Null presence goes back to the default (online, or the shared one for a helper) */
export async function savePresence(target: PresenceTarget, presence: Presence | null): Promise<SaveError | null> {
	const res = await apiFetch("/api/admin/botProfile/presence", { method: "POST", body: { target, presence } })
	return res.ok ? null : saveError(res)
}

export interface ProfileChange {
	username?: string
	/** A data URL, null for Discord's default, or "main" to copy the main bot's (helpers only) */
	avatar?: string | null
	banner?: string | null
	/** Goes by itself, without the others */
	description?: string
}

export async function saveProfile(target: PresenceTarget, change: ProfileChange): Promise<SaveError | null> {
	const res = await apiFetch("/api/admin/botProfile/profile", { method: "POST", body: { target, ...change } })
	return res.ok ? null : saveError(res)
}

/** The 12 ready-made helper avatars, in public/helper-avatars */
export const PRESET_AVATARS = [
	"01-midnight",
	"02-plum",
	"03-forest",
	"04-slate",
	"05-wine",
	"06-teal",
	"07-cocoa",
	"08-rust",
	"09-moss",
	"10-ocean",
	"11-rose",
	"12-graphite",
].map(name => ({ name, src: `/helper-avatars/${name}.png` }))

const MAX_SIDE = 1024
/** Discord refuses pictures over 10 MiB */
const MAX_BYTES = 10 * 1024 * 1024

function readAsDataUrl(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => resolve(String(reader.result))
		reader.onerror = () => reject(reader.error)
		reader.readAsDataURL(blob)
	})
}

/**
 * Whether a WebP holds an animation: a VP8X header with the animation flag
 * (bit 1 of the byte after the chunk size).
 */
async function isAnimatedWebp(blob: Blob): Promise<boolean> {
	const head = new Uint8Array(await blob.slice(0, 21).arrayBuffer())
	const text = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to))
	return (
		head.length === 21 &&
		text(0, 4) === "RIFF" &&
		text(8, 12) === "WEBP" &&
		text(12, 16) === "VP8X" &&
		(head[20] & 0x02) !== 0
	)
}

export interface PreparedImage {
	dataUrl: string
	/** An animated WebP was redrawn as a still PNG, so the page can say so */
	animationDropped: boolean
}

/**
 * A picked file or preset as a data URL Discord takes. Still pictures are
 * shrunk to at most 1024 px on the long side; a GIF is sent as it is, so it
 * stays animated. A WebP is always redrawn as a PNG, so an animated one
 * becomes its first frame, and animationDropped says so.
 */
export async function imageDataUrl(blob: Blob): Promise<PreparedImage> {
	if (!/^image\/(png|jpeg|gif|webp)$/.test(blob.type)) throw new Error("not-an-image")
	if (blob.type === "image/gif") {
		if (blob.size > MAX_BYTES) throw new Error("too-big")
		return { dataUrl: await readAsDataUrl(blob), animationDropped: false }
	}
	const animationDropped = blob.type === "image/webp" && (await isAnimatedWebp(blob))
	const bitmap = await createImageBitmap(blob)
	const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
	if (scale === 1 && blob.type !== "image/webp" && blob.size <= MAX_BYTES) {
		bitmap.close()
		return { dataUrl: await readAsDataUrl(blob), animationDropped }
	}
	const canvas = document.createElement("canvas")
	canvas.width = Math.round(bitmap.width * scale)
	canvas.height = Math.round(bitmap.height * scale)
	canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
	bitmap.close()
	return { dataUrl: canvas.toDataURL("image/png"), animationDropped }
}

/** A banner in one colour, "#rrggbb", as wide as Discord shows it */
export function plainBanner(color: string): string {
	const canvas = document.createElement("canvas")
	canvas.width = 680
	canvas.height = 240
	const draw = canvas.getContext("2d")
	if (draw) {
		draw.fillStyle = color
		draw.fillRect(0, 0, canvas.width, canvas.height)
	}
	return canvas.toDataURL("image/png")
}
