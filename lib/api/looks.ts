import { apiFetch } from "./client"
import type { SongInfo, TitleFont } from "./types"

/**
 * How the player looks for everyone, as set by hand by web admins with the globalSettings flag: the
 * font of an artist's song titles, an album's colour, and the fonts there are to pick from
 * (amhra lib/server/lookRoutes.ts).
 */

/** A font that an admin added */
export interface AddedFont {
	id: string
	name: string
	version: string
	category: string
	/** Writing systems, as Fontsource names them: "latin", "japanese"... */
	languages: string[]
	weights: number[]
	variable: boolean
	italic: boolean
	bytes: number
	/** What the model is told of it */
	look: string
	/** How many artists have it by hand */
	uses: number
}

/** One that can be added */
export interface FoundFont {
	id: string
	name: string
	category: string
	languages: string[]
	look: string
	/** Only these have a sample */
	google: boolean
	added: boolean
}

export interface Looks {
	/** The bot has a model that can look at logos */
	canChoose: boolean
	maxFonts: number
	maxLook: number
	fonts: AddedFont[]
}

/** One whose looks can be set */
export interface KnownArtist {
	id: string
	name: string
	/** Their font or the colour of an album is set by hand */
	byHand: boolean
}

export interface ArtistLooks {
	id: string
	name: string
	fontByHand: TitleFont | null
	/** Null too while the model has not chosen */
	fontChosen: TitleFont | null
	/** Those known, newest first, each with a song of it. `id` is null for songs on none */
	albums: { id: string | null; videoId: string; song: SongInfo }[]
}

async function get<T>(path: string): Promise<T> {
	const res = await apiFetch(path)
	if (!res.ok) throw new Error(`${path} ${res.status}`)
	return res.json()
}

/** Null from a bot too old to have them */
export async function getLooks(): Promise<Looks | null> {
	const res = await apiFetch("/api/admin/looks")
	if (res.status === 404) return null
	if (!res.ok) throw new Error(`looks ${res.status}`)
	return res.json()
}
/** Those set by hand first, then those heard last */
export const findArtists = (text: string) => get<KnownArtist[]>(`/api/admin/looks/artists?q=${encodeURIComponent(text)}`)
export const getArtistLooks = (id: string) => get<ArtistLooks>(`/api/admin/looks/artist/${id}`)

const post = async (path: string, body: unknown) => !!(await apiFetch(path, { method: "POST", body }).catch(() => null))?.ok

/** With null the model's choice counts again. False when it was not saved */
export const saveFont = (artistId: string, of: string, font: TitleFont | null) =>
	post(`/api/admin/looks/artist/${artistId}`, { of, font: font && { family: font.family, weight: font.weight, slant: font.slant, spacing: font.spacing } })
/** With null the cover's colour counts again. False when it was not saved */
export const saveColour = (albumId: string, of: string, colour: string | null) => post(`/api/admin/looks/album/${albumId}`, { of, colour })
/** Has the model choose again: for an artist, whose font by hand goes, or for all without one by hand */
export const chooseAgain = (artistId?: string) => post("/api/admin/looks/again", { artistId })

const ERRORS = ["unknown", "full", "there", "unreachable", "unusable"] as const
export type FontError = (typeof ERRORS)[number] | "failed"

async function errorOf(res: Response | null): Promise<FontError> {
	const { error } = ((await res?.json().catch(() => null)) ?? {}) as { error?: string }
	return ERRORS.find(known => known === error) ?? "failed"
}

export async function findFonts(text: string, signal?: AbortSignal): Promise<FoundFont[] | FontError> {
	const res = await apiFetch(`/api/admin/fonts/search?q=${encodeURIComponent(text)}`, { signal })
	return res.ok ? res.json() : errorOf(res)
}

export const sampleUrl = (id: string) => `/api/admin/fonts/${encodeURIComponent(id)}/sample`

/** Null once the bot has it */
export async function addFont(id: string): Promise<FontError | null> {
	const res = await apiFetch("/api/admin/fonts", { method: "POST", body: { id } }).catch(() => null)
	return res?.ok ? null : errorOf(res)
}

export const describeFont = (id: string, look: string) => post(`/api/admin/fonts/${encodeURIComponent(id)}`, { look })

export async function removeFont(id: string) {
	return !!(await apiFetch(`/api/admin/fonts/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null))?.ok
}
