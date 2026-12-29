import { apiFetch } from "./client"

/** The languages the bot's own replies come in. */
export type BotLanguage = "en" | "zhTw" | "ja" | "ko"
/** The languages someone can be heard and answered in by voice. */
export type VoiceLanguage = "en" | "zh" | "yue" | "ja" | "ko"

/**
 * Someone's own settings, as amhra's lib/personalSettings.ts keeps them: one
 * store with what they set in Discord (/transcript, /voicefeedback,
 * /voicelanguage). null means "nothing of its own" (follow the server, their
 * Discord language, or the language they spoke).
 */
export interface PersonalValues {
	startRadio: boolean | null
	startLoop: boolean | null
	startAutoSkip: boolean | null
	language: BotLanguage | null
	showTranscript: boolean
	spokenAnswers: boolean
	voiceLanguages: VoiceLanguage[]
	voiceOutputLanguage: VoiceLanguage | null
}
export type PersonalKey = keyof PersonalValues

export interface AccountSettings {
	accountId: string
	/** Whether a Discord account is linked; nothing can be saved without one. Missing on older bots. */
	linked?: boolean
	/** Each value in effect, chosen or default. Missing on older bots. */
	values?: PersonalValues
	/** The keys they chose; the rest show the "Default" tick. */
	chosen?: PersonalKey[]
	defaults?: PersonalValues
	// The names older bots answer with
	autoSkip?: boolean
	loop?: boolean
	autoSuggest?: boolean
	language?: BotLanguage
}

export type PersonalPatch = { [K in PersonalKey]?: PersonalValues[K] | null } & { $unset?: PersonalKey[] }

export async function getSettings(): Promise<AccountSettings | null> {
	const res = await apiFetch("/api/setting")
	if (!res.ok) return null
	return res.json()
}

/**
 * The settings after the change, "saved" when it was saved but could not be
 * read back, "unlinked" without a linked Discord account, or null on failure.
 */
export async function saveSettings(patch: PersonalPatch): Promise<AccountSettings | "saved" | "unlinked" | null> {
	const res = await apiFetch("/api/setting", { method: "POST", body: patch })
	if (res.status === 409) return "unlinked"
	if (!res.ok) return null
	// Older bots answer a plain "OK": it was saved, so read the settings back.
	// A failed read-back does not undo the save.
	return res.json().catch(() =>
		getSettings()
			.catch(() => null)
			.then(read => read ?? "saved"),
	)
}

export interface GlobalSettings {
	CLIENT_ID: string
	REDIRECT_URI: string
	RATE_LIMIT?: number
	DETAIL_LOGGING?: boolean
	QUEUE_SIZE?: number
	TEST_CLIENT_ID?: string
	PORT?: number
	WEBSITE?: string | null
	HTTPS?: boolean
	USE_YOUTUBE_DL?: boolean
	SEEK?: boolean
	VOLUME_MODIFIER?: number
	AUTO_LEAVE?: number
	AUTO_LEAVE_ALONE?: number
	NORMALIZE_VOLUME?: boolean
	CROSSFADE_IN_MS?: number
	SKIP_FADE_IN_MS?: number
	USE_NATIVE_FETCH?: boolean
	NATIVE_FETCH_BIN?: string
	USE_BROWSER_FETCH?: boolean
	BROWSER_BIN?: string
	USE_RUST_VOICE?: boolean
	NATIVE_VOICE_BIN?: string
	USE_COOKIES?: boolean
	BANNED_IDS?: string[]
	MAX_CACHE_IN_GB?: number
	DIRECT_STREAM_OVER_MB?: number
	MAX_REPLAY_BUFFER_IN_SEC?: number
	MAX_STREAM_BUFFER_IN_MB?: number
	/**
	 * Settings this build of the dashboard does not name. The form is generated
	 * from the bot's schema, so it can legitimately be newer than these types;
	 * unknown keys still round-trip through save.
	 */
	[key: string]: unknown
}

/** Throws if it fails, so that the form keeps what it has, unsaved edits included */
export async function getAdminSettings(): Promise<GlobalSettings> {
	const res = await apiFetch("/api/admin/settings")
	if (!res.ok) throw new Error(`admin settings ${res.status}`)
	return res.json()
}

/** One entry of the settings JSON Schema, as far as the form builder cares. */
export interface SettingProperty {
	type?: "string" | "number" | "integer" | "boolean" | "array"
	description?: string
	items?: { type?: string; enum?: string[] }
	enum?: string[]
	minimum?: number
	maximum?: number
	exclusiveMinimum?: number
	exclusiveMaximum?: number
	/**
	 * What the bot uses while the setting is unset (absent from setting.json).
	 * Only given where the bot knows it.
	 */
	default?: unknown
}

export interface SettingSchema {
	properties: Record<string, SettingProperty>
	required?: string[]
}

/**
 * The schema the bot validates settings against, with secrets removed.
 *
 * The administration form is generated from this, so a setting added to the bot
 * appears here without the dashboard needing a matching release.
 */
export async function getAdminSettingsSchema(): Promise<SettingSchema | null> {
	const res = await apiFetch("/api/admin/settings/schema")
	if (!res.ok) return null
	return res.json()
}

/**
 * Saves the form. `unset` lists settings to return to their defaults: the bot
 * merges what it is sent, so leaving a key out would keep its old value.
 */
export async function saveAdminSettings(
	settings: GlobalSettings,
	unset: string[] = [],
): Promise<GlobalSettings | null> {
	const res = await apiFetch("/api/admin/settings", {
		method: "POST",
		body: unset.length ? { ...settings, $unset: unset } : settings,
	})
	return res.ok ? res.json() : null
}

export interface AdminAction {
	/**
	 * `applyUpdate` puts the staged release in now and `restart` restarts on
	 * the same version. Both need the bot's supervisor.
	 */
	action: "exit" | "reload" | "reloadSetting" | "applyUpdate" | "restart"
}

export async function postAction(action: AdminAction["action"]): Promise<boolean> {
	const res = await apiFetch("/api/action", { method: "POST", body: { action } })
	return res.ok
}
