"use client"
import { useEffect, useRef } from "react"
import useSWR, { type KeyedMutator } from "swr"
import { notify, retry, undo } from "@/components/ui/toast"
import { SettingsSkeleton } from "./skeletons"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { Toggle } from "@/components/shared/toggle"
import { DefaultTick, ResetButton } from "@/components/shared/default-tick"
import {
	type AccountSettings,
	type BotLanguage,
	getSettings,
	type PersonalKey,
	type PersonalPatch,
	type PersonalValues,
	saveSettings,
	type VoiceLanguage,
} from "@/lib/api/settings"
import { cn } from "@/lib/utils"
import { useI18n, useT } from "@/components/i18n/i18n-provider"
import { LANG_NAMES } from "@/lib/i18n/config"
import { makeT, type MessageKey, type T } from "@/lib/i18n/translate"
import { goTo } from "@/lib/go-to"
import { SlidersHorizontal } from "lucide-react"
import { Notice } from "@/components/ui/notice"
import { Card, PageHeader } from "@/components/ui/card"
import { Chip } from "@/components/ui/chip"
import { Segmented } from "@/components/ui/segmented"

const BOT_LANGUAGES: Record<BotLanguage, string> = LANG_NAMES

const VOICE_LANGUAGES: Record<VoiceLanguage, string> = {
	en: "English",
	zh: "普通話 Mandarin",
	yue: "廣東話 Cantonese",
	ja: "日本語",
	ko: "한국어",
}

/** The value a Select shows for "not chosen". */
const DEFAULT_OPTION = "__default"

const LABELS: Record<PersonalKey, MessageKey> = {
	startRadio: "settings.startRadio",
	startLoop: "settings.startLoop",
	startAutoSkip: "settings.startAutoSkip",
	language: "settings.language",
	showTranscript: "settings.showTranscript",
	spokenAnswers: "settings.spokenAnswers",
	voiceLanguages: "settings.voiceLanguages",
	voiceOutputLanguage: "settings.voiceOutput",
}

/** A chosen value in words */
function valueText(t: T, key: PersonalKey, value: PersonalValues[PersonalKey]) {
	if (typeof value === "boolean") return t(value ? "settings.on" : "settings.off")
	if (Array.isArray(value)) return value.map(each => VOICE_LANGUAGES[each]).join(t("common.listSeparator")) || t("common.none")
	return value ? { ...VOICE_LANGUAGES, ...(key === "language" ? BOT_LANGUAGES : {}) }[value] ?? value : t("common.none")
}

/** Someone's own settings: start choices, language and voice, each with its default marked. */
export function SettingsView() {
	const t = useT()
	const { data, isLoading, mutate } = useSWR("/api/setting", getSettings)

	if (isLoading) {
		return (
			<Page>
				<SettingsSkeleton />
			</Page>
		)
	}
	if (!data) return <Notice tone="critical">{t("settings.loadFailed")}</Notice>
	if (!data.values || !data.chosen) {
		return (
			<Page>
				<Notice tone="warning">{t("settings.olderBot")}</Notice>
			</Page>
		)
	}
	return <SettingsForm data={data} values={data.values} chosen={data.chosen} mutate={mutate} />
}

function Page({ children }: { children: React.ReactNode }) {
	const t = useT()
	return (
		<div className="mx-auto w-full max-w-2xl">
			<PageHeader title={t("settings.title")}>{t("settings.intro")}</PageHeader>
			{children}
		</div>
	)
}

