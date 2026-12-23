import { apiFetch } from "./client"
import type { CommandGroup } from "./commands"
import type { ServerId } from "./servers"
import { FeatureUnsupported } from "./songRules"

/**
 * Member blocks and the moderation log, as amhra's
 * lib/server/moderationRoutes.ts serves them (docs/MODERATION.md in amhra).
 */

export interface MemberBlock {
	id: string
	userId: string
	/** The commands and "group:<id>"s they can't use; without it, nothing of the bot */
	commands?: string[]
	/** Their Discord name when blocked */
	name?: string
	/** Epoch ms it ends; null for good */
	until: number | null
	reason?: string
	by: string
	createdAt: number
}

export interface BlocksView {
	id: ServerId
	canEdit: boolean
	/** May block from the whole bot, and lift such blocks. Older bots, with no other kind, leave this out */
	canBlockAll?: boolean
	/** The commands someone can be blocked from (newer bots) */
	groups?: CommandGroup[]
	max: number
	blocks: MemberBlock[]
	/** Blocks on the whole bot, shown read-only on a server's page */
	global: MemberBlock[]
}

export type LogKind =
	| "ban_added"
	| "ban_changed"
	| "ban_lifted"
	| "song_banned"
	| "ai_refused"
	| "review_allowed"
	| "review_blocked"
	| "review_cleared"
	| "review_stopped"
	| "play_limited"
	| "too_long"
	| "age_restricted"
	| "queue_limited"
	| "blocked"
	| "unblocked"
	| "block_refused"
	| "commands_off"
	| "commands_on"
	| "skipped"
	| "vote_skipped"
	| "stopped"
	| "volume_capped"

export interface LogEntry {
	id: string
	at: number
	kind: LogKind
	userId?: string
	by?: string
	/** A dashboard account with no name that did it, by the start of its id */
	account?: string
	/** For a block: when it ends, in epoch ms; null for never */
	until?: number | null
	/** For a banned song: whether the ban was the server's or every server's */
	scope?: "server" | "global"
	title?: string
	url?: string
	/** In no language: a reason, a pattern, a vote count */
	detail?: string
}

export interface ModLogView {
	id: ServerId
	kinds: LogKind[]
	/** Newest first */
	entries: LogEntry[]
	/** Display names for the members the entries name, where the bot knows them */
	names: Record<string, string>
}

export interface MemberHit {
	id: string
	name: string
	username: string
	avatar: string
}

async function read<T>(res: Response, what: string): Promise<T> {
	if (res.status === 404) throw new FeatureUnsupported(what)
	if (!res.ok) throw new Error(`${what} ${res.status}`)
	return res.json()
}

async function result<T>(res: Response): Promise<{ view: T } | { error: string }> {
	if (res.ok) return { view: await res.json() }
	const body: { error?: string } | null = await res.json().catch(() => null)
	return { error: body?.error ?? `${res.status}` }
}

export async function getBlocks(id: ServerId): Promise<BlocksView> {
	return read(await apiFetch(`/api/servers/${id}/blocks`), "blocks")
}

export async function addBlock(id: ServerId, block: { userId: string; until: number | null; reason?: string | null; commands?: string[] }) {
	return result<BlocksView>(await apiFetch(`/api/servers/${id}/blocks`, { method: "POST", body: block }))
}

export async function removeBlock(id: ServerId, blockId: string) {
	return result<BlocksView>(
		await apiFetch(`/api/servers/${id}/blocks/${encodeURIComponent(blockId)}`, { method: "DELETE" }),
	)
}

export async function getModLog(id: ServerId): Promise<ModLogView> {
	return read(await apiFetch(`/api/servers/${id}/modlog`), "modlog")
}

export async function searchMembers(id: ServerId, query: string): Promise<MemberHit[]> {
	const res = await apiFetch(`/api/servers/${id}/members?q=${encodeURIComponent(query)}`)
	if (!res.ok) return []
	return (await res.json()).members ?? []
}
