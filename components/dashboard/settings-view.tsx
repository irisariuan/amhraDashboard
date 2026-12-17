"use client"
import useSWR from "swr"
import { toast } from "sonner"
import { Skeleton } from "@/components/ui/skeleton"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { Toggle } from "@/components/shared/toggle"
import { type AccountSettings, getSettings, saveSettings } from "@/lib/api/settings"
import { LANG_NAMES } from "@/lib/i18n/config"
import { translate } from "@/lib/i18n/translate"
import { useI18n } from "@/components/i18n/i18n-provider"

/** Per-account playback preferences. */
export function SettingsView() {
	const { t, setLang } = useI18n()
	const { data, isLoading, mutate } = useSWR("/api/setting", getSettings)

	async function update(patch: Parameters<typeof saveSettings>[0]) {
		if (!data) return
		mutate({ ...data, ...patch }, { revalidate: false })
		// The dashboard follows the account's language, so show it at once
		if (patch.language) setLang(patch.language)
		if (await saveSettings(patch)) toast(patch.language ? translate(patch.language, "settings.saved") : t("settings.saved"))
		else {
			toast(t("settings.saveFailed"))
			if (patch.language) setLang(data.language)
			mutate()
		}
	}

	if (isLoading || !data) {
		return <Skeleton className="w-full h-40" />
	}

	return (
		<div className="mx-auto w-full max-w-lg sm:mx-0">
			<h2 className="text-2xl font-bold mb-4 sm:mb-6">{t("nav.settings")}</h2>
			<div className="flex flex-col divide-y divide-white/5">
				<Toggle
					label={t("settings.radio")}
					description={t("settings.radioDesc")}
					checked={data.autoSuggest}
					onChange={v => update({ autoSuggest: v })}
				/>
				<Toggle
					label={t("settings.autoSkip")}
					description={t("settings.autoSkipDesc")}
					checked={data.autoSkip}
					onChange={v => update({ autoSkip: v })}
				/>
				<Toggle
					label={t("player.loop")}
					description={t("settings.loopDesc")}
					checked={data.loop}
					onChange={v => update({ loop: v })}
				/>
				<div className="flex items-center justify-between gap-4 py-4">
					<div className="min-w-0">
						<p className="font-medium">{t("settings.language")}</p>
						<p className="text-sm text-zinc-500">{t("settings.languageDesc")}</p>
					</div>
					<Select
						value={data.language}
						onValueChange={v => update({ language: v as AccountSettings["language"] })}
					>
						<SelectTrigger className="w-36 shrink-0 sm:w-40" aria-label={t("settings.language")}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{Object.entries(LANG_NAMES).map(([code, name]) => (
								<SelectItem key={code} value={code}>
									{name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>
		</div>
	)
}