function SettingsForm({
	data,
	values,
	chosen,
	mutate,
}: {
	data: AccountSettings
	values: PersonalValues
	chosen: PersonalKey[]
	mutate: KeyedMutator<AccountSettings | null>
}) {
	const { lang, t, setLang } = useI18n()
	// The language now, for a save that finishes after another change
	const langNow = useRef(lang)
	useEffect(() => {
		langNow.current = lang
	}, [lang])
	// The last language known to be saved, to go back to when a save fails
	const lastSaved = useRef<BotLanguage>((chosen.includes("language") ? values.language : null) ?? lang)
	const linked = data.linked !== false
	const isDefault = (key: PersonalKey) => !chosen.includes(key)
	const defaults = data.defaults

	/** `before` is what Undo goes back to. By then, what is shown here is out of date */
	async function update<K extends PersonalKey>(
		key: K,
		value: PersonalValues[K] | null,
		before: PersonalValues[K] | null = isDefault(key) ? null : values[key],
	) {
		const unset = value === null
		const shown = unset ? (defaults?.[key] ?? null) : value
		// From what is shown by then: Undo comes later, after other changes maybe
		mutate(
			now =>
				now?.values && now.chosen
					? {
							...now,
							values: { ...now.values, [key]: shown },
							chosen: unset ? now.chosen.filter(c => c !== key) : [...new Set([...now.chosen, key])],
						}
					: now,
			{ revalidate: false },
		)
		const patch: PersonalPatch = unset ? { $unset: [key] } : { [key]: value }
		// The dashboard follows the language they set, so show it at once
		const newLang = key === "language" && !unset ? (value as BotLanguage) : null
		if (newLang) setLang(newLang)
		// A network error counts as a failed save: toast and go back
		const next = await saveSettings(patch).catch(() => null)
		if (next && next !== "unlinked") {
			// "saved": it went through but could not be read back, so keep what is shown
			if (next !== "saved") mutate(next, { revalidate: false })
			if (newLang) lastSaved.current = newLang
			// Back to default keeps the language shown, so that is now the one to go back to
			else if (key === "language" && unset) lastSaved.current = langNow.current
			const say = newLang ? makeT(newLang) : t
			const name = say(LABELS[key])
			notify.success(say(unset ? "settings.backToDefault" : "settings.saved"), {
				description: unset ? name : say("settings.oneValue", { name, value: valueText(say, key, value) }),
				icon: <SlidersHorizontal />,
				action: undo(say, () => void update(key, before, value)),
			})
		} else {
			notify.error(t("settings.saveFailed"), {
				description: t(next === "unlinked" ? "settings.unlinked" : "toast.refused"),
				action:
					next === "unlinked"
						? { label: t("nav.account"), run: () => goTo("account") }
						: retry(t, () => void update(key, value, before)),
			})
			// Not saved, so the dashboard goes back to the last saved language,
			// unless they have picked another one since
			if (newLang && langNow.current === newLang) setLang(lastSaved.current)
			mutate()
		}
	}

	/** A switch with a real default: its first click makes the default their choice, a drag the side it ends on. */
	function boolRow(key: "showTranscript" | "spokenAnswers", label: string, hint: string) {
		const value = values[key]
		return (
			<Toggle
				label={label}
				description={hint}
				checked={value}
				disabled={!linked}
				isDefault={isDefault(key)}
				defaultLabel={t("settings.notSet", { value: value ? t("admin.on") : t("admin.off") })}
				onChange={(v, dragged) => update(key, isDefault(key) && !dragged ? value : v)}
				onReset={() => update(key, null)}
				resetLabel={t("settings.useDefault")}
			/>
		)
	}

	return (
		<Page>
			{!linked && (
				<Notice tone="warning" className="mb-4">
					{t("settings.unlinked")}
				</Notice>
			)}

			<Section title={t("settings.startTitle")} intro={t("settings.startIntro")}>
				{(
					[
						["startRadio", t("settings.startRadio"), t("settings.startRadioHint")],
						["startLoop", t("settings.startLoop"), t("settings.startLoopHint")],
						["startAutoSkip", t("settings.startAutoSkip"), t("settings.startAutoSkipHint")],
					] as const
				).map(([key, label, hint]) => (
					<StartRow
						key={key}
						label={label}
						hint={hint}
						value={values[key]}
						isDefault={isDefault(key)}
						disabled={!linked}
						onChange={v => update(key, v)}
					/>
				))}
			</Section>

			<Section title={t("settings.languageTitle")}>
				<SelectRow
					label={t("settings.language")}
					hint={t("settings.languageHint")}
					value={values.language}
					isDefault={isDefault("language")}
					defaultName={t("settings.discordLanguage")}
					options={BOT_LANGUAGES}
					disabled={!linked}
					onChange={v => update("language", v as BotLanguage | null)}
				/>
			</Section>

			<Section title={t("settings.voiceTitle")} intro={t("settings.voiceIntro")}>
				{boolRow("showTranscript", t("settings.showTranscript"), t("settings.showTranscriptHint"))}
				{boolRow("spokenAnswers", t("settings.spokenAnswers"), t("settings.spokenAnswersHint"))}
				<SpokenLanguages
					value={values.voiceLanguages}
					isDefault={isDefault("voiceLanguages")}
					disabled={!linked}
					onChange={v => update("voiceLanguages", v)}
				/>
				<SelectRow
					label={t("settings.voiceOutput")}
					hint={t("settings.voiceOutputHint")}
					value={values.voiceOutputLanguage}
					isDefault={isDefault("voiceOutputLanguage")}
					defaultName={t("settings.spokenLanguage")}
					options={VOICE_LANGUAGES}
					disabled={!linked}
					onChange={v => update("voiceOutputLanguage", v as VoiceLanguage | null)}
				/>
			</Section>
		</Page>
	)
}

