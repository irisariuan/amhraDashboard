import { apiFetch } from "./client"
import { HelpersUnsupported } from "./helpers"

/**
 * The proxies YouTube downloads go through, as GET /api/admin/proxies serves
 * them (amhra), for the same admins as the helper bots. They are tried in
 * order. Logins go in, never come out.
 */
export interface Proxy {
	id: string
	label: string | null
	enabled: boolean
	/** `direct` is the bot's own address; `unreadable` was stored with another key */
	kind: "proxy" | "direct" | "unreadable"
	/** Type, host and port, without the login */
	address: string | null
	login: boolean
}

export interface ProxiesReply {
	/** HELPER_TOKEN_KEY is set in the bot's .env; without it no address can be stored */
	keySet: boolean
	/** How many YOUTUBE_PROXIES in the bot's .env lists, used while there are none here */
	fromEnv: number
	max: number
	proxies: Proxy[]
}

export interface ProxyTest {
	ok: boolean
	problem?: "unreachable" | "refused" | "timeout" | "failed"
	/** yt-dlp's own words, in English */
	detail?: string
	elapsedMs: number
}

const PATH = "/api/admin/proxies"
const pathOf = (id: string) => `${PATH}/${encodeURIComponent(id)}`

/** Throws {@link HelpersUnsupported} as the helper bots do */
export async function getProxies(): Promise<ProxiesReply> {
	const res = await apiFetch(PATH)
	if (res.status === 404) throw new HelpersUnsupported("old-bot")
	if (res.status === 403) throw new HelpersUnsupported("forbidden")
	if (!res.ok) throw new Error(`proxies ${res.status}`)
	return res.json()
}

const ADD_ERRORS = ["not-a-proxy", "already-added", "full", "no-key"] as const
export type AddProxyError = (typeof ADD_ERRORS)[number] | "failed"

/** `address` may be `direct`, the bot's own. Null once it is added */
export async function addProxy(address: string, label = ""): Promise<AddProxyError | null> {
	const res = await apiFetch(PATH, {
		method: "POST",
		body: { address, ...(label.trim() ? { label: label.trim() } : {}) },
	})
	if (res.ok) return null
	const { error } = (await res.json().catch(() => ({}))) as { error?: string }
	return ADD_ERRORS.find(known => known === error) ?? "failed"
}

export async function removeProxy(id: string): Promise<boolean> {
	return (await apiFetch(pathOf(id), { method: "DELETE" })).ok
}

export async function setProxyEnabled(id: string, enabled: boolean): Promise<boolean> {
	return (await apiFetch(pathOf(id), { method: "POST", body: { enabled } })).ok
}

export async function orderProxies(ids: string[]): Promise<boolean> {
	return (await apiFetch(`${PATH}/order`, { method: "POST", body: { ids } })).ok
}

/** Asks YouTube for a song through it, which can take most of a minute. Null when the bot did not answer */
export async function testProxy(id: string): Promise<ProxyTest | null> {
	const res = await apiFetch(`${pathOf(id)}/test`, { method: "POST" })
	return res.ok ? res.json() : null
}
