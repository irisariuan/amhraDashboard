"use client"

import { useRef, useState } from "react"
import useSWR from "swr"
import { Check, Hash, Lock, Server, Trash2, UsersRound, Volume2 } from "lucide-react"
import { notify } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Segmented } from "@/components/ui/segmented"
import { LockIcon } from "@/components/shared/icons"
import { Switch, useSwitchActions } from "@/components/shared/toggle"
import {
	getManagedServers,
	getServerSettings,
	saveServerSettings,
	ServersUnsupported,
	type ManagedServer,
	type ServerSettingEntry,
	type ServerSettingsPatch,
	type ServerSettingsView as View,
	type ServerSettingValue,
	type GuildChannel,
} from "@/lib/api/servers"
import { cn } from "@/lib/utils"
import { ResetButton } from "@/components/shared/default-tick"
import { useT } from "@/components/i18n/i18n-provider"
import { LANG_NAMES } from "@/lib/i18n/config"
import { botText, hasMessage, type MessageKey, type T } from "@/lib/i18n/translate"
import { NUMBER_CONTROLS, Presets, SliderSetting, TimeSetting } from "./setting-controls"
import { ServerSettingsSkeleton, ServersSkeleton } from "./skeletons"
import { AiReviewSection, SongBansSection } from "./song-rules-view"
import { PlayLimitsSection } from "./play-limits-view"
import { LooksSection } from "./looks-section"
import { SongLinksSection } from "./song-links-section"
import { CommandsSection, RoleDot } from "./commands-view"
import { BlocksSection, ModLogSection } from "./moderation-view"
import { Combobox, MultiSelect } from "@/components/ui/combobox"
import { Notice } from "@/components/ui/notice"
import { Card } from "@/components/ui/card"
import { DataTable } from "@/components/ui/data-table"
import { Chip } from "@/components/ui/chip"
import { Empty } from "@/components/ui/empty"
import { Pill } from "@/components/ui/pill"
import { useConfirm } from "@/components/ui/confirm"
import { Label } from "@/components/ui/label"

/**
 * Settings a server sets for itself, in chunks, and who in it may change them.
 *
 * Three kinds of people land here. A web admin sees every server, joined or
 * not, plus "All servers", whose values every server starts from, and can lock
 * a setting so nobody below changes it. A server's administrators see their
 * server and choose which roles may change which chunks. Members with such a
 * role see the chunks they were given.
 *
 * A setting nobody set at this level carries the gray Default tick, as on the
 * Administration page, and says where its value comes from. Each change is
 * saved as it is made: there is no draft to lose. Every setting gets the
 * control that suits it: a switch for on and off, and for numbers what
 * setting-controls.tsx says.
 */

const GLOBAL = "global"

const LANGUAGES: Record<string, string> = LANG_NAMES

const FLAG_LABELS: Record<string, MessageKey> = {
	voice: "serverSet.chunkLabel.voice",
	chat: "serverSet.chunkLabel.chat",
	playback: "serverSet.chunkLabel.playback",
	starting: "serverSet.chunkLabel.starting",
	moderation: "serverSet.chunkLabel.moderation",
	dj: "serverSet.flagDj",
	players: "serverSet.flagPlayers",
	commands: "serverSet.flagCommands",
	bans: "serverSet.flagBans",
	roles: "serverSet.flagRoles",
}

const flagLabel = (t: T, flag: string) => (flag in FLAG_LABELS ? t(FLAG_LABELS[flag]) : flag)
/**
 * The bot's words for a setting, translated. For a number with a control of its
 * own they are always the dashboard's: the bot's name a unit, such as "(ms)",
 * which the control writes itself.
 */
function settingText(t: T, part: "setLabel" | "setDesc", entry: ServerSettingEntry, english: string) {
	const key = `serverSet.${part}.${entry.key}`
	return entry.key in NUMBER_CONTROLS && hasMessage(key) ? t(key) : botText(t, key, english)
}
const settingLabel = (t: T, entry: ServerSettingEntry) => settingText(t, "setLabel", entry, entry.label)
const settingDescription = (t: T, entry: ServerSettingEntry) => settingText(t, "setDesc", entry, entry.description)