function Section({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
	return (
		<Card title={title} hint={intro} className="mb-6 pb-1 sm:pb-1">
			<div className="flex flex-col divide-y divide-ink/5 border-t border-ink/5">{children}</div>
		</Card>
	)
}

function RowLabel({ label, hint, isDefault, defaultName }: { label: string; hint: string; isDefault: boolean; defaultName: string }) {
	const t = useT()
	return (
		<div className="min-w-0">
			<p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
				<span>{label}</span>
				{isDefault && <DefaultTick label={t("settings.notSet", { value: defaultName })} />}
			</p>
			<p className="text-sm text-zinc-500">{hint}</p>
		</div>
	)
}

/** Server's choice / On / Off. "Server's choice" is the default: nothing of their own. */
function StartRow({
	label,
	hint,
	value,
	isDefault,
	disabled,
	onChange,
}: {
	label: string
	hint: string
	value: boolean | null
	isDefault: boolean
	disabled: boolean
	onChange: (value: boolean | null) => void
}) {
	const t = useT()
	const options = [
		{ value: null, label: t("settings.serverChoice") },
		{ value: true, label: t("settings.on") },
		{ value: false, label: t("settings.off") },
	]
	const current = isDefault ? null : value
	return (
		<div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
			<RowLabel label={label} hint={hint} isDefault={isDefault} defaultName={t("settings.serverChoice")} />
			<Segmented
				aria-label={label}
				className="shrink-0"
				value={current}
				options={options}
				muted={current === null}
				disabled={disabled}
				onChange={onChange}
			/>
		</div>
	)
}

/** A choice of language, with a first option for the default (nothing chosen). */
function SelectRow({
	label,
	hint,
	value,
	isDefault,
	defaultName,
	options,
	disabled,
	onChange,
}: {
	label: string
	hint: string
	value: string | null
	isDefault: boolean
	defaultName: string
	options: Record<string, string>
	disabled: boolean
	onChange: (value: string | null) => void
}) {
	const shown = isDefault || value === null ? DEFAULT_OPTION : value
	return (
		<div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
			<RowLabel label={label} hint={hint} isDefault={isDefault} defaultName={defaultName} />
			<Select
				value={shown}
				disabled={disabled}
				onValueChange={v => onChange(v === DEFAULT_OPTION ? null : v)}
			>
				<SelectTrigger className={cn("w-full shrink-0 sm:w-56", isDefault && "text-zinc-400")} aria-label={label}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={DEFAULT_OPTION}>{defaultName}</SelectItem>
					{Object.entries(options).map(([code, name]) => (
						<SelectItem key={code} value={code}>
							{name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	)
}

/** The languages they speak, in order: tap to add at the end, tap again to take out. */
function SpokenLanguages({
	value,
	isDefault,
	disabled,
	onChange,
}: {
	value: VoiceLanguage[]
	isDefault: boolean
	disabled: boolean
	onChange: (value: VoiceLanguage[] | null) => void
}) {
	const t = useT()
	function toggle(code: VoiceLanguage) {
		onChange(value.includes(code) ? value.filter(c => c !== code) : [...value, code])
	}
	return (
		<div className="flex flex-col gap-2 py-4">
			<div className="flex items-start justify-between gap-2">
				<RowLabel
					label={t("settings.voiceLanguages")}
					hint={t("settings.voiceLanguagesHint")}
					isDefault={isDefault}
					defaultName={t("settings.noLanguages")}
				/>
				{!isDefault && <ResetButton onReset={() => onChange(null)} label={t("settings.useDefault")} />}
			</div>
			<div className="flex flex-wrap gap-2">
				{(Object.keys(VOICE_LANGUAGES) as VoiceLanguage[]).map(code => {
					const position = value.indexOf(code)
					const on = position >= 0
					return (
						<Chip key={code} on={on} place={position + 1} disabled={disabled} onClick={() => toggle(code)}>
							{VOICE_LANGUAGES[code]}
						</Chip>
					)
				})}
			</div>
		</div>
	)
}
