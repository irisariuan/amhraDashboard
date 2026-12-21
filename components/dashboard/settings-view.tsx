"use client"
import { useEffect, useRef } from "react"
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
import { DefaultTick, ResetButton } from "@/components/shared/default-tick"
import { SlideHighlight } from "@/components/shared/slide-highlight"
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
import { MeshFill } from "@/components/shared/mesh-seed"
import { useI18n, useT } from "@/components/i18n/i18n-provider"
import { LANG_NAMES } from "@/lib/i18n/config"
import { translate } from "@/lib/i18n/translate"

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

/** Someone's own settings: start choices, language and voice, each with its default marked. */
export function SettingsView() {
	const t = useT()
	const { data, isLoading, mutate } = useSWR("/api/setting", getSettings)

	if (isLoading) return <Skeleton className="w-full h-40" />
	if (!data) return <p className="text-zinc-400">{t("settings.loadFailed")}</p>
	if (!data.values || !data.chosen) {
		return (
			<Page>
				<p className="text-zinc-400">{t("settings.olderBot")}</p>
			</Page>
		)
	}
	return <SettingsForm data={data} values={data.values} chosen={data.chosen} mutate={mutate} />
}

function Page({ children }: { children: React.ReactNode }) {
	const t = useT()
	return (
		<div className="mx-auto w-full max-w-lg sm:mx-0">
			<h2 className="text-2xl font-bold mb-2">{t("settings.title")}</h2>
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
	mutate: (next?: AccountSettings, options?: { revalidate: boolean }) => unknown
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

	async function update<K extends PersonalKey>(key: K, value: PersonalValues[K] | null) {
		const unset = value === null
		const shown = unset ? (defaults?.[key] ?? null) : value
		mutate(
			{
				...data,
				values: { ...values, [key]: shown },
				chosen: unset ? chosen.filter(c => c !== key) : [...new Set([...chosen, key])],
			},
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
			toast(unset ? t("settings.backToDefault") : newLang ? translate(newLang, "settings.saved") : t("settings.saved"))
		} else {
			toast(next === "unlinked" ? t("settings.unlinked") : t("settings.saveFailed"))
			// Not saved, so the dashboard goes back to the last saved language,
			// unless they have picked another one since
			if (newLang && langNow.current === newLang) setLang(lastSaved.current)
			mutate()
		}
	}

	/** A switch with a real default: its first click makes the default their choice. */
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
				onChange={v => update(key, isDefault(key) ? value : v)}
				onReset={() => update(key, null)}
				resetLabel={t("settings.useDefault")}
			/>
		)
	}

	return (
		<Page>
			<p className="text-sm text-zinc-500 mb-4">{t("settings.intro")}</p>
			{!linked && (
				<p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
					{t("settings.unlinked")}
				</p>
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
		<section className="mt-6">
			<h3 className="font-semibold">{title}</h3>
			{intro && <p className="text-sm text-zinc-500">{intro}</p>}
			<div className="flex flex-col divide-y divide-white/5">{children}</div>
		</section>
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
	const options: { value: boolean | null; name: string }[] = [
		{ value: null, name: t("settings.serverChoice") },
		{ value: true, name: t("settings.on") },
		{ value: false, name: t("settings.off") },
	]
	const current = isDefault ? null : value
	return (
		<div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
			<RowLabel label={label} hint={hint} isDefault={isDefault} defaultName={t("settings.serverChoice")} />
			<div
				role="radiogroup"
				aria-label={label}
				className="relative flex shrink-0 rounded-lg border border-white/10 bg-white/[0.03] p-0.5"
			>
				{/* Glides to the chosen option: a rainbow edge for a real choice, gray for the server's */}
				<SlideHighlight
					selector='[aria-checked="true"]'
					className={cn(
						"rounded-md transition-[background-color,box-shadow] duration-200",
						current === null
							? "bg-zinc-600/50"
							: "amhra-ring bg-zinc-950 shadow-[0_0_18px_-8px_rgba(92,225,255,0.5)]",
					)}
				/>
				{options.map(option => {
					const selected = current === option.value
					return (
						<button
							key={String(option.value)}
							type="button"
							role="radio"
							aria-checked={selected}
							disabled={disabled}
							onClick={() => !selected && onChange(option.value)}
							className={cn(
								"relative z-10 rounded-md px-3 py-1.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:opacity-50",
								selected
									? option.value === null
										? "text-zinc-100"
										: "font-medium text-white"
									: "text-zinc-400 hover:text-zinc-200",
							)}
						>
							{option.name}
						</button>
					)
				})}
			</div>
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
						<button
							key={code}
							type="button"
							aria-pressed={on}
							disabled={disabled}
							onClick={() => toggle(code)}
							className={cn(
								"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-[background-color,border-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:opacity-50",
								on
									? "amhra-ring border-transparent bg-white/[0.06] text-white shadow-[0_0_16px_-8px_rgba(92,225,255,0.55)]"
									: "border-white/10 text-zinc-400 hover:border-white/20 hover:bg-white/[0.04] hover:text-zinc-200",
							)}
						>
							{on && (
								<MeshFill className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold text-zinc-950 tabular-nums">
									{position + 1}
								</MeshFill>
							)}
							{VOICE_LANGUAGES[code]}
						</button>
					)
				})}
			</div>
		</div>
	)
}
