/**
 * The dashboard's languages: the same four the bot speaks (amhra
 * data/lang/*.json), keyed the same way so the account's saved bot
 * language (`/api/setting` → `language`) picks the dashboard's too.
 */
export const LANGS = ["en", "ja", "ko", "zhTw"] as const
export type Lang = (typeof LANGS)[number]

export const DEFAULT_LANG: Lang = "en"

/** Each language named in itself, for pickers. */
export const LANG_NAMES: Record<Lang, string> = {
	en: "English",
	ja: "日本語",
	ko: "한국어",
	zhTw: "繁體中文",
}

/** BCP 47 tag for `<html lang>` and Intl formatters. */
export const LANG_TAGS: Record<Lang, string> = {
	en: "en",
	ja: "ja",
	ko: "ko",
	zhTw: "zh-TW",
}

/**
 * Remembers the language between visits and lets the server render the first
 * paint in it. Not a secret and not httpOnly: the client writes it.
 */
export const LANG_COOKIE = "amhra-lang"

export function isLang(value: unknown): value is Lang {
	return typeof value === "string" && (LANGS as readonly string[]).includes(value)
}

/**
 * The best of our languages for a list of BCP 47 tags (browser or
 * Accept-Language order). Any Chinese maps to 繁體中文, the only Chinese we
 * have; anything unknown falls through to English.
 */
export function matchLang(tags: readonly string[]): Lang {
	for (const raw of tags) {
		const tag = raw.trim().toLowerCase()
		if (!tag) continue
		if (tag.startsWith("ja")) return "ja"
		if (tag.startsWith("ko")) return "ko"
		if (tag.startsWith("zh")) return "zhTw"
		if (tag.startsWith("en")) return "en"
	}
	return DEFAULT_LANG
}

/** Parses an Accept-Language header into tags, highest weight first. */
export function parseAcceptLanguage(header: string | null | undefined): string[] {
	if (!header) return []
	return header
		.split(",")
		.map((part, i) => {
			const [tag, ...params] = part.trim().split(";")
			const q = params.map(p => p.trim()).find(p => p.startsWith("q="))
			const weight = q ? Number.parseFloat(q.slice(2)) : 1
			return { tag: tag ?? "", weight: Number.isFinite(weight) ? weight : 0, i }
		})
		.filter(x => x.tag && x.weight > 0)
		.sort((a, b) => b.weight - a.weight || a.i - b.i)
		.map(x => x.tag)
}