type VoiceChannel = GuildChannel

/** A value as words, for the tick's label and placeholders */
function describe(
	t: T,
	entry: ServerSettingEntry,
	value: ServerSettingValue | null,
	channels: VoiceChannel[] = [],
): string {
	if (entry.type === "channel") {
		if (value === null) return t("serverSet.anyChannel")
		// One id from a bot that keeps a single 24/7 channel
		const ids = Array.isArray(value) ? value : [String(value)]
		if (ids.length > 1) return t("serverSet.nChannels", { n: ids.length })
		return channels.find(c => c.id === ids[0])?.name ?? t("serverSet.unknownChannel")
	}
	if (entry.type === "choices") {
		const chosen = Array.isArray(value) ? value : []
		return t("serverSet.nChosen", { n: chosen.length, max: entry.options?.length ?? 0 })
	}
	if (value === null) {
		if (entry.key === "language") return t("serverSet.eachMember")
		if (entry.type === "textChannels") return t("serverSet.everyChannel")
		if (entry.key === "maxVolume") return t("serverSet.noCap")
		return t("admin.none")
	}
	if (Array.isArray(value)) return value.length ? t("serverSet.nChannels", { n: value.length }) : t("serverSet.everyChannel")
	if (typeof value === "boolean") return value ? t("admin.on") : t("admin.off")
	if (entry.type === "textChannel") return t("serverSet.oneChannel")
	if (typeof value === "number" && entry.key in NUMBER_CONTROLS) return NUMBER_CONTROLS[entry.key].text(t, value)
	if (entry.type === "enum") return LANGUAGES[String(value)] ?? String(value)
	return String(value)
}

const DISCORD_ID = /^\d{5,25}$/

function serverName(t: T, server: ManagedServer) {
	const name = server.name ?? t("serverSet.serverN", { id: server.id })
	return server.joined ? name : t("serverSet.notJoined", { name })
}

/** Where an unset setting's value comes from, in a few words */
function sourceText(t: T, entry: ServerSettingEntry, scope: View["scope"], channels: VoiceChannel[] = []) {
	const value = describe(t, entry, entry.inherited, channels)
	if (scope === "server" && entry.inheritedFrom === "global") return t("serverSet.fromAll", { value })
	return t("serverSet.fromDefault", { value })
}

function DefaultTick({ label }: { label: string }) {
	const t = useT()
	return (
		<span
			className="inline-flex shrink-0 items-center gap-1 align-middle text-xs font-normal text-zinc-500"
			title={t("serverSet.notSetHere", { label })}
		>
			<Check className="h-3.5 w-3.5" aria-hidden="true" />
			<span>{label}</span>
		</span>
	)
}

function LockControl({
	entry,
	scope,
	canLock,
	onToggle,
}: {
	entry: ServerSettingEntry
	scope: View["scope"]
	canLock: boolean
	onToggle: () => void
}) {
	const t = useT()
	// A lock set for every server is taken off there, not on one server's page
	const fromAbove = scope === "server" && entry.locked === "global"
	if (!canLock || fromAbove) {
		if (!entry.locked) return null
		return (
			<Pill plain tone="warning">
				<Lock className="h-3 w-3" aria-hidden="true" />
				{fromAbove ? t("serverSet.lockedAll") : t("serverSet.lockedAdmin")}
			</Pill>
		)
	}
	const locked = entry.locked !== null
	return (
		<Button
			type="button"
			variant="ghost"
			size="icon-sm"
			aria-pressed={locked}
			aria-label={t(locked ? "serverSet.unlockN" : "serverSet.lockN", { label: settingLabel(t, entry) })}
			title={locked ? t("serverSet.lockedHint") : t("serverSet.lockHint")}
			onClick={onToggle}
			className={cn(
				"shrink-0",
				locked && "bg-amber-500/15 text-amber-300 shadow-[0_0_14px_-6px_rgba(251,191,36,0.6)] hover:bg-amber-500/25 hover:text-amber-200",
			)}
		>
			<LockIcon locked={locked} aria-hidden="true" />
		</Button>
	)
}

