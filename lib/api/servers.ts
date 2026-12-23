import { apiFetch } from "./client"
import type { ChannelCategory } from "./join"

/**
 * Server settings and who may change them, as amhra's lib/server/serverRoutes.ts
 * serves them. Three kinds of people reach these: web admins (every server,
 * joined or not, and the every-server level), a server's administrators, and
 * members whose roles were given flags.
 */

/** A server id, or "global" for the level that applies to every server */
export type ServerId = string

export interface ManagedServer {
	id: string
	name: string | null
	/** False for a server set up ahead of the bot joining, or after it left */
	joined: boolean
}

export interface ManagedServers {
	/** May change every server and the every-server level */
	webAdmin: boolean
	content: ManagedServer[]
}

/** Thrown when the bot predates server settings */
export class ServersUnsupported extends Error {}

export async function getManagedServers(): Promise<ManagedServers> {
	const res = await apiFetch("/api/servers")
	if (res.status === 404) throw new ServersUnsupported("not supported")
	if (!res.ok) throw new Error(`servers ${res.status}`)
	return res.json()
}

/** A list is a "textChannels" or "channel" setting's channel ids, or what is picked of a "choices" one */
export type ServerSettingValue = boolean | number | string | string[]

export interface ServerSettingEntry {
	key: string
	chunk: string
	/**
	 * "textChannel" is one text channel's id, "textChannels" a list of them (moderation);
	 * "channel" is a list of the server's voice channels, by id, up to `max` (24/7 mode).
	 * From a bot with a single 24/7 channel it is one id, and `max` is null.
	 * "choices" is a list of any of the `options`, none included. Newer bots only.
	 */
	type: "boolean" | "integer" | "number" | "enum" | "textChannel" | "textChannels" | "channel" | "choices"
	label: string
	description: string
	min: number | null
	max: number | null
	options: string[] | null
	/** The options of a "choices" setting in English words. Newer bots only. */
	optionLabels?: Record<string, string> | null
	/** Why it cannot work on this bot as things stand: a code and its English. Older bots send none */
	note?: { code: string; text: string } | null
	/** What this level chose; null when it chose nothing */
	value: ServerSettingValue | null
	/** What applies while this level chooses nothing, and where that comes from */
	inherited: ServerSettingValue | null
	inheritedFrom: "global" | "default"
	effective: ServerSettingValue | null
	/** Locked by a web admin: for every server, or for this one */
	locked: "global" | "server" | null
	editable: boolean
}

/** A channel to pick from, under its category in Discord. Older bots name no category */
export interface GuildChannel {
	id: string
	name: string
	category?: ChannelCategory | null
}

export interface ServerSettingsView {
	id: ServerId
	scope: "global" | "server"
	name: string | null
	joined: boolean
	actor: { webAdmin: boolean; admin: boolean; flags: string[] }
	canManageRoles: boolean
	canLock: boolean
	chunks: { id: string; label: string; description: string; editable: boolean }[]
	settings: ServerSettingEntry[]
	/** The settings this level locks itself, including any also locked for all servers (missing on older bots) */
	serverLocked?: string[]
	/** Role id to the flags its members hold */
	roles: Record<string, string[]>
	roleFlags: string[]
	guildRoles: { id: string; name: string; color: string }[]
	/** The server's text channels that this person may pick, for channel settings (newer bots) */
	guildChannels?: GuildChannel[]
	/** The server's voice channels, for settings that pick one (missing on older bots) */
	voiceChannels?: GuildChannel[]
}

export async function getServerSettings(id: ServerId): Promise<ServerSettingsView> {
	const res = await apiFetch(`/api/servers/${id}/settings`)
	if (!res.ok) throw new Error(`server settings ${res.status}`)
	return res.json()
}

export interface ServerSettingsPatch {
	values?: Record<string, ServerSettingValue>
	/** Settings to hand back to the level above */
	$unset?: string[]
	/** The whole new role table */
	roles?: Record<string, string[]>
	/** Only the roles that changed, each with its whole new list of flags; an empty list takes the role out (newer bots) */
	rolePatch?: Record<string, string[]>
	/** The whole new list of locked settings */
	locked?: string[]
}

/** Saves a change; the bot's reason when it refuses. */
export async function saveServerSettings(
	id: ServerId,
	patch: ServerSettingsPatch,
): Promise<{ view: ServerSettingsView } | { error: string }> {
	const res = await apiFetch(`/api/servers/${id}/settings`, { method: "POST", body: patch })
	if (res.ok) return { view: await res.json() }
	const body: { error?: string } | null = await res.json().catch(() => null)
	return { error: body?.error ?? `Could not save (${res.status})` }
}

/** The pieces of web admin, as the bot names them */
export type AdminFlag = "globalSettings" | "servers" | "logs" | "operate" | "manageAdmins" | "botProfile" | "aiReview" | "tickets"

export interface WebAccount {
	id: string
	displayName: string | null
	discordUsername: string | null
	createdAt: string
	flags: AdminFlag[]
	/** The account asking, whose flags it may not change */
	self: boolean
}

export async function getWebAccounts(): Promise<{ flags: AdminFlag[]; content: WebAccount[] }> {
	const res = await apiFetch("/api/admin/accounts")
	if (!res.ok) throw new Error(`accounts ${res.status}`)
	return res.json()
}

export async function saveAdminFlags(id: string, flags: AdminFlag[]): Promise<AdminFlag[] | null> {
	const res = await apiFetch(`/api/admin/accounts/${id}/flags`, {
		method: "POST",
		body: { flags },
	})
	if (!res.ok) return null
	return (await res.json()).flags
}
