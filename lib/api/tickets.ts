import { apiFetch } from "./client"

// Help tickets: see the bot's docs/ACCOUNTS.md, "Help tickets".

export const TICKET_CATEGORIES = ["help", "bug", "privacy", "other"] as const
export type TicketCategory = (typeof TICKET_CATEGORIES)[number]
export type TicketStatus = "open" | "answered" | "closed"

export const SUBJECT_MAX = 120
export const BODY_MAX = 4000

export interface TicketSummary {
	id: string
	accountId: string
	displayName: string | null
	/** Staff lists only */
	discordId?: string | null
	discordName?: string | null
	category: TicketCategory
	subject: string
	status: TicketStatus
	createdAt: number
	updatedAt: number
	closedAt: number | null
	messageCount: number
	lastFrom: "user" | "staff"
	preview: string
}

export interface TicketMessage {
	id: string
	from: "user" | "staff"
	/** The writer's dashboard name; the team's names are shown to the team only */
	authorName: string | null
	/** Staff view only */
	accountId?: string
	body: string
	at: number
}

export interface Ticket extends Omit<TicketSummary, "messageCount" | "lastFrom" | "preview"> {
	messages: TicketMessage[]
	/** How this account sees it: as the one who opened it, or as the team */
	view: "owner" | "staff"
}

export interface MyTickets {
	tickets: TicketSummary[]
	/** Holds the Tickets flag: may see and answer everyone's */
	staff: boolean
	/** Tickets waiting on the team; null unless staff */
	waiting: number | null
}

/** Why the bot refused, for a message: a limit, or "failed" for anything else. */
export type TicketRefusal = "too-many-open" | "too-many-today" | "too-many-messages" | "too-many-messages-today" | "failed"

const LIMITS: readonly string[] = ["too-many-open", "too-many-today", "too-many-messages", "too-many-messages-today"]

async function refusal(res: Response): Promise<TicketRefusal> {
	const body = await res.json().catch(() => null)
	const error = body?.error
	return typeof error === "string" && LIMITS.includes(error) ? (error as TicketRefusal) : "failed"
}

/** Their own tickets, or null when the bot can't say (old bot, offline). */
export async function getMyTickets(): Promise<MyTickets | null> {
	const res = await apiFetch("/api/tickets")
	return res.ok ? res.json() : null
}

export async function getAllTickets(status: TicketStatus | null): Promise<{ tickets: TicketSummary[]; waiting: number } | null> {
	const res = await apiFetch(`/api/admin/tickets${status ? `?status=${status}` : ""}`)
	return res.ok ? res.json() : null
}

export async function getTicket(id: string): Promise<Ticket | null> {
	const res = await apiFetch(`/api/tickets/${encodeURIComponent(id)}`)
	return res.ok ? res.json() : null
}

export async function openTicket(input: {
	category: TicketCategory
	subject: string
	body: string
}): Promise<Ticket | TicketRefusal> {
	const res = await apiFetch("/api/tickets", { method: "POST", body: input })
	return res.ok ? res.json() : refusal(res)
}

export async function replyToTicket(id: string, body: string): Promise<Ticket | TicketRefusal> {
	const res = await apiFetch(`/api/tickets/${encodeURIComponent(id)}/reply`, { method: "POST", body: { body } })
	return res.ok ? res.json() : refusal(res)
}

export async function setTicketStatus(id: string, status: "open" | "closed"): Promise<Ticket | TicketRefusal> {
	const res = await apiFetch(`/api/tickets/${encodeURIComponent(id)}/status`, { method: "POST", body: { status } })
	return res.ok ? res.json() : refusal(res)
}