/** A number typed into, kept as a draft until it is left or Enter is pressed */
function NumberField({
	entry,
	placeholder,
	onCommit,
}: {
	entry: ServerSettingEntry
	placeholder: string
	onCommit: (value: number) => void
}) {
	const t = useT()
	const saved = entry.value === null ? "" : String(entry.value)
	const [draft, setDraft] = useState(saved)
	const [from, setFrom] = useState(saved)
	// A save, or a "use default", replaces what was typed
	if (saved !== from) {
		setFrom(saved)
		setDraft(saved)
	}
	const n = Number(draft)
	const error =
		draft === ""
			? null
			: !Number.isFinite(n)
				? t("admin.mustBeNumber")
				: entry.type === "integer" && !Number.isInteger(n)
					? t("admin.mustBeWhole")
					: entry.min !== null && n < entry.min
						? t("admin.mustBe", { range: t("admin.atLeast", { n: entry.min }) })
						: entry.max !== null && n > entry.max
							? t("admin.mustBe", { range: t("admin.atMost", { n: entry.max }) })
							: null
	const commit = () => {
		if (draft === "") return setDraft(saved)
		// Stays as it is, with a red edge, to be put right
		if (error) return
		if (draft !== saved) onCommit(n)
	}
	return (
		<>
			<Input
				id={`server-${entry.key}`}
				aria-label={settingLabel(t, entry)}
				type="number"
				numpad="calculator"
				inputMode="decimal"
				min={entry.min ?? undefined}
				max={entry.max ?? undefined}
				step={entry.type === "integer" ? 1 : "any"}
				placeholder={placeholder}
				disabled={!entry.editable}
				value={draft}
				aria-invalid={!!error}
				onChange={event => setDraft(event.target.value)}
				onBlur={commit}
				onKeyDown={event => {
					if (event.key === "Enter") event.currentTarget.blur()
				}}
			/>
			{error && <p className="text-xs text-red-400">{error}</p>}
		</>
	)
}

/** A number, with the control that suits it */
function NumberSetting({ entry, onSet }: { entry: ServerSettingEntry; onSet: (value: number) => void | Promise<unknown> }) {
	const t = useT()
	const control = entry.key in NUMBER_CONTROLS ? NUMBER_CONTROLS[entry.key] : undefined
	const unset = entry.value === null
	const now = entry.value ?? entry.inherited
	const value = typeof now === "number" ? now : null
	const label = settingLabel(t, entry)
	const shared = { label, unset, disabled: !entry.editable, onSave: onSet }
	if (control?.kind === "slider" && entry.max !== null)
		return <SliderSetting {...shared} value={value} min={entry.min ?? 0} max={entry.max} control={control} none={describe(t, entry, null)} />
	if (control?.kind === "time" && entry.max !== null && value !== null)
		return <TimeSetting {...shared} value={value} max={entry.max} control={control} />
	const field = <NumberField entry={entry} placeholder={describe(t, entry, entry.inherited)} onCommit={onSet} />
	if (control?.kind !== "count" || value === null) return field
	return (
		<div className="space-y-2">
			<Presets
				label={label}
				value={value}
				presets={control.presets}
				text={preset => control.text(t, preset)}
				gray={unset}
				disabled={!entry.editable}
				onPick={preset => void onSet(preset)}
			/>
			<div className="max-w-40">{field}</div>
		</div>
	)
}

