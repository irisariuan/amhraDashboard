"use client"
import { GlobeIcon } from "@radix-ui/react-icons"
import { useEffect } from "react"
import { toast } from "sonner"
import useSWR from "swr"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getSettings, saveSettings } from "@/lib/api/settings"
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

/**
 * Shows the dashboard in the language the account has set (Settings →
 * Language, the one the bot answers in), whenever that is loaded or changes.
 * Before sign-in, and for visitors, the browser's language stands.
 */
export function AccountLanguageSync({ enabled }: { enabled: boolean }) {
	const { setLang } = useI18n()
	const { data } = useAccountSettings(enabled)
	const saved = data?.language
	useEffect(() => {
		if (isLang(saved)) setLang(saved)
	}, [saved, setLang])
	return null
}

/**
 * A compact language switch. Signed in, a pick is saved to the account, so
 * the bot answers in it too; otherwise it is remembered on this browser.
 */
export function LanguagePicker({ saveToAccount = false, className }: { saveToAccount?: boolean; className?: string }) {
	const { lang, setLang, t } = useI18n()
	const { data, mutate } = useAccountSettings(saveToAccount)

	async function pick(value: string) {
		if (!isLang(value) || value === lang) return
		const previous: Lang = lang
		setLang(value)
		if (!saveToAccount || !data) return
		mutate({ ...data, language: value }, { revalidate: false })
		if (!(await saveSettings({ language: value }))) {
			toast(t("settings.saveFailed"))
			setLang(previous)
			mutate()
		}
	}

	return (
		<Select value={lang} onValueChange={pick}>
			<SelectTrigger
				aria-label={t("settings.language")}
				title={t("settings.language")}
				className={cn("h-9 w-auto gap-1.5 border-white/10 bg-transparent px-2.5 text-sm", className)}
			>
				<GlobeIcon className="shrink-0 text-zinc-400" />
				<SelectValue />
			</SelectTrigger>
			<SelectContent align="end">
				{LANGS.map(code => (
					<SelectItem key={code} value={code} lang={code === "zhTw" ? "zh-TW" : code}>
						{LANG_NAMES[code]}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}
