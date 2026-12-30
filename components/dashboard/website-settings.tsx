"use client"
import { useState } from "react"
import { Palette, Settings2 } from "lucide-react"
import { useT } from "@/components/i18n/i18n-provider"
import { langTag, useLanguagePick } from "@/components/i18n/language-picker"
import { THEMES, useThemeChoice } from "@/components/shared/theme-switch"
import { Toggle } from "@/components/shared/toggle"
import { Button } from "@/components/ui/button"
import { Popup } from "@/components/ui/popup"
import { RadioGroup, RadioItem } from "@/components/ui/radio-group"
import { Segmented } from "@/components/ui/segmented"
import { chooseCover, COVERS, useCoverChoice } from "@/lib/cover-choice"
import { chooseRipples, useRipples } from "@/lib/ripple-choice"
import { LANG_NAMES, LANGS } from "@/lib/i18n/config"

/** How the website itself looks, behind one button: theme and language, and in the player (`player`) which cover it shows and the ripples on it. On phones the top bar has no room for these; the ripples are only here */
export function WebsiteSettings({ saveToAccount, player, onEditLook, className }: { saveToAccount: boolean; player: boolean; /** For who may change the player's font and colour for everyone */ onEditLook?: () => void; className?: string }) {
	const t = useT()
	const [open, setOpen] = useState(false)
	const cover = useCoverChoice()
	const ripples = useRipples()
	const { theme, setTheme } = useThemeChoice()
	const { lang, pick } = useLanguagePick(saveToAccount)
	return (
		<Popup
			open={open}
			onOpenChange={setOpen}
			title={t("site.settings")}
			trigger={
				<Button type="button" variant="outline" size="icon" title={t("site.settings")} aria-label={t("site.settings")} className={className}>
					<Settings2 aria-hidden className="size-4 text-zinc-400" />
				</Button>
			}
		>
			<div className="grid gap-5">
				{player && (
					<>
						<section className="grid gap-2">
							<h3 className="text-sm font-medium text-zinc-300">{t("player.cover")}</h3>
							{/* What they like, for every song, so none is grayed out for what this song lacks */}
							<Segmented
								wrap
								// Full screen chosen again also tries a cover the browser refused to play
								keeps
								aria-label={t("player.cover")}
								value={cover}
								onChange={chooseCover}
								options={COVERS.map(value => ({ value, label: t(`player.cover.${value}`) }))}
							/>
							<p className="text-xs text-zinc-500">{t("player.coverHint")}</p>
						</section>
						<div className="-my-4">
							<Toggle label={t("player.ripples")} description={t("player.ripplesHint")} checked={ripples} onChange={on => chooseRipples(on)} />
						</div>
						{onEditLook && (
							<Button variant="outline" icon={<Palette />} onClick={() => { setOpen(false); onEditLook() }} className="justify-self-start sm:hidden">{t("look.open")}</Button>
						)}
					</>
				)}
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