/** One channel, or a set of text channels, picked from the server's list */
function ChannelField({
	entry,
	channels,
	placeholder = "",
	onSet,
	onUnset,
}: {
	entry: ServerSettingEntry
	channels: GuildChannel[]
	/** What stands there while none is picked */
	placeholder?: string
	onSet: (value: ServerSettingValue) => void | Promise<unknown>
	onUnset: () => void | Promise<unknown>
}) {
	const t = useT()
	const id = `server-${entry.key}`
	// What was picked last, until every save is through: picks can come faster than answers
	const [draft, setDraft] = useState<string[] | null>(null)
	const saving = useRef(0)
	const pickAll = async (values: string[]) => {
		setDraft(values)
		saving.current++
		try {
			await (values.length ? onSet(values) : onUnset())
		} finally {
			// Also when it failed, so the list never shows what was not saved
			if (--saving.current === 0) setDraft(null)
		}
	}
	const chosen = draft ?? (Array.isArray(entry.value) ? entry.value : typeof entry.value === "string" ? [entry.value] : [])
	const known = new Set(channels.map(channel => channel.id))
	const voice = entry.type === "channel"
	const Icon = voice ? Volume2 : Hash
	// 24/7 channels take one bot each, so there can be as many as the server has
	// bots. With only the main bot, or a bot that keeps a single one, pick one.
	const limit = voice ? (entry.max ?? 1) : Infinity
	const several = entry.type === "textChannels" || (voice && (limit > 1 || chosen.length > 1))
	const full = several && chosen.length >= limit
	const listed: GuildChannel[] = [
		// Chosen before and gone from the server since
		...chosen.filter(channelId => !known.has(channelId)).map(channelId => ({ id: channelId, name: voice ? t("serverSet.unknownChannel") : channelId })),
		...channels,
	]
	const options = listed.map(channel => ({
		value: channel.id,
		label: channel.name,
		section: channel.category ? { key: channel.category.id, title: channel.category.name } : undefined,
		icon: <Icon className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />,
		disabled: full && !chosen.includes(channel.id),
	}))
	const shared = { id, options, disabled: !entry.editable }
	const picker = !several ? (
		<Combobox
			{...shared}
			clearable
			placeholder={placeholder}
			value={chosen[0] ?? ""}
			onValueChange={value => (value ? onSet(value) : onUnset())}
		/>
	) : (
		<MultiSelect
			{...shared}
			aria-label={t("serverSet.addChannel")}
			placeholder={(voice && placeholder) || t("serverSet.addChannel")}
			values={chosen}
			onValuesChange={pickAll}
		/>
	)
	if (!voice || entry.max === null) return picker
	return (
		<div className="space-y-1.5">
			{picker}
			<p className="text-xs text-zinc-400">{t("serverSet.channelSlots", { n: chosen.length, max: limit })}</p>
		</div>
	)
}

/** A setting that takes any number of its options, none included: a box for each */
function ChoicesField({ entry, onSet }: { entry: ServerSettingEntry; onSet: (value: ServerSettingValue) => void | Promise<unknown> }) {
	const t = useT()
	const unset = entry.value === null
	// What was ticked last, until every save is through: ticks can come faster than answers
	const [draft, setDraft] = useState<string[] | null>(null)
	const saving = useRef(0)
	const save = async (values: string[]) => {
		setDraft(values)
		saving.current++
		try {
			await onSet(values)
		} finally {
			// Also when it failed, so the boxes never show what was not saved
			if (--saving.current === 0) setDraft(null)
		}
	}
	const value = draft ?? (unset ? entry.inherited : entry.value)
	const chosen = Array.isArray(value) ? value : []
	const gray = unset && draft === null
	return (
		<div id={`server-${entry.key}`} role="group" aria-label={settingLabel(t, entry)} className="grid">
			{(entry.options ?? []).map(option => (
				<label key={option} className="flex items-start gap-2.5 py-1 text-sm text-zinc-200">
					<Checkbox
						className="mt-0.5"
						disabled={!entry.editable}
						muted={gray}
						checked={chosen.includes(option)}
						// As for the single boxes: the first click on a gray one keeps the shown choice
						onChange={event =>
							void save(gray ? chosen : event.target.checked ? [...chosen, option] : chosen.filter(other => other !== option))
						}
					/>
					<span>{botText(t, `serverSet.choice.${entry.key}.${option}`, entry.optionLabels?.[option] ?? option)}</span>
				</label>
			))}
		</div>
	)
}

