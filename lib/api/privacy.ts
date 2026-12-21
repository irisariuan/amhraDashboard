import { apiFetch } from "./client"

/** What the bot may keep about the signed-in person's linked Discord user. */
export type PrivacyOption =
	| "voiceCommands"
	| "listenHistory"
	| "usageHistory"
	| "wakeClips"
	| "transcriptLogs"
	| "voiceMemory"
	| "chatContext"

export type ForgetTarget = "listenHistory" | "usageHistory" | "wakeClips" | "all"

export interface PrivacyReport {
	choices: Record<PrivacyOption, boolean>
	/** The choices they made; the rest follow the default. Missing on older bots. */
	chosen?: PrivacyOption[]
	defaults?: Record<PrivacyOption, boolean>
	/** Whether they agreed to the bot's terms; voice commands are off until they do. Missing on older bots. */
	agreed?: boolean
	/** Whether the bot's owner uses each at all; off means the choice does nothing. */
	available: Record<PrivacyOption, boolean>
	stored: { listens: number; uses: number; clips: number }
	topCommands: { name: string; count: number }[]
	/** Days a voice clip is kept; 0 for always. */
	clipKeepDays: number
	deleted?: { listens: number; uses: number; clips: number }
}

/** The report, "unlinked" when no Discord account is linked, or null on failure. */
export async function getPrivacy(): Promise<PrivacyReport | "unlinked" | null> {
	const res = await apiFetch("/api/privacy")
	if (res.status === 409) return "unlinked"
	if (!res.ok) return null
	return res.json()
}

export async function savePrivacy(
	patch: Partial<Record<PrivacyOption, boolean>> & { $unset?: PrivacyOption[] },
): Promise<PrivacyReport | null> {
	const res = await apiFetch("/api/privacy", { method: "POST", body: patch })
	return res.ok ? res.json() : null
}

export async function forgetPrivacy(what: ForgetTarget): Promise<PrivacyReport | null> {
	const res = await apiFetch("/api/privacy/forget", { method: "POST", body: { what } })
	return res.ok ? res.json() : null
}

/** Everything the bot keeps, as a JSON file the browser downloads. */
export async function downloadPrivacyExport(): Promise<boolean> {
	const res = await apiFetch("/api/privacy/export")
	if (!res.ok) return false
	const data = await res.json()
	const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
	const url = URL.createObjectURL(blob)
	const link = document.createElement("a")
	link.href = url
	link.download = `amhra-data-${data.userId ?? "export"}.json`
	link.click()
	URL.revokeObjectURL(url)
	return true
}
