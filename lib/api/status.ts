import { apiFetch } from "./client"

/**
 * The admin overview, as GET /api/admin/status serves it (amhra
 * lib/server/status.ts). Fields a bot too old to send are optional in spirit:
 * the overview treats a missing endpoint as "not supported" rather than down.
 */

export type HoldReason = "playing" | "listening" | "scheduled"

export interface ServerStatus {
	id: string
	name: string
	iconUrl: string | null
	members: number | null
	voiceChannel: string | null
	listeners: number | null
	playing: boolean
	paused: boolean
	nowPlaying: string | null
	/** That song's link; absent on older bots */
	nowPlayingUrl?: string | null
	queued: number
	queues: number
	scheduled: boolean
	hold: HoldReason | null
	onOldVoiceBuild: boolean
}

export interface PendingRelease {
	sha: string
	subject: string
	builtAt: string
	tag?: string
	manualReason?: string
}

export interface RepeatingWindow {
	time: string
	timezone?: string
	days?: number[]
	minutes: number
	announceMinutes?: number
	onlyWithUpdate?: boolean
}

export interface BotStatus {
	generatedAt: string
	bot: {
		tag: string | null
		avatarUrl: string | null
		startedAt: string
		uptimeMs: number
		version: {
			sha: string | null
			appliedAt: string | null
			previous: string | null
			nativeSha: string | null
			/** Set when the source was pulled by hand past `sha`, whose built code still runs (newer bots only). */
			handPulled?: HandPulled | null
		}
		/** The release (`build-N`) of each commit named here (newer bots only). */
		builds?: Record<string, string>
		runtime: string
		platform: string
		memory: { rssBytes: number; heapUsedBytes: number }
		discordPingMs: number | null
		supervised: boolean
		autoUpgrade: boolean
	}
	voice: {
		/** Why the bot can't play: its voice programs are not there, or don't stay up. Absent on older bots */
		problem?: "missing" | "failing" | null
		sidecarRunning: boolean
		voiceSessions: number
	}
	cache: { bytes: number | null; maxBytes: number | null }
	servers: ServerStatus[]
	activity: {
		servers: number
		inVoice: number
		playing: number
		listeners: number
		queued: number
		scheduled: number
	}
	upgrade: {
		pending: PendingRelease | null
		holds: Record<HoldReason, number>
		automatic: boolean
		/** Applying `pending` now restarts nothing and cuts nobody off (newer bots only). */
		withoutRestart?: boolean
		staging: { sha: string; startedAt: string } | null
		failed: { sha: string; failedAt: string; step: string } | null
		nativeStaged: { sha: string } | null
		serversOnOldVoiceBuild: number
	}
	maintenance: {
		next: {
			start: string
			end: string
			kind: "once" | "repeating"
			reason: string | null
			willSkip: boolean
			/** The window has begun (newer bots only). */
			underway?: boolean
		} | null
		repeating: RepeatingWindow | null
		oneOff: { start: string; minutes: number; reason?: string } | null
		offlineUntil: string | null
		available: boolean
	}
	logs: { errors24h: number; warnings24h: number }
}

/** Thrown when the bot predates /api/admin/status. */
export class StatusUnsupported extends Error {}

export async function getStatus(): Promise<BotStatus> {
	const res = await apiFetch("/api/admin/status")
	if (res.status === 404) throw new StatusUnsupported("not supported")
	if (!res.ok) throw new Error(`status ${res.status}`)
	return res.json()
}

export type MaintenanceResult = "ok" | "not-supervised" | "failed"

export async function scheduleMaintenance(body: {
	inMinutes: number
	minutes: number
	reason?: string
}): Promise<MaintenanceResult> {
	const res = await apiFetch("/api/admin/maintenance", { method: "POST", body })
	if (res.ok) return "ok"
	if (res.status === 409) return "not-supervised"
	return "failed"
}

export type UpdateActionResult = "ok" | "applied" | "needs-restart" | "nothing-staged" | "not-supervised" | "failed" | "unanswered"

/**
 * POST /api/action for applyUpdate or restart, with the bot's reason when it
 * refuses. "applied" means the update is in and the bot never stopped. With
 * `onlyWithoutRestart` the bot refuses an update that turns out to need a
 * restart, for when the person was told nobody would be cut off.
 */
export async function updateAction(
	action: "applyUpdate" | "restart",
	onlyWithoutRestart = false,
): Promise<UpdateActionResult> {
	const res = await apiFetch("/api/action", {
		method: "POST",
		body: onlyWithoutRestart ? { action, onlyWithoutRestart } : { action },
	})
	const body: { error?: string; restarting?: boolean } | null = await res.json().catch(() => null)
	if (res.ok) return body?.restarting === false ? "applied" : "ok"
	if (body?.error === "needs-restart" || body?.error === "nothing-staged" || body?.error === "not-supervised") return body.error
	// Without a clear no, it may have gone through
	return res.status < 500 ? "failed" : "unanswered"
}

export async function cancelMaintenance(): Promise<boolean> {
	const res = await apiFetch("/api/admin/maintenance", { method: "DELETE" })
	return res.ok
}

/** The live checkout was pulled by hand past the build that runs. */
export type HandPulled = { sha: string; builtFrom: string | null; note: string }