function SettingRow({
	entry,
	scope,
	canLock,
	textChannels,
	channels = [],
	onSet,
	onUnset,
	onToggleLock,
}: {
	entry: ServerSettingEntry
	scope: View["scope"]
	canLock: boolean
	/** The server's text channels, for the text channel settings (moderation) */
	textChannels: { id: string; name: string }[]
	/** The server's voice channels, for a setting that picks some (24/7 mode) */
	channels?: VoiceChannel[]
	onSet: (value: ServerSettingValue) => void | Promise<unknown>
	onUnset: () => void | Promise<unknown>
	onToggleLock: () => void
}) {
	const t = useT()
	const unset = entry.value === null
	const id = `server-${entry.key}`
	// Unset, the switch shows the inherited value in gray. The first click keeps
	// that value as this level's own choice; later clicks flip it, and a drag
	// names the side it ends on. The same rule as on the Settings page.
	const on = Boolean(unset ? entry.inherited : entry.value)
	const now = entry.value ?? entry.inherited
	const flip = (value: boolean, dragged?: boolean) => void onSet(unset && !dragged ? on : value)
	const box = useRef<HTMLDivElement>(null)
	useSwitchActions(box, {
		checked: on,
		disabled: !entry.editable,
		onChange: flip,
		onReset: unset ? undefined : () => void onUnset(),
	})
	// Locked for every server, a server's own value is not the one in use
	const overridden = scope === "server" && entry.locked === "global" && !unset
	const listensEverywhere = scope === "global" && entry.key === "voiceCommands"
	const header = (
		<div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1">
			<Label
				// Sliders and rows of buttons are named by themselves
				htmlFor={entry.key in NUMBER_CONTROLS || entry.type === "enum" ? undefined : id}
				className="flex min-w-0 flex-1 basis-28 flex-wrap items-center gap-x-2 gap-y-1 leading-normal text-zinc-100"
			>
				<span>{settingLabel(t, entry)}</span>
				{unset && <DefaultTick label={sourceText(t, entry, scope, channels)} />}
			</Label>
			<span className="ml-auto flex items-center gap-1">
				{!unset && entry.editable && (
					<ResetButton onReset={() => void onUnset()} />
				)}
				<LockControl entry={entry} scope={scope} canLock={canLock} onToggle={onToggleLock} />
			</span>
		</div>
	)
	const hint = (
		<p className="text-xs text-zinc-500">
			{settingDescription(t, entry)}
			{overridden && (
				<span className="text-amber-300/80">
					{" "}
					{t("serverSet.inUseNow", { value: describe(t, entry, entry.effective, channels) })}
				</span>
			)}
			{listensEverywhere && <span className="block text-amber-300/80">{t("serverSet.listenEverywhere")}</span>}
			{entry.note && (
				<span className="block text-amber-300/80">{botText(t, `serverSet.note.${entry.note.code}`, entry.note.text)}</span>
			)}
		</p>
	)

	if (entry.type === "boolean") {
		return (
			<div ref={box} className="flex items-start gap-3 rounded-lg border border-ink/10 p-3 transition-colors hover:bg-ink/[0.03]">
				<div className="min-w-0 flex-1 space-y-1">
					{header}
					{hint}
				</div>
				<Switch id={id} className="mt-0.5" label={settingLabel(t, entry)} checked={on} gray={unset} disabled={!entry.editable} onChange={flip} />
			</div>
		)
	}

	return (
		<div className="space-y-1.5 rounded-lg border border-ink/10 p-3">
			{header}
			{entry.type === "textChannel" || entry.type === "textChannels" ? (
				<ChannelField entry={entry} channels={textChannels} placeholder={t("serverSet.noChannel")} onSet={onSet} onUnset={onUnset} />
			) : entry.type === "channel" ? (
				<ChannelField
					entry={entry}
					channels={channels}
					placeholder={describe(t, entry, entry.inherited, channels)}
					onSet={onSet}
					onUnset={onUnset}
				/>
			) : entry.type === "choices" ? (
				<ChoicesField entry={entry} onSet={onSet} />
			) : entry.type === "enum" ? (
				<Segmented<string | null>
					wrap
					aria-label={settingLabel(t, entry)}
					value={typeof now === "string" ? now : null}
					options={(entry.options ?? []).map(option => ({ value: option, label: LANGUAGES[option] ?? option }))}
					muted={unset}
					keeps={unset}
					disabled={!entry.editable}
					onChange={option => option !== null && void onSet(option)}
				/>
			) : (
				<NumberSetting entry={entry} onSet={onSet} />
			)}
			{hint}
		</div>
	)
}

