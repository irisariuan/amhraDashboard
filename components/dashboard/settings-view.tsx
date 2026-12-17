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

/** Every word this page shows, kept together for translation. */
const STRINGS = {
	title: "Settings",
	intro:
		"Your own settings, in every server. They are the same ones you set in Discord, so a change here shows there and the other way round. Anything marked Default is one you never chose.",
	unlinked:
		"The bot knows you by your Discord account. Link Discord on the Account tab to change these here, or use the commands in Discord.",
	olderBot: "The bot is older than this page. Update it to see and change all your settings here.",
	loadFailed: "Could not load your settings.",
	saved: "Settings saved",
	saveFailed: "Failed to save settings",
	backToDefault: "Back to the default",
	useDefault: "Use default",
	notSet: "Not set, using the default",

	startTitle: "When you start a session",
	startIntro:
		"How the bot starts when you play the first song. A server that locks a setting keeps its own.",
	serverChoice: "Server's choice",
	on: "On",
	off: "Off",
	startRadio: "Radio",
	startRadioHint: "Add a related song when the queue runs out. Main bot only.",
	startLoop: "Loop",
	startLoopHint: "Repeat the current song.",
	startAutoSkip: "Auto skip non-music",
	startAutoSkipHint: "Skip sponsored and other non-music parts.",

	languageTitle: "Language",
	language: "Bot reply language",
	languageHint: "For replies to your slash commands. A server that locks its language keeps it.",
	discordLanguage: "Your Discord language",

	voiceTitle: "Voice commands",
	voiceIntro: "Also in Discord: /transcript, /voicefeedback and /voicelanguage.",
	showTranscript: "Show what I heard",
	showTranscriptHint: "Post your words in the channel each time you say the bot's name.",
	spokenAnswers: "Spoken answers",
	spokenAnswersHint: "Hear the bot say what it does for your voice commands, where it speaks.",
	voiceLanguages: "Languages you speak",
	voiceLanguagesHint:
		"Tap in order, most likely first. With one, you're always heard in it. None: heard in any language.",
	noLanguages: "none",
	voiceOutput: "Answer me in",
	voiceOutputHint: "The language voice answers come in.",
	spokenLanguage: "The language I spoke",
} as const

const BOT_LANGUAGES: Record<BotLanguage, string> = {
	en: "English",
	ja: "日本語",
	ko: "한국어",
	zhTw: "繁體中文",
}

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
	const { data, isLoading, mutate } = useSWR("/api/setting", getSettings)

	if (isLoading) return <Skeleton className="w-full h-40" />
	if (!data) return <p className="text-zinc-400">{STRINGS.loadFailed}</p>
	if (!data.values || !data.chosen) {
		return (
			<Page>
				<p className="text-zinc-400">{STRINGS.olderBot}</p>
			</Page>
		)
	}
	return <SettingsForm data={data} values={data.values} chosen={data.chosen} mutate={mutate} />
}

function Page({ children }: { children: React.ReactNode }) {
	return (
		<div className="mx-auto w-full max-w-lg sm:mx-0">
			<h2 className="text-2xl font-bold mb-2">{STRINGS.title}</h2>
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
		const next = await saveSettings(patch)
		if (next && next !== "unlinked") {
			mutate(next, { revalidate: false })
			toast(unset ? STRINGS.backToDefault : STRINGS.saved)
		} else {
			toast(next === "unlinked" ? STRINGS.unlinked : STRINGS.saveFailed)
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
				defaultLabel={`${STRINGS.notSet} (${value ? STRINGS.on : STRINGS.off})`}
				onChange={v => update(key, isDefault(key) ? value : v)}
				onReset={() => update(key, null)}
				resetLabel={STRINGS.useDefault}
			/>
		)
	}

	return (
		<Page>
			<p className="text-sm text-zinc-500 mb-4">{STRINGS.intro}</p>
			{!linked && (
				<p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
					{STRINGS.unlinked}
				</p>
			)}

			<Section title={STRINGS.startTitle} intro={STRINGS.startIntro}>
				{(
					[
						["startRadio", STRINGS.startRadio, STRINGS.startRadioHint],
						["startLoop", STRINGS.startLoop, STRINGS.startLoopHint],
						["startAutoSkip", STRINGS.startAutoSkip, STRINGS.startAutoSkipHint],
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

			<Section title={STRINGS.languageTitle}>
				<SelectRow
					label={STRINGS.language}
					hint={STRINGS.languageHint}
					value={values.language}
					isDefault={isDefault("language")}
					defaultName={STRINGS.discordLanguage}
					options={BOT_LANGUAGES}
					disabled={!linked}
					onChange={v => update("language", v as BotLanguage | null)}
				/>
			</Section>

			<Section title={STRINGS.voiceTitle} intro={STRINGS.voiceIntro}>
				{boolRow("showTranscript", STRINGS.showTranscript, STRINGS.showTranscriptHint)}
				{boolRow("spokenAnswers", STRINGS.spokenAnswers, STRINGS.spokenAnswersHint)}
				<SpokenLanguages
					value={values.voiceLanguages}
					isDefault={isDefault("voiceLanguages")}
					disabled={!linked}
					onChange={v => update("voiceLanguages", v)}
				/>
				<SelectRow
					label={STRINGS.voiceOutput}
					hint={STRINGS.voiceOutputHint}
					value={values.voiceOutputLanguage}
					isDefault={isDefault("voiceOutputLanguage")}
					defaultName={STRINGS.spokenLanguage}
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
	return (
		<div className="min-w-0">
			<p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
				<span>{label}</span>
				{isDefault && <DefaultTick label={`${STRINGS.notSet} (${defaultName})`} />}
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
	const options: { value: boolean | null; name: string }[] = [
		{ value: null, name: STRINGS.serverChoice },
		{ value: true, name: STRINGS.on },
		{ value: false, name: STRINGS.off },
	]
	const current = isDefault ? null : value
	return (
		<div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
			<RowLabel label={label} hint={hint} isDefault={isDefault} defaultName={STRINGS.serverChoice} />
			<div role="radiogroup" aria-label={label} className="flex shrink-0 rounded-lg border border-white/10 p-0.5">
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
								"rounded-md px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50",
								selected
									? option.value === null
										? "bg-zinc-600/60 text-zinc-100"
										: "bg-indigo-500 text-white"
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
	function toggle(code: VoiceLanguage) {
		onChange(value.includes(code) ? value.filter(c => c !== code) : [...value, code])
	}
	return (
		<div className="flex flex-col gap-2 py-4">
			<div className="flex items-start justify-between gap-2">
				<RowLabel
					label={STRINGS.voiceLanguages}
					hint={STRINGS.voiceLanguagesHint}
					isDefault={isDefault}
					defaultName={STRINGS.noLanguages}
				/>
				{!isDefault && <ResetButton onReset={() => onChange(null)} label={STRINGS.useDefault} />}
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
								"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50",
								on
									? "border-indigo-400 bg-indigo-500/20 text-indigo-100"
									: "border-white/10 text-zinc-400 hover:text-zinc-200",
							)}
						>
							{on && (
								<span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-indigo-500 text-[10px] text-white">
									{position + 1}
								</span>
							)}
							{VOICE_LANGUAGES[code]}
						</button>
					)
				})}
			</div>
		</div>
	)
}
