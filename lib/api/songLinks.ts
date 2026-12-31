import { apiFetch } from "./client"
import type { MessageKey } from "@/lib/i18n/translate"

/**
 * Which song of MusicBrainz a video is linked to by hand (amhra lib/server/songLinkRoutes.ts): each person links it
 * for themselves, the most popular one is what others get, and an admin's counts for everyone.
 */

export interface LinkSong {
	/** Its id on MusicBrainz */
	recording: string
	title: string
	artist: string
	album: string | null
	year: number | null
	/** For /api/cover/<id>, which may have none */
	coverId: string | null
	url: string
}

export interface LinkOption extends LinkSong {
	/** How many people linked the video to it, and said that it is wrong */
	picks: number
	reports: number
	/** The bot found it by itself */
	auto: boolean
	recommended: boolean
}

export interface SongLinks {
	video: { id: string; title: string; channel: string | null }
	/** False when the bot's owner turned MusicBrainz off */
	canSearch: boolean
	/** Whose Discord user is not known can keep no link */
	canLink: boolean
	/** May set it for everyone */
	canSet: boolean
	song: LinkSong | null
	/** Whose choice that is. Null when nobody chose and nothing was found */
	by: "admin" | "you" | "people" | "auto" | null
	mine: string | null
	reported: string[]
	/** An admin chose for everyone */
	set: boolean
	/** The most popular first */
	options: LinkOption[]
	guess: { title: string; artist: string }
}

/** One that somebody linked or reported */
export interface LinkedVideo {
	videoId: string
	title: string
	song: LinkSong | null
	byAdmin: boolean
	picks: number
	reports: number
	at: number
}

const ERRORS = {
	"discord-not-linked": "songLink.error.noDiscord",
	"set-by-admin": "songLink.error.admin",
	"unknown-video": "songLink.error.video",
	"unknown-song": "songLink.error.song",
	unreachable: "songLink.error.unreachable",
	off: "songLink.error.off",
	"too-soon": "songLink.error.tooSoon",
	full: "songLink.error.full",
} satisfies Record<string, MessageKey>

/** Why it did not work, as words to show */
export class LinkError extends Error {
	constructor(readonly why: MessageKey) {
		super(why)
	}
}

export const whyOf = (error: unknown): MessageKey => (error instanceof LinkError ? error.why : "toast.refused")

async function ask<T>(path: string, body?: unknown): Promise<T> {
	const res = await apiFetch(path, body === undefined ? {} : { method: "POST", body })
	if (res.ok) return res.json()
	const { error } = ((await res.json().catch(() => null)) ?? {}) as { error?: string }
	if (error && error in ERRORS) throw new LinkError(ERRORS[error as keyof typeof ERRORS])
	// A bot from before this has no such address, and says nothing about it
	throw new LinkError(res.status === 404 ? "look.oldBot" : "toast.refused")
}

const pathOf = (videoId: string) => `/api/song-links/${encodeURIComponent(videoId)}`
export const linksKey = (videoId: string) => ["song-links", videoId] as const
export const LINKED_VIDEOS = "/api/admin/song-links"

export const getSongLinks = (videoId: string) => ask<SongLinks>(pathOf(videoId))
export const getLinkedVideos = () => ask<LinkedVideo[]>(LINKED_VIDEOS)
export const searchSongs = (videoId: string, title: string, artist: string) => ask<LinkSong[]>(`${pathOf(videoId)}/search?${new URLSearchParams({ title, artist })}`)
/** For themselves. `pick: null` takes back what they said */
export const saySongLink = (videoId: string, what: { pick: string | null } | { wrong: string }) => ask<SongLinks>(pathOf(videoId), what)
/** For everyone: null for no song at all, undefined to leave it to people again */
export const setSongLink = (videoId: string, pick: string | null | undefined) => ask<SongLinks>(`${pathOf(videoId)}/everyone`, { pick })