/** Which roles may change which chunks, a flag at a time */
function RolesSection({
	view,
	onSave,
}: {
	view: View
	/** The roles that changed, each with its whole new list of flags */
	onSave: (changed: Record<string, string[]>) => void
}) {
	const t = useT()
	const names = new Map(view.guildRoles.map(role => [role.id, role]))
	const listed = Object.keys(view.roles)
	const editable = view.canManageRoles

	const toggle = (roleId: string, flag: string, on: boolean) => {
		const flags = new Set(view.roles[roleId] ?? [])
		if (on) flags.add(flag)
		else flags.delete(flag)
		onSave({ [roleId]: [...flags] })
	}
	const remove = (roleId: string) => onSave({ [roleId]: [] })
	// A new role starts with nothing ticked, so it is kept here until it has a flag
	const [pending, setPending] = useState<string[]>([])
	const [shownRole, setShownRole] = useState<string>()
	const rows = [...listed, ...pending.filter(id => !listed.includes(id))]
	const free = view.guildRoles.filter(role => !rows.includes(role.id))
	const add = (roleId: string) => {
		if (!rows.includes(roleId)) setPending(current => [...current, roleId])
		setShownRole(roleId)
	}

	return (
		<Card icon={<UsersRound aria-hidden />} title={t("serverSet.rolesTitle")} hint={t("serverSet.rolesIntro")}>

			{rows.length === 0 ? (
				<Empty small icon={<UsersRound />} title={t("serverSet.noRoles")} />
			) : (
				<DataTable
					rows={rows}
					rowKey={roleId => roleId}
					reveal={shownRole}
					sorts={[{ id: "name", label: t("table.colName"), value: roleId => names.get(roleId)?.name }]}
					item={roleId => {
						const role = names.get(roleId)
						const label = role?.name ?? t("serverSet.roleN", { id: roleId })
						return (
							<>
								<div className="mb-2 flex min-h-8 items-center gap-2">
									<RoleDot color={role?.color} />
									<span className="min-w-0 flex-1 break-words text-sm font-medium text-zinc-100">{label}</span>
									{editable && (
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											aria-label={t("tracks.removeTitle", { title: label })}
											title={t("common.remove")}
											onClick={() => {
												setPending(current => current.filter(id => id !== roleId))
												if (roleId in view.roles) remove(roleId)
											}}
											className="shrink-0 text-zinc-400 hover:text-red-300"
										>
											<Trash2 aria-hidden />
										</Button>
									)}
								</div>
								<div role="group" aria-label={label} className="flex flex-wrap gap-2">
									{view.roleFlags.map(flag => {
										const on = view.roles[roleId]?.includes(flag) ?? false
										return (
											<Chip key={flag} on={on} disabled={!editable} onClick={() => toggle(roleId, flag, !on)}>
												{flagLabel(t, flag)}
											</Chip>
										)
									})}
								</div>
							</>
						)
					}}
				/>
			)}

			{editable && (
				<Combobox
					className="mt-4 max-w-sm"
					aria-label={t("serverSet.addRole")}
					placeholder={t("serverSet.addRolePlaceholder")}
					disabled={view.joined && !free.length}
					options={free.map(role => ({ value: role.id, label: role.name, icon: <RoleDot color={role.color} /> }))}
					value=""
					onValueChange={add}
					// Not joined, there is no list of roles to pick from
					{...(!view.joined && {
						own: typed => (DISCORD_ID.test(typed) ? { value: typed, label: t("serverSet.useAsId", { id: typed }) } : null),
						tip: t("serverSet.roleTip"),
					})}
				/>
			)}
		</Card>
	)
}

