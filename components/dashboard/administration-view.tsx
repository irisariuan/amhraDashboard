"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import useSWR from "swr"
import { RefreshCw } from "lucide-react"
import { notify, retry } from "@/components/ui/toast"
import { DefaultTick, describeDefault, ResetButton } from "@/components/shared/default-tick"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { Card } from "@/components/ui/card"
import { ConfirmButton } from "@/components/ui/confirm"
import { Appear, Notice } from "@/components/ui/notice"
import { TagsInput } from "@/components/ui/tags-input"
import {
	getAdminSettings,
	getAdminSettingsSchema,
	postAction,
	saveAdminSettings,
	type GlobalSettings,
	type SettingProperty,
	type SettingSchema,
} from "@/lib/api/settings"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { fadeText } from "./setting-controls"
import { TimeLength } from "@/components/ui/time-range"
import { MaintenanceWindow } from "./maintenance-window"
import { AdministrationSkeleton } from "./skeletons"

/**
 * Which section a setting belongs to, and what to call it.
 *
 * Only presentation lives here. Types, ranges, and help text come from the
 * schema the bot serves, so a setting added to the bot renders correctly
 * without a dashboard release. Anything not listed lands in "Other settings"
 * rather than disappearing.
 */
const GROUPS: { title: MessageKey; description: MessageKey; keys: string[] }[] = [
	{
		title: "admin.group.server",
		description: "admin.groupDesc.server",
		keys: [
			"CLIENT_ID",
			"TEST_CLIENT_ID",
			"REDIRECT_URI",
			"WEBSITE",
			"PORT",
			"RATE_LIMIT",
			"QUEUE_SIZE",
			"HTTPS",
		],
	},
	{
		title: "admin.group.playback",
		description: "admin.groupDesc.playback",
		keys: [
			"VOLUME_MODIFIER",
			"NORMALIZE_VOLUME",
			"AUTO_LEAVE",
			"AUTO_LEAVE_ALONE",
			"CROSSFADE_IN_MS",
			"SKIP_FADE_IN_MS",
			"MAX_CACHE_IN_GB",
			"DIRECT_STREAM_OVER_MB",
			"MAX_REPLAY_BUFFER_IN_SEC",
			"MAX_STREAM_BUFFER_IN_MB",
			"BANNED_IDS",
			"USE_YOUTUBE_DL",
			"SEEK",
			"USE_COOKIES",
		],
	},
	{
		title: "admin.group.native",
		description: "admin.groupDesc.native",
		keys: ["USE_NATIVE_FETCH", "NATIVE_FETCH_BIN", "USE_BROWSER_FETCH", "BROWSER_BIN", "USE_RUST_VOICE", "NATIVE_VOICE_BIN"],
	},
	{
		title: "admin.group.updates",
		description: "admin.groupDesc.updates",
		keys: [
			"AUTO_UPGRADE",
			"VOICE_UPGRADE_PER_SERVER",
			"MAINTENANCE_TIME",
			"MAINTENANCE_TIMEZONE",
			"MAINTENANCE_DAYS",
			"MAINTENANCE_MINUTES",
			"MAINTENANCE_ANNOUNCE_MINUTES",
			"MAINTENANCE_ONLY_WITH_UPDATE",
		],
	},
	{
		title: "admin.group.logging",
		description: "admin.groupDesc.logging",
		keys: ["DETAIL_LOGGING"],
	},
]

/** Settings with a label of their own (lib/i18n/messages: `admin.label.<KEY>`). */
const LABELED = new Set([
	"CLIENT_ID",
	"TEST_CLIENT_ID",
	"REDIRECT_URI",
	"WEBSITE",
	"PORT",
	"RATE_LIMIT",
	"QUEUE_SIZE",
	"HTTPS",
	"VOLUME_MODIFIER",
	"NORMALIZE_VOLUME",
	"AUTO_LEAVE",
	"AUTO_LEAVE_ALONE",
	"CROSSFADE_IN_MS",
	"SKIP_FADE_IN_MS",
	"USE_NATIVE_FETCH",
	"NATIVE_FETCH_BIN",
	"USE_BROWSER_FETCH",
	"BROWSER_BIN",
	"USE_RUST_VOICE",
	"NATIVE_VOICE_BIN",
	"MAX_CACHE_IN_GB",
	"DIRECT_STREAM_OVER_MB",
	"MAX_REPLAY_BUFFER_IN_SEC",
	"MAX_STREAM_BUFFER_IN_MB",
	"BANNED_IDS",
	"USE_YOUTUBE_DL",
	"SEEK",
	"USE_COOKIES",
	"AUTO_UPGRADE",
	"VOICE_UPGRADE_PER_SERVER",
	"MAINTENANCE_TIME",
	"MAINTENANCE_TIMEZONE",
	"MAINTENANCE_DAYS",
	"MAINTENANCE_MINUTES",
	"MAINTENANCE_ANNOUNCE_MINUTES",
	"MAINTENANCE_ONLY_WITH_UPDATE",
	"DETAIL_LOGGING",
])

