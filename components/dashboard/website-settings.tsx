"use client"
import { Settings2 } from "lucide-react"
import { useT } from "@/components/i18n/i18n-provider"
import { langTag, useLanguagePick } from "@/components/i18n/language-picker"
import { THEMES, useThemeChoice } from "@/components/shared/theme-switch"
import { Button } from "@/components/ui/button"
import { Popup } from "@/components/ui/popup"
import { RadioGroup, RadioItem } from "@/components/ui/radio-group"
import { Segmented } from "@/components/ui/segmented"
import { LANG_NAMES, LANGS } from "@/lib/i18n/config"

/** How the website itself looks, theme and language, behind one button: for phones, where the top bar has no room for both */
export function WebsiteSettings({ saveToAccount, className }: { saveToAccount: boolean; className?: string }) {
	const t = useT()
	const { theme, setTheme } = useThemeChoice()
	const { lang, pick } = useLanguagePick(saveToAccount)
	return (
		<Popup
			title={t("site.settings")}
			trigger={
				<Button type="button" variant="outline" size="icon" title={t("site.settings")} aria-label={t("site.settings")} className={className}>
					<Settings2 aria-hidden className="size-4 text-zinc-400" />
				</Button>
			}
		>
			<div className="grid gap-5">
				<section className="grid gap-2">
					<h3 className="text-sm font-medium text-zinc-300">{t("theme.label")}</h3>
					<Segmented
						wrap
						aria-label={t("theme.label")}
						value={theme}
						onChange={setTheme}
						options={THEMES.map(([name, Icon]) => ({ value: name as string, label: <><Icon aria-hidden className="size-4" />{t(`theme.${name}`)}</> }))}
					/>
				</section>
				<section className="grid gap-2">
					<h3 className="text-sm font-medium text-zinc-300">{t("settings.languageTitle")}</h3>
					<RadioGroup aria-label={t("settings.languageTitle")} value={lang} onValueChange={value => void pick(value)} className="grid-cols-2">
						{LANGS.map(code => (
							<RadioItem key={code} value={code}>
								<span lang={langTag(code)}>{LANG_NAMES[code]}</span>
							</RadioItem>
						))}
					</RadioGroup>
				</section>
			</div>
		</Popup>
	)
}
