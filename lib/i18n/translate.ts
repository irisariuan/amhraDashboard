import { DEFAULT_LANG, type Lang } from "./config"
import { en, type MessageKey, type Messages } from "./messages/en"
import { ja } from "./messages/ja"
import { ko } from "./messages/ko"
import { zhTw } from "./messages/zhTw"

export type { MessageKey } from "./messages/en"

const MESSAGES: Record<Lang, Messages> = { en, ja, ko, zhTw }

/** Keys that come as a `_one` / `_other` pair, named without the ending. */
export type PluralKey = {
	[K in MessageKey]: K extends `${infer Base}_other` ? (`${Base}_one` extends MessageKey ? Base : never) : never
}[MessageKey]

export type Vars = Record<string, string | number>

function fill(text: string, vars?: Vars): string {
	if (!vars) return text
	return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
		name in vars ? String(vars[name]) : whole,
	)
}

/** One label in a language, with `{name}` holes filled; English if missing. */
export function translate(lang: Lang, key: MessageKey, vars?: Vars): string {
	const text = MESSAGES[lang]?.[key] ?? MESSAGES[DEFAULT_LANG][key] ?? key
	return fill(text, vars)
}

/** A counted label: `{key}_one` for exactly one, else `{key}_other`; `{count}` is filled. */
export function translatePlural(lang: Lang, key: PluralKey, count: number, vars?: Vars): string {
	const full = `${key}_${count === 1 ? "one" : "other"}` as MessageKey
	return translate(lang, full, { count, ...vars })
}

export type T = ((key: MessageKey, vars?: Vars) => string) & {
	plural: (key: PluralKey, count: number, vars?: Vars) => string
	lang: Lang
}

/** A `t` bound to one language, for code that has no React context (server pages, helpers). */
export function makeT(lang: Lang): T {
	const t = ((key: MessageKey, vars?: Vars) => translate(lang, key, vars)) as T
	t.plural = (key, count, vars) => translatePlural(lang, key, count, vars)
	t.lang = lang
	return t
}

/** Whether `key` names a label, for keys built from data (a setting's name, say). */
export function hasMessage(key: string): key is MessageKey {
	return key in MESSAGES[DEFAULT_LANG]
}

/**
 * Text the bot sends in English, shown in the dashboard's language where we
 * have it under `key`. In English, and for anything new, the bot's own words
 * are kept, so they never go stale.
 */
export function botText(t: T, key: string, english: string): string {
	return t.lang !== DEFAULT_LANG && hasMessage(key) ? t(key) : english
}