function ServerSettings({ id }: { id: string }) {
	const t = useT()
	const { data: view, error, isLoading, mutate } = useSWR(
		["/api/servers/settings", id],
		() => getServerSettings(id),
	)

	const { ask, box } = useConfirm()

	if (isLoading) return <ServerSettingsSkeleton />
	if (error || !view) {
		return (
			<Notice tone="critical">
				{t("serverSet.loadFailed")}
			</Notice>
		)
	}

	const save = async (patch: ServerSettingsPatch) => {
		const result = await saveServerSettings(id, patch)
		if ("error" in result) {
			notify.error(t("common.saveFailed"), { description: result.error })
			// Shows what the bot still holds, where a control moved ahead of it
			void mutate()
			return
		}
		await mutate(result.view, { revalidate: false })
	}

	// Only the changed roles go, so two people editing different roles keep both edits
	const saveRoles = async (changed: Record<string, string[]>) => {
		const result = await saveServerSettings(id, { rolePatch: changed })
		if ("error" in result) {
			notify.error(t("common.saveFailed"), { description: result.error })
			void mutate()
			return
		}
		const same = (a: string[], b: string[]) => a.length === b.length && a.every(flag => b.includes(flag))
		const applied = Object.entries(changed).every(([roleId, flags]) =>
			same(result.view.roles[roleId] ?? [], flags),
		)
		if (applied) return void (await mutate(result.view, { revalidate: false }))
		// An older bot ignores rolePatch: send the whole table, as before,
		// built from the roles it just returned so others' newer edits stay
		const whole = { ...result.view.roles, ...changed }
		for (const roleId of Object.keys(changed)) if (whole[roleId].length === 0) delete whole[roleId]
		await save({ roles: whole })
	}

	// Blocks are for either of them to see, the log for the Moderation chunk alone
	const moderation = view.chunks.some(chunk => chunk.id === "moderation" && chunk.editable)
	const commands = view.actor.webAdmin || view.actor.admin || view.actor.flags.includes("commands")
	const locked = view.serverLocked ?? view.settings.filter(e => e.locked === view.scope).map(e => e.key)
	const toggleLock = (key: string) => {
		// Locked on for all servers, even servers that turned it off listen: ask first
		const locking = !locked.includes(key)
		const listenAll =
			locking &&
			view.scope === "global" &&
			key === "voiceCommands" &&
			view.settings.find(e => e.key === key)?.effective === true
		const go = () => void save({ locked: locking ? [...locked, key] : locked.filter(k => k !== key) })
		if (!listenAll) return go()
		ask({ title: t("serverSet.lockListenTitle"), body: t("serverSet.lockListenAsk"), label: t("serverSet.lock"), yes: go })
	}

	return (
		<div className="space-y-6">
			{box}
			{view.scope === "server" && !view.joined && (
				<Notice>{t("serverSet.notInServer")}</Notice>
			)}

			{view.chunks.map(chunk => {
				// A channel is one server's own: there is none to pick for every server
				const entries = view.settings.filter(
					entry =>
						entry.chunk === chunk.id &&
						!(
							view.scope === "global" &&
							(entry.type === "channel" || entry.type === "textChannel" || entry.type === "textChannels")
						),
				)
				if (entries.length === 0) return null
				return (
					<Card
						key={chunk.id}
						title={botText(t, `serverSet.chunkLabel.${chunk.id}`, chunk.label)}
						hint={botText(t, `serverSet.chunkDesc.${chunk.id}`, chunk.description)}
						action={!chunk.editable && <Pill plain>{t("serverSet.viewOnly")}</Pill>}
					>
						<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
							{entries.map(entry => (
								<SettingRow
									key={entry.key}
									// Locked for all servers, a value set here would never be used
									entry={
										view.scope === "server" && entry.locked === "global"
											? { ...entry, editable: false }
											: entry
									}
									scope={view.scope}
									canLock={view.canLock}
									textChannels={view.guildChannels ?? []}
									channels={view.voiceChannels}
									onSet={value => {
										// Listening in every server is privacy-sensitive: ask before turning it on
										const everywhere =
											view.scope === "global" &&
											entry.key === "voiceCommands" &&
											value === true &&
											entry.effective !== true
										const go = () => save({ values: { [entry.key]: value } })
										if (!everywhere) return go()
										ask({
											title: t("serverSet.turnOnAsk"),
											body: t("serverSet.listenEverywhere"),
											label: t("serverSet.turnOn"),
											yes: () => void go(),
										})
									}}
									onUnset={() => save({ $unset: [entry.key] })}
									onToggleLock={() => toggleLock(entry.key)}
								/>
							))}
						</div>
					</Card>
				)
			})}

			{view.scope === "server" && (
				<RolesSection view={view} onSave={changed => void saveRoles(changed)} />
			)}

			{commands && <CommandsSection id={id} server={view} />}

			<SongBansSection id={id} />
			<PlayLimitsSection id={id} />
			<AiReviewSection id={id} />
			{(moderation || commands) && <BlocksSection id={id} />}
			{moderation && view.scope === "server" && <ModLogSection id={id} />}
		</div>
	)
}

