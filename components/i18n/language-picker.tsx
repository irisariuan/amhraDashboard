"use client"
import { GlobeIcon } from "@radix-ui/react-icons"
import { useEffect, useRef } from "react"
import { notify, retry } from "@/components/ui/toast"
import useSWR from "swr"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { type AccountSettings, getSettings, saveSettings } from "@/lib/api/settings"
import { isLang, LANG_NAMES, LANGS, type Lang } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"
import { useI18n } from "./i18n-provider"

/** The account's settings, shared with the Settings tab; null where the account has none (a visitor). */
function useAccountSettings(enabled: boolean) {
	return useSWR(enabled ? "/api/setting" : null, getSettings, {
		shouldRetryOnError: false,
		revalidateOnFocus: false,
	})
}

/** The language they set for the bot, or null when they never chose one. */
function chosenLanguage(data: AccountSettings | null | undefined): Lang | null {
	if (!data) return null
	// Only a real choice counts. Bots before the personal settings store
	// always answer "en", chosen or not, so there "en" means nothing chosen.
	const value = data.values
		? data.chosen?.includes("language")
			? data.values.language
			: null
		: data.language !== "en"
			? data.language
			: null
	return isLang(value) ? value : null
}

/**
 * Shows the dashboard in the language they set for the bot (Settings →
 * Bot reply language), whenever that is loaded or changes. When they never
 * chose one, and before sign-in, this browser's choice or language stands.
 */
export function AccountLanguageSync({ enabled }: { enabled: boolean }) {
	const { setLang } = useI18n()
	const { data } = useAccountSettings(enabled)
	const saved = chosenLanguage(data)
	useEffect(() => {
		if (saved) setLang(saved)
	}, [saved, setLang])
	return null
}

/**
 * The language shown, and what picks another. Signed in, a pick is saved to the
 * account, so the bot answers in it too; otherwise it is remembered on this browser.
 */
export function useLanguagePick(saveToAccount: boolean) {
	const { lang, setLang, t } = useI18n()
	const { data, mutate } = useAccountSettings(saveToAccount)
	// The language now, for a save that finishes after another pick
	const langNow = useRef(lang)
	useEffect(() => {
		langNow.current = lang
	}, [lang])
	// The last language known to be saved, to go back to when a save fails
	const lastSaved = useRef<Lang | null>(null)

	async function pick(value: string) {
		if (!isLang(value) || value === lang) return
		lastSaved.current ??= chosenLanguage(data) ?? lang
		setLang(value)
		if (!saveToAccount || !data) return
		// Without a linked Discord account there is nowhere to save it: this browser remembers it
		if (data.linked === false) return
		// A network error counts as a failed save: toast and go back
		const next = await saveSettings({ language: value }).catch(() => null)
		if (next === "unlinked") return
		if (!next) {
			notify.error(t("settings.saveFailed"), { description: t("toast.refused"), action: retry(t, () => void pick(value)) })
			// Re-read the account and go back to the language saved there (or, when
			// it has none, the last one known), unless they have picked another one since.
			// A re-read that gives nothing (the bot is down) falls back to the account as
			// it was before this pick.
			const fresh = await mutate().catch(() => undefined)
			if (langNow.current === value)
				setLang((fresh ? chosenLanguage(fresh) : chosenLanguage(data)) ?? lastSaved.current)
			return
		}
		lastSaved.current = value
		// "saved": it went through but could not be read back, so keep what is shown
		if (next !== "saved") mutate(next, { revalidate: false })
	}

	return { lang, pick }
}

/** How a language's name is marked, for the browser to pick its letters */
export const langTag = (code: Lang) => (code === "zhTw" ? "zh-TW" : code)

/** A compact language switch */
export function LanguagePicker({ saveToAccount = false, className }: { saveToAccount?: boolean; className?: string }) {
	const { t } = useI18n()
	const { lang, pick } = useLanguagePick(saveToAccount)
	return (
		<Select value={lang} onValueChange={pick}>
			<SelectTrigger
				aria-label={t("settings.languageTitle")}
				title={t("settings.languageTitle")}
				className={cn("h-9 w-auto gap-1.5 border-ink/10 bg-transparent px-2.5 text-sm", className)}
			>
				<GlobeIcon className="shrink-0 text-zinc-400" />
				<SelectValue />
			</SelectTrigger>
			<SelectContent align="end">
				{LANGS.map(code => (
					<SelectItem key={code} value={code} lang={langTag(code)}>
						{LANG_NAMES[code]}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}