/**
 * Words kept uppercase when a key is turned into a label. Matched explicitly
 * rather than by length, so units and acronyms are capitalised without also
 * shouting short ordinary words like "in" or "of".
 */
const ACRONYMS = new Set([
	"ID", "URI", "URL", "API", "IP", "TTL", "UI", "CPU", "RAM", "DL",
	"MS", "KB", "MB", "GB", "TB", "HTTP", "HTTPS",
])

/** MAX_STREAM_BUFFER_IN_MB -> "Max stream buffer in MB", for unlabelled settings */
function humanize(key: string) {
	const words = key
		.toLowerCase()
		.split("_")
		.map(word => (ACRONYMS.has(word.toUpperCase()) ? word.toUpperCase() : word))
	const [first, ...rest] = words
	return [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(" ")
}

function labelFor(t: T, key: string) {
	return LABELED.has(key) ? t(`admin.label.${key}` as MessageKey) : humanize(key)
}

/** A setting is unset when setting.json has no value for it: the bot then uses its default */
function isUnset(value: unknown) {
	return value === undefined
}

function hasDefault(property: SettingProperty) {
	return property.default !== undefined
}

function isBoolean(property: SettingProperty) {
	return property.type === "boolean"
}

/** Human-readable bounds, since a number input cannot express exclusivity */
function rangeHint(t: T, property: SettingProperty) {
	const parts: string[] = []
	if (property.minimum !== undefined) parts.push(t("admin.atLeast", { n: property.minimum }))
	if (property.exclusiveMinimum !== undefined)
		parts.push(t("admin.greaterThan", { n: property.exclusiveMinimum }))
	if (property.maximum !== undefined) parts.push(t("admin.atMost", { n: property.maximum }))
	if (property.exclusiveMaximum !== undefined)
		parts.push(t("admin.lessThan", { n: property.exclusiveMaximum }))
	return parts.length ? t("admin.mustBe", { range: parts.join(t("common.listSeparator")) }) : null
}

/**
 * Check a value against the schema before saving.
 *
 * The bot rejects out-of-range values with a 400 covering the whole request, so
 * without this one bad field fails the save with nothing pointing at which.
 */
function validate(
	t: T,
	key: string,
	property: SettingProperty,
	value: unknown,
	required: boolean,
): string | null {
	if (value === undefined || value === "" || value === null) {
		return required ? t("admin.required", { label: labelFor(t, key) }) : null
	}
	const mustBe = (range: string) => t("admin.mustBe", { range })
	if (property.type === "number" || property.type === "integer") {
		const n = Number(value)
		if (!Number.isFinite(n)) return t("admin.mustBeNumber")
		if (property.type === "integer" && !Number.isInteger(n))
			return t("admin.mustBeWhole")
		if (property.minimum !== undefined && n < property.minimum)
			return mustBe(t("admin.atLeast", { n: property.minimum }))
		if (property.exclusiveMinimum !== undefined && n <= property.exclusiveMinimum)
			return mustBe(t("admin.greaterThan", { n: property.exclusiveMinimum }))
		if (property.maximum !== undefined && n > property.maximum)
			return mustBe(t("admin.atMost", { n: property.maximum }))
		if (property.exclusiveMaximum !== undefined && n >= property.exclusiveMaximum)
			return mustBe(t("admin.lessThan", { n: property.exclusiveMaximum }))
	}
	return null
}

function SettingSection({
	title,
	description,
	children,
}: {
	title: string
	description: string
	children: React.ReactNode
}) {
	return (
		<Card title={title} hint={description}>
			<div className="grid gap-4 md:grid-cols-2">{children}</div>
		</Card>
	)
}

/** What a field needs to show the gray tick, or offer a way back to it */
interface DefaultState {
	/** The setting has no value, and the schema knows what the bot uses then */
	showsDefault: boolean
	defaultValue: unknown
	/** Set, and can go back to the default: not required and the default is known */
	onReset?: () => void
}

function FieldLabel({
	settingKey,
	required,
	state,
	htmlFor,
}: {
	settingKey: string
	required: boolean
	state: DefaultState
	htmlFor?: string
}) {
	const t = useT()
	return (
		<div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2">
			<Label htmlFor={htmlFor} className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<span>
					{labelFor(t, settingKey)}
					{required && <span className="ml-1 text-violet-300">*</span>}
				</span>
				{state.showsDefault && <DefaultTick value={state.defaultValue} />}
			</Label>
			{state.onReset && <ResetButton onReset={state.onReset} />}
		</div>
	)
}

function FieldShell({
	settingKey,
	required,
	state,
	error,
	hint,
	children,
	wide,
}: {
	settingKey: string
	required: boolean
	state: DefaultState
	error?: string | null
	hint?: string | null
	children: React.ReactNode
	wide?: boolean
}) {
	return (
		<div className={`space-y-1.5${wide ? " md:col-span-2" : ""}`}>
			<FieldLabel
				settingKey={settingKey}
				required={required}
				state={state}
				htmlFor={settingKey}
			/>
			{children}
			{error ? (
				<p className="text-xs text-red-300">{error}</p>
			) : (
				hint && <p className="text-xs text-zinc-500">{hint}</p>
			)}
		</div>
	)
}

/** Set on a ruler */
const FADES = new Set(["CROSSFADE_IN_MS", "SKIP_FADE_IN_MS"])

/** Renders whichever input the schema entry calls for. */
function SettingField({
	settingKey,
	property,
	value,
	required,
	error,
	onChange,
}: {
	settingKey: string
	property: SettingProperty
	value: unknown
	required: boolean
	error?: string | null
	onChange: (key: string, value: unknown) => void
}) {
	const t = useT()
	const hint = [property.description, rangeHint(t, property)]
		.filter(Boolean)
		.join(" ")

	const unset = isUnset(value)
	const state: DefaultState = {
		showsDefault: unset && hasDefault(property),
		defaultValue: property.default,
		onReset:
			!unset && !required && hasDefault(property)
				? () => onChange(settingKey, undefined)
				: undefined,
	}
	// An unset field shows the default as gray placeholder text
	const placeholder = state.showsDefault ? describeDefault(t, property.default) : undefined

	if (isBoolean(property)) {
		// Unset, the box shows the default in gray. The first click confirms
		// that value, so it becomes a choice of its own; later clicks flip it.
		// Intended, as ariuan asked: "click once to confirm, twice to set to
		// false". Not a bug, so a review should not make it flip at once.
		const checked = unset ? Boolean(property.default) : Boolean(value)
		return (
			<div className="flex min-h-16 items-start gap-3 rounded-lg border border-ink/10 p-3 transition-colors hover:bg-ink/[0.03]">
				<Checkbox
					id={settingKey}
					className="mt-0.5"
					muted={state.showsDefault}
					checked={checked}
					aria-describedby={hint ? `${settingKey}-hint` : undefined}
					onChange={event =>
						onChange(
							settingKey,
							state.showsDefault ? Boolean(property.default) : event.target.checked,
						)
					}
				/>
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-start justify-between gap-x-2">
						<Label
							htmlFor={settingKey}
							className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 leading-normal text-zinc-100"
						>
							<span>{labelFor(t, settingKey)}</span>
							{state.showsDefault && <DefaultTick value={property.default} />}
						</Label>
						{state.onReset && <ResetButton onReset={state.onReset} />}
					</div>
					{hint && (
						<p id={`${settingKey}-hint`} className="mt-1 text-xs text-zinc-500">
							{hint}
						</p>
					)}
				</div>
			</div>
		)
	}

	// A single choice from a fixed set
	if (property.enum) {
		return (
			<FieldShell settingKey={settingKey} required={required} state={state} error={error} hint={hint}>
				<Select
					value={value === undefined || value === null ? "" : String(value)}
					onValueChange={next => onChange(settingKey, next)}
				>
					<SelectTrigger id={settingKey}>
						<SelectValue placeholder={placeholder ?? t("admin.select")} />
					</SelectTrigger>
					<SelectContent>
						{property.enum.map(option => (
							<SelectItem key={option} value={option}>
								{option}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</FieldShell>
		)
	}

	// An array of fixed options
	if (property.type === "array" && property.items?.enum) {
		// Unset, the default's options show ticked in gray; changing one
		// starts from the default, so the rest stay as they were shown
		const shown = state.showsDefault ? property.default : value
		const selected = Array.isArray(shown) ? (shown as string[]) : []
		return (
			<div className="space-y-2 md:col-span-2">
				<FieldLabel settingKey={settingKey} required={required} state={state} />
				<div data-ticks="" className="flex flex-wrap gap-2">
					{property.items.enum.map(option => (
						<Label
							key={option}
							className="flex cursor-pointer items-center gap-2 rounded-md border border-ink/10 px-3 py-2 font-normal capitalize leading-normal hover:bg-ink/[0.03]"
						>
							<Checkbox
								muted={state.showsDefault}
								checked={selected.includes(option)}
								onChange={event =>
									onChange(
										settingKey,
										event.target.checked
											? [...selected, option]
											: selected.filter(v => v !== option),
									)
								}
							/>
							{option}
						</Label>
					))}
				</div>
				{hint && <p className="text-xs text-zinc-500">{hint}</p>}
			</div>
		)
	}

	// A free-form list
	if (property.type === "array") {
		const list = Array.isArray(value) ? (value as string[]) : []
		return (
			<FieldShell settingKey={settingKey} required={required} state={state} error={error} hint={hint} wide>
				<TagsInput
					id={settingKey}
					aria-invalid={!!error}
					values={list}
					placeholder={placeholder ?? t("admin.commaSeparated")}
					onChange={next => onChange(settingKey, next)}
				/>
			</FieldShell>
		)
	}

	if (FADES.has(settingKey) && property.maximum !== undefined) {
		const shown = Number(unset ? (property.default ?? 0) : value)
		return (
			<FieldShell settingKey={settingKey} required={required} state={state} error={error} hint={property.description}>
				<TimeLength
					aria-label={labelFor(t, settingKey)}
					value={shown}
					max={property.maximum}
					shortest={property.minimum ?? 0}
					gray={state.showsDefault}
					onChange={ms => onChange(settingKey, ms)}
					beside={<span className="flex min-h-10 items-center text-sm text-zinc-400">{fadeText(t, shown)}</span>}
				/>
			</FieldShell>
		)
	}

	if (property.type === "number" || property.type === "integer") {
		return (
			<FieldShell settingKey={settingKey} required={required} state={state} error={error} hint={hint}>
				<Input
					id={settingKey}
					aria-invalid={!!error}
					type="number"
					numpad="calculator"
					placeholder={placeholder}
					step={property.type === "integer" ? 1 : "any"}
					min={property.minimum ?? property.exclusiveMinimum}
					max={property.maximum ?? property.exclusiveMaximum}
					value={value === undefined || value === null ? "" : String(value)}
					onChange={event =>
						onChange(
							settingKey,
							event.target.value === ""
								? undefined
								: Number(event.target.value),
						)
					}
				/>
			</FieldShell>
		)
	}

	return (
		<FieldShell settingKey={settingKey} required={required} state={state} error={error} hint={hint}>
			<Input
				id={settingKey}
				aria-invalid={!!error}
				type="text"
				placeholder={placeholder}
				value={value === undefined || value === null ? "" : String(value)}
				onChange={event => onChange(settingKey, event.target.value)}
			/>
		</FieldShell>
	)
}

/** Global bot settings and operational controls, restricted to administrators. */
export function AdministrationView() {
	const t = useT()
	const { data, error, isLoading, mutate } = useSWR(
		"/api/admin/settings",
		getAdminSettings,
	)
	// The schema is static for a given bot build, so it never needs revalidating
	const { data: schema, isLoading: isSchemaLoading } = useSWR<SettingSchema | null>(
		"/api/admin/settings/schema",
		getAdminSettingsSchema,
		{ revalidateOnFocus: false, revalidateIfStale: false },
	)
	const [settings, setSettings] = useState<GlobalSettings | null>(null)
	const [isSaving, setIsSaving] = useState(false)

	// Fresh data from the bot replaces the draft
	const [loaded, setLoaded] = useState(data)
	if (data !== loaded) {
		setLoaded(data)
		if (data) setSettings(data)
	}

	const required = useMemo(
		() => new Set(schema?.required ?? []),
		[schema],
	)

	// Every schema key, in group order, with unlisted ones collected at the end
	const sections = useMemo(() => {
		if (!schema) return []
		const known = new Set(GROUPS.flatMap(g => g.keys))
		const leftovers = Object.keys(schema.properties).filter(k => !known.has(k))
		return [
			...GROUPS.map(group => ({
				...group,
				keys: group.keys.filter(k => k in schema.properties),
			})),
			...(leftovers.length
				? [
						{
							title: "admin.group.other" as MessageKey,
							description: "admin.groupDesc.other" as MessageKey,
							keys: leftovers,
						},
					]
				: []),
		].filter(section => section.keys.length > 0)
	}, [schema])

	const errors = useMemo(() => {
		if (!schema || !settings) return {} as Record<string, string>
		const found: Record<string, string> = {}
		for (const [key, property] of Object.entries(schema.properties)) {
			const message = validate(t, key, property, settings[key], required.has(key))
			if (message) found[key] = message
		}
		return found
	}, [schema, settings, required, t])

	const changed =
		isSaving ||
		(!!data &&
			!!settings &&
			[...new Set([...Object.keys(data), ...Object.keys(settings)])].some(
				key => JSON.stringify(data[key]) !== JSON.stringify(settings[key]),
			))

	function update(key: string, value: unknown) {
		// Typed in and erased again, an unset field is as it was: nothing to save
		const next = value === "" && isUnset(data?.[key]) ? undefined : value
		setSettings(current =>
			current ? Object.assign({}, current, { [key]: next }) : current,
		)
	}

	async function reload(what: "reload" | "reloadSetting") {
		const commands = what === "reload"
		if (await postAction(what)) {
			notify.success(t(commands ? "admin.commandsReloaded" : "admin.settingsReloaded"), {
				description: t(commands ? "toast.discordSoon" : "admin.settingsReloadedHint"),
				icon: <RefreshCw />,
			})
		} else {
			notify.error(t(commands ? "admin.commandsReloadFailed" : "admin.settingsReloadFailed"), {
				description: t("toast.refused"),
				action: retry(t, () => void reload(what)),
			})
		}
	}

	async function save() {
		if (!settings) return
		const count = Object.keys(errors).length
		if (count > 0) {
			notify.warning(t("toast.check"), { description: t.plural("admin.fixInvalid", count) })
			return
		}
		// Only fields changed since the page loaded are sent. The bot keeps
		// every field a save leaves out, so another admin's save in between
		// is not overwritten with this page's older copy. Unset fields are
		// left out too, and the ones that had a value when the page loaded
		// are named so the bot removes them
		const values = Object.fromEntries(
			Object.entries(settings).filter(
				([key, value]) =>
					!isUnset(value) && JSON.stringify(value) !== JSON.stringify(data?.[key]),
			),
		) as GlobalSettings
		const unset = data
			? Object.keys(data).filter(key => !isUnset(data[key]) && isUnset(settings[key]))
			: []
		setIsSaving(true)
		const saved = await saveAdminSettings(values, unset)
		setIsSaving(false)
		if (saved) {
			const kept = unset.filter(key => !isUnset(saved[key]))
			notify[kept.length ? "warning" : "success"](t("admin.saved"), {
				description: kept.length
					? t("admin.savedCannotReset", { keys: kept.join(", ") })
					: t.plural("admin.savedCount", Object.keys(values).length + unset.length),
			})
			mutate()
		} else {
			notify.error(t("admin.saveFailed"), { description: t("toast.refused"), action: retry(t, () => void newest.current()) })
		}
	}
	// "Try again" saves what is in the form by then
	const newest = useRef(save)
	useEffect(() => {
		newest.current = save
	})

	// Also while it is tried again. A form that is open already stays
	if (!settings && (error || (!isLoading && !data))) {
		return <Notice tone="critical">{t("admin.loadFailed")}</Notice>
	}
	if (isLoading || isSchemaLoading || !settings) {
		return (
			<AdministrationSkeleton
				groups={GROUPS}
				intro={
					<>
						<p>
							{t("admin.introBefore")}<code>data/setting.json</code>{t("admin.introAfter")}
						</p>
						<p className="mt-2 text-zinc-500">
							<DefaultTick legend /> {t("admin.defaultLegend")}
						</p>
					</>
				}
			/>
		)
	}

	if (!schema) {
		return (
			<Notice tone="critical">
				{t("admin.schemaFailed")}<code>/api/admin/settings/schema</code>{t("admin.schemaFailedAfter")}
			</Notice>
		)
	}

	return (
		<div className="mx-auto max-w-5xl space-y-6 pb-8">
			<div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/10 pb-6">
				<div>
					<p className="text-sm font-medium text-violet-300">
						{t("overview.adminOnly")}
					</p>
					<h2 className="mt-1 text-3xl font-bold tracking-tight">
						{t("nav.administration")}
					</h2>
					<p className="mt-2 max-w-2xl text-sm text-zinc-400">
						{t("admin.introBefore")}<code>data/setting.json</code>{t("admin.introAfter")}
					</p>
					<p className="mt-2 max-w-2xl text-sm text-zinc-500">
						<DefaultTick legend /> {t("admin.defaultLegend")}
					</p>
				</div>
			</div>

			{sections.map(section => (
				<SettingSection
					key={section.title}
					title={t(section.title)}
					description={t(section.description)}
				>
					{section.keys.map(key => {
						// Its start and its length are one field, where the bot has both
						const oneWindow = "MAINTENANCE_TIME" in schema.properties && "MAINTENANCE_MINUTES" in schema.properties
						if (oneWindow && key === "MAINTENANCE_MINUTES") return null
						if (oneWindow && key === "MAINTENANCE_TIME") {
							const length = schema.properties.MAINTENANCE_MINUTES
							return (
								<MaintenanceWindow
									key={key}
									time={String(settings.MAINTENANCE_TIME ?? "")}
									minutes={Number(settings.MAINTENANCE_MINUTES ?? length.default ?? 15)}
									longest={length.maximum ?? 240}
									usual={required.has("MAINTENANCE_MINUTES") ? undefined : (length.default as number | undefined)}
									hint={[schema.properties.MAINTENANCE_TIME.description, length.description].filter(Boolean).join(" ")}
									error={errors.MAINTENANCE_TIME ?? errors.MAINTENANCE_MINUTES}
									onChange={change => {
										if ("time" in change) update("MAINTENANCE_TIME", change.time)
										if ("minutes" in change) update("MAINTENANCE_MINUTES", change.minutes)
									}}
								/>
							)
						}
						return (
							<SettingField
								key={key}
								settingKey={key}
								property={schema.properties[key]}
								value={settings[key]}
								required={required.has(key)}
								error={errors[key]}
								onChange={update}
							/>
						)
					})}
				</SettingSection>
			))}

			<SettingSection
				title={t("admin.operations")}
				description={t("admin.operationsDesc")}
			>
				<div className="flex flex-wrap gap-3 md:col-span-2">
					<Button
						variant="outline"
						onClick={() => void reload("reload")}
					>
						{t("admin.reloadCommands")}
					</Button>
					<Button
						variant="outline"
						onClick={() => void reload("reloadSetting")}
					>
						{t("admin.reloadSettings")}
					</Button>
					<ConfirmButton
						size="default"
						variant="destructive"
						label={t("admin.terminateBot")}
						title={t("admin.terminateTitle")}
						body={t("admin.terminateBody")}
						slide={{ label: t("admin.slideToTerminate"), done: t("admin.terminating") }}
						onConfirm={() => void postAction("exit")}
					/>
				</div>
			</SettingSection>

			{/* In reach wherever on this long page something was changed */}
			<Appear show={changed} className="pt-1" outer="sticky bottom-0 z-20 -mx-3 px-3">
				<div className="amhra-ring flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-zinc-950/95 p-3 pl-4 shadow-[0_8px_40px_-12px_var(--amhra-shade)] backdrop-blur-md [--amhra-ring-opacity:0.6]">
					<p className="text-sm text-zinc-300">{t("admin.unsaved")}</p>
					<div className="ml-auto flex gap-2">
						<Button variant="ghost" onClick={() => data && setSettings(data)}>
							{t("admin.discard")}
						</Button>
						<Button onClick={save} loading={isSaving}>
							{isSaving ? t("common.saving") : t("admin.save")}
						</Button>
					</div>
				</div>
			</Appear>
		</div>
	)
}