/** `editsLooks`: may set the player's fonts and colours, which are the same on every server */
export function ServerSettingsView({ editsLooks }: { editsLooks: boolean }) {
	const t = useT()
	const { data, error, isLoading } = useSWR("/api/servers", getManagedServers, {
		shouldRetryOnError: false,
	})
	const [chosen, setChosen] = useState<string | null>(null)
	// Servers a web admin opened by ID, which the bot does not list until saved
	const [extra, setExtra] = useState<ManagedServer[]>([])

	const legend = (
		<p className="mt-2 max-w-2xl text-sm text-zinc-500">
			<DefaultTick label={t("admin.default")} /> {t("serverSet.defaultLegend")}
		</p>
	)
	if (isLoading) return <ServersSkeleton legend={legend} />
	if (error instanceof ServersUnsupported) {
		return (
			<Notice tone="critical">
				{t("serverSet.tooOld")}
			</Notice>
		)
	}
	if (error || !data) {
		return <Notice tone="critical">{t("serverSet.serversFailed")}</Notice>
	}

	const servers = [
		...data.content,
		...extra.filter(server => !data.content.some(known => known.id === server.id)),
	]
	const id = chosen ?? (data.webAdmin ? GLOBAL : (servers[0]?.id ?? (editsLooks ? GLOBAL : null)))

	const options = [
		...(data.webAdmin || editsLooks ? [{ value: GLOBAL, label: t("admins.flag.servers") }] : []),
		...servers.map(server => ({ value: server.id, label: serverName(t, server), hint: server.name ? server.id : undefined })),
	]

	return (
		<div className="mx-auto max-w-5xl space-y-6 pb-8">
			<div className="border-b border-ink/10 pb-6">
				<p className="text-sm font-medium text-violet-300">
					{data.webAdmin ? t("serverSet.eyebrowAdmin") : t("serverSet.eyebrowServer")}
				</p>
				<h2 className="mt-1 text-3xl font-bold tracking-tight">{t("nav.servers")}</h2>
				<p className="mt-2 max-w-2xl text-sm text-zinc-400">
					{data.webAdmin
						? t("serverSet.introAdmin")
						: t("serverSet.introServer")}
				</p>
				{legend}

				<Combobox
					className="mt-5 max-w-sm"
					aria-label={t("overview.colServer")}
					placeholder={options.length ? t("serverSet.searchServer") : t("serverSet.noServers")}
					disabled={!options.length}
					options={options}
					value={id ?? ""}
					onValueChange={value => {
						if (!options.some(option => option.value === value)) {
							setExtra(current => [...current, { id: value, name: null, joined: false }])
						}
						setChosen(value)
					}}
					// A web admin may open any server, also one the bot does not list
					{...(data.webAdmin && {
						own: typed => (DISCORD_ID.test(typed) ? { value: typed, label: t("serverSet.useAsId", { id: typed }) } : null),
						tip: t("serverSet.serverTip"),
					})}
				/>
			</div>

			{id === GLOBAL && editsLooks && <LooksSection />}
			{id === GLOBAL && editsLooks && <SongLinksSection />}
			{id ? (
				// Who may only set the looks has nothing else for all servers
				(id !== GLOBAL || data.webAdmin) && <ServerSettings key={id} id={id} />
			) : (
				<Empty icon={<Server />} title={t("serverSet.noManaged")} />
			)}
		</div>
	)
}
