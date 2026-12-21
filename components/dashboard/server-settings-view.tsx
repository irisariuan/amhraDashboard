"use client"

import { useState } from "react"
import useSWR from "swr"
import { Check, Lock, LockOpen, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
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
} from "@/lib/api/servers"
import { cn } from "@/lib/utils"
import { useT } from "@/components/i18n/i18n-provider"
import { LANG_NAMES } from "@/lib/i18n/config"
import { botText, type MessageKey, type T } from "@/lib/i18n/translate"
import { LoadingBlock } from "@/components/shared/spinner"
import { AiReviewSection, SongBansSection } from "./song-rules-view"
import { PlayLimitsSection } from "./play-limits-view"
import { BlocksSection, ModLogSection } from "./moderation-view"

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
 * saved as it is made: there is no draft to lose.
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
	roles: "serverSet.flagRoles",
}

const flagLabel = (t: T, flag: string) => (flag in FLAG_LABELS ? t(FLAG_LABELS[flag]) : flag)
const settingLabel = (t: T, entry: ServerSettingEntry) =>
	botText(t, `serverSet.setLabel.${entry.key}`, entry.label)
const settingDescription = (t: T, entry: ServerSettingEntry) =>
	botText(t, `serverSet.setDesc.${entry.key}`, entry.description)

type VoiceChannel = { id: string; name: string }

/** A value as words, for the tick's label and placeholders */
function describe(
	t: T,
	entry: ServerSettingEntry,
	value: ServerSettingValue | null,
	channels: VoiceChannel[] = [],
): string {
	if (entry.type === "channel") {
		if (value === null) return t("serverSet.anyChannel")
		const channel = channels.find(c => c.id === value)
		return channel ? `🔊 ${channel.name}` : t("serverSet.unknownChannel")
	}
	if (value === null) {
		if (entry.key === "language") return t("serverSet.eachMember")
		if (entry.type === "textChannels") return t("serverSet.everyChannel")
		return t("admin.none")
	}
	if (Array.isArray(value)) return value.length ? t("serverSet.nChannels", { n: value.length }) : t("serverSet.everyChannel")
	if (typeof value === "boolean") return value ? t("admin.on") : t("admin.off")
	if (entry.type === "textChannel") return t("serverSet.oneChannel")
	if (entry.type === "enum") return LANGUAGES[String(value)] ?? String(value)
	return String(value)
}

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
			<span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300">
				<Lock className="h-3 w-3" aria-hidden="true" />
				{fromAbove ? t("serverSet.lockedAll") : t("serverSet.lockedAdmin")}
			</span>
		)
	}
	const locked = entry.locked !== null
	return (
		<button
			type="button"
			aria-pressed={locked}
			aria-label={t(locked ? "serverSet.unlockN" : "serverSet.lockN", { label: settingLabel(t, entry) })}
			title={locked ? t("serverSet.lockedHint") : t("serverSet.lockHint")}
			onClick={onToggle}
			className={cn(
				"grid h-7 w-7 shrink-0 place-items-center rounded-md border outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-sky-300/60",
				locked
					? "border-amber-400/30 bg-amber-500/15 text-amber-300 shadow-[0_0_14px_-6px_rgba(251,191,36,0.6)] hover:bg-amber-500/25 hover:text-amber-200"
					: "border-transparent text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200",
			)}
		>
			{locked ? (
				<Lock className="h-3.5 w-3.5" aria-hidden="true" />
			) : (
				<LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
			)}
		</button>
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
		if (draft === "" || error) return setDraft(saved)
		if (draft !== saved) onCommit(n)
	}
	return (
		<>
			<Input
				id={`server-${entry.key}`}
				type="number"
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

/** One text channel, or a set of them, picked from the server's list */
function ChannelField({
	entry,
	channels,
	onSet,
	onUnset,
}: {
	entry: ServerSettingEntry
	channels: { id: string; name: string }[]
	onSet: (value: ServerSettingValue) => void
	onUnset: () => void
}) {
	const t = useT()
	const id = `server-${entry.key}`
	const names = new Map(channels.map(channel => [channel.id, channel.name]))
	const label = (channelId: string) => `#${names.get(channelId) ?? channelId}`
	if (entry.type === "textChannel") {
		const NONE = "-"
		return (
			<Select
				key={String(entry.value)}
				value={typeof entry.value === "string" ? entry.value : NONE}
				onValueChange={value => (value === NONE ? onUnset() : onSet(value))}
				disabled={!entry.editable}
			>
				<SelectTrigger id={id}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={NONE}>{t("serverSet.noChannel")}</SelectItem>
					{typeof entry.value === "string" && !names.has(entry.value) && (
						<SelectItem value={entry.value}>{label(entry.value)}</SelectItem>
					)}
					{channels.map(channel => (
						<SelectItem key={channel.id} value={channel.id}>
							#{channel.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		)
	}
	const chosen = Array.isArray(entry.value) ? entry.value : []
	const free = channels.filter(channel => !chosen.includes(channel.id))
	return (
		<div className="space-y-2">
			{chosen.length > 0 && (
				<ul className="flex flex-wrap gap-1.5">
					{chosen.map(channelId => (
						<li
							key={channelId}
							className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 py-0.5 pl-2 pr-1 text-xs text-violet-200"
						>
							{label(channelId)}
							{entry.editable && (
								<button
									type="button"
									aria-label={t("serverSet.removeChannel", { name: label(channelId) })}
									onClick={() => {
										const next = chosen.filter(other => other !== channelId)
										if (next.length) onSet(next)
										else onUnset()
									}}
									className="grid h-5 w-5 place-items-center rounded-full hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
								>
									<X className="h-3 w-3" aria-hidden="true" />
								</button>
							)}
						</li>
					))}
				</ul>
			)}
			{entry.editable && (
				<Select key={chosen.join(",")} onValueChange={value => onSet([...chosen, value])} disabled={free.length === 0}>
					<SelectTrigger id={id} aria-label={t("serverSet.addChannel")}>
						<SelectValue placeholder={t("serverSet.addChannel")} />
					</SelectTrigger>
					<SelectContent>
						{free.map(channel => (
							<SelectItem key={channel.id} value={channel.id}>
								#{channel.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}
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
	/** The server's voice channels, for a setting that picks one (24/7 mode) */
	channels?: VoiceChannel[]
	onSet: (value: ServerSettingValue) => void
	onUnset: () => void
	onToggleLock: () => void
}) {
	const t = useT()
	const unset = entry.value === null
	const id = `server-${entry.key}`
	// Locked for every server, a server's own value is not the one in use
	const overridden = scope === "server" && entry.locked === "global" && !unset
	const listensEverywhere = scope === "global" && entry.key === "voiceCommands"
	const header = (
		<div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1">
			<label
				htmlFor={id}
				className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-zinc-100"
			>
				<span>{settingLabel(t, entry)}</span>
				{unset && <DefaultTick label={sourceText(t, entry, scope, channels)} />}
			</label>
			<span className="flex items-center gap-1">
				{!unset && entry.editable && (
					<button
						type="button"
						onClick={onUnset}
						className="shrink-0 rounded px-1.5 py-1 text-xs text-zinc-400 underline-offset-2 hover:text-zinc-200 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
					>
						{t("admin.useDefault")}
					</button>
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
		// Unset, the box shows the inherited value in gray. The first click
		// keeps that value as this level's own choice; later clicks flip it.
		// The same rule as the Administration page.
		const checked = unset ? Boolean(entry.inherited) : Boolean(entry.value)
		return (
			<div className="flex min-h-16 items-start gap-3 rounded-lg border border-white/10 p-3 transition-colors hover:bg-white/[0.03]">
				<input
					id={id}
					type="checkbox"
					disabled={!entry.editable}
					className={cn(
						"mt-1.5 h-4 w-4 shrink-0 cursor-pointer disabled:cursor-not-allowed",
						unset ? "accent-zinc-500 opacity-60" : "accent-violet-500",
					)}
					checked={checked}
					onChange={event => onSet(unset ? Boolean(entry.inherited) : event.target.checked)}
				/>
				<div className="min-w-0 flex-1 space-y-1">
					{header}
					{hint}
				</div>
			</div>
		)
	}

	return (
		<div className="space-y-1.5 rounded-lg border border-white/10 p-3">
			{header}
			{entry.type === "textChannel" || entry.type === "textChannels" ? (
				<ChannelField entry={entry} channels={textChannels} onSet={onSet} onUnset={onUnset} />
			) : entry.type === "channel" ? (
				<Select
					// Radix keeps the last value shown when it goes back to none
					key={String(entry.value)}
					value={entry.value === null ? undefined : String(entry.value)}
					onValueChange={onSet}
					disabled={!entry.editable}
				>
					<SelectTrigger id={id}>
						<SelectValue placeholder={describe(t, entry, entry.inherited, channels)}>
							{entry.value === null ? undefined : describe(t, entry, entry.value, channels)}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{channels.map(channel => (
							<SelectItem key={channel.id} value={channel.id}>
								🔊 {channel.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			) : entry.type === "enum" ? (
				<Select
					// Radix keeps the last value shown when it goes back to none
					key={String(entry.value)}
					value={entry.value === null ? undefined : String(entry.value)}
					onValueChange={onSet}
					disabled={!entry.editable}
				>
					<SelectTrigger id={id}>
						<SelectValue placeholder={describe(t, entry, entry.inherited)} />
					</SelectTrigger>
					<SelectContent>
						{(entry.options ?? []).map(option => (
							<SelectItem key={option} value={option}>
								{LANGUAGES[option] ?? option}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			) : (
				<NumberField
					entry={entry}
					placeholder={describe(t, entry, entry.inherited)}
					onCommit={onSet}
				/>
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
	const [adding, setAdding] = useState("")
	const names = new Map(view.guildRoles.map(role => [role.id, role]))
	const listed = Object.keys(view.roles)
	const free = view.guildRoles.filter(role => !(role.id in view.roles))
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
	const rows = [...listed, ...pending.filter(id => !listed.includes(id))]
	const add = (roleId: string) => {
		if (!/^\d{5,25}$/.test(roleId)) return toast(t("serverSet.notRoleId"))
		if (!rows.includes(roleId)) setPending(current => [...current, roleId])
		setAdding("")
	}

	return (
		<section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
			<div className="mb-5">
				<h3 className="text-base font-semibold text-zinc-100">{t("serverSet.rolesTitle")}</h3>
				<p className="mt-1 text-sm text-zinc-400">
					{t("serverSet.rolesIntro")}
				</p>
			</div>

			{rows.length === 0 ? (
				<p className="text-sm text-zinc-500">
					{t("serverSet.noRoles")}
				</p>
			) : (
				<div className="-mx-2 overflow-x-auto">
					<table className="w-full min-w-[34rem] text-sm">
						<thead>
							<tr className="text-left text-xs text-zinc-500">
								<th className="px-2 py-2 font-medium">{t("serverSet.role")}</th>
								{view.roleFlags.map(flag => (
									<th key={flag} className="px-2 py-2 text-center font-medium">
										{flagLabel(t, flag)}
									</th>
								))}
								<th className="w-10" />
							</tr>
						</thead>
						<tbody>
							{rows.map(roleId => {
								const role = names.get(roleId)
								const label = role?.name ?? t("serverSet.roleN", { id: roleId })
								return (
									<tr key={roleId} className="border-t border-white/5">
										<td className="px-2 py-2">
											<span className="inline-flex items-center gap-2">
												<span
													aria-hidden="true"
													className="h-2.5 w-2.5 shrink-0 rounded-full"
													style={{
														backgroundColor:
															role && role.color !== "#000000" ? role.color : "#71717a",
													}}
												/>
												<span className="break-all">{label}</span>
											</span>
										</td>
										{view.roleFlags.map(flag => (
											<td key={flag} className="px-2 py-2 text-center">
												<input
													type="checkbox"
													className="h-4 w-4 cursor-pointer accent-violet-500 disabled:cursor-not-allowed"
													aria-label={`${label}: ${flagLabel(t, flag)}`}
													disabled={!editable}
													checked={view.roles[roleId]?.includes(flag) ?? false}
													onChange={event => toggle(roleId, flag, event.target.checked)}
												/>
											</td>
										))}
										<td className="px-2 py-2 text-right">
											{editable && (
												<button
													type="button"
													aria-label={t("tracks.removeTitle", { title: label })}
													title={t("common.remove")}
													onClick={() => {
														setPending(current => current.filter(id => id !== roleId))
														if (roleId in view.roles) remove(roleId)
													}}
													className="grid h-7 w-7 place-items-center rounded-md text-zinc-500 outline-none hover:bg-white/10 hover:text-red-300 focus-visible:ring-2 focus-visible:ring-violet-400"
												>
													<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
												</button>
											)}
										</td>
									</tr>
								)
							})}
						</tbody>
					</table>
				</div>
			)}

			{editable && (
				<div className="mt-4 flex flex-wrap items-center gap-2">
					{view.joined ? (
						<div className="w-full max-w-xs">
							<Select
								key={rows.length}
								onValueChange={add}
								disabled={free.filter(role => !pending.includes(role.id)).length === 0}
							>
								<SelectTrigger aria-label={t("serverSet.addRole")}>
									<SelectValue placeholder={t("serverSet.addRolePlaceholder")} />
								</SelectTrigger>
								<SelectContent>
									{free
										.filter(role => !pending.includes(role.id))
										.map(role => (
											<SelectItem key={role.id} value={role.id}>
												{role.name}
											</SelectItem>
										))}
								</SelectContent>
							</Select>
						</div>
					) : (
						// Not joined, there is no list of roles to pick from
						<form
							className="flex w-full max-w-sm gap-2"
							onSubmit={event => {
								event.preventDefault()
								add(adding.trim())
							}}
						>
							<Input
								aria-label={t("serverSet.roleId")}
								placeholder={t("serverSet.roleId")}
								inputMode="numeric"
								value={adding}
								onChange={event => setAdding(event.target.value)}
							/>
							<Button type="submit" variant="secondary">
								{t("common.add")}
							</Button>
						</form>
					)}
				</div>
			)}
		</section>
	)
}

function ServerSettings({ id }: { id: string }) {
	const t = useT()
	const { data: view, error, isLoading, mutate } = useSWR(
		["/api/servers/settings", id],
		() => getServerSettings(id),
	)

	if (isLoading) return <LoadingBlock />
	if (error || !view) {
		return (
			<p className="text-sm text-red-400">
				{t("serverSet.loadFailed")}
			</p>
		)
	}

	const save = async (patch: ServerSettingsPatch) => {
		const result = await saveServerSettings(id, patch)
		if ("error" in result) {
			toast(result.error)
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
			toast(result.error)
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

	const locked = view.serverLocked ?? view.settings.filter(e => e.locked === view.scope).map(e => e.key)
	const toggleLock = (key: string) => {
		// Locked on for all servers, even servers that turned it off listen: ask first
		const locking = !locked.includes(key)
		const listenAll =
			locking &&
			view.scope === "global" &&
			key === "voiceCommands" &&
			view.settings.find(e => e.key === key)?.effective === true
		const ask = t("serverSet.lockListenAsk")
		if (listenAll && !window.confirm(ask)) return
		void save({ locked: locking ? [...locked, key] : locked.filter(k => k !== key) })
	}

	return (
		<div className="space-y-6">
			{view.scope === "server" && !view.joined && (
				<p className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-sm text-zinc-400">
					{t("serverSet.notInServer")}
				</p>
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
					<section
						key={chunk.id}
						className="rounded-xl border border-white/10 bg-white/[0.03] p-5"
					>
						<div className="mb-5 flex flex-wrap items-start justify-between gap-2">
							<div>
								<h3 className="text-base font-semibold text-zinc-100">{botText(t, `serverSet.chunkLabel.${chunk.id}`, chunk.label)}</h3>
								<p className="mt-1 text-sm text-zinc-400">{botText(t, `serverSet.chunkDesc.${chunk.id}`, chunk.description)}</p>
							</div>
							{!chunk.editable && (
								<span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-zinc-400">
									{t("serverSet.viewOnly")}
								</span>
							)}
						</div>
						<div className="grid gap-4 md:grid-cols-2">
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
										if (everywhere && !window.confirm(`${t("serverSet.listenEverywhere")} ${t("serverSet.turnOnAsk")}`)) return
										void save({ values: { [entry.key]: value } })
									}}
									onUnset={() => save({ $unset: [entry.key] })}
									onToggleLock={() => toggleLock(entry.key)}
								/>
							))}
						</div>
					</section>
				)
			})}

			{view.scope === "server" && (
				<RolesSection view={view} onSave={changed => void saveRoles(changed)} />
			)}

			<SongBansSection id={id} />
			<PlayLimitsSection id={id} />
			<AiReviewSection id={id} />
			{/* Blocks and the log are the Moderation chunk's to see */}
			{view.chunks.some(chunk => chunk.id === "moderation" && chunk.editable) && (
				<>
					<BlocksSection id={id} />
					{view.scope === "server" && <ModLogSection id={id} />}
				</>
			)}
		</div>
	)
}

export function ServerSettingsView() {
	const t = useT()
	const { data, error, isLoading } = useSWR("/api/servers", getManagedServers, {
		shouldRetryOnError: false,
	})
	const [chosen, setChosen] = useState<string | null>(null)
	// Servers a web admin opened by ID, which the bot does not list until saved
	const [extra, setExtra] = useState<ManagedServer[]>([])
	const [typedId, setTypedId] = useState("")

	if (isLoading) return <LoadingBlock />
	if (error instanceof ServersUnsupported) {
		return (
			<p className="text-sm text-red-400">
				{t("serverSet.tooOld")}
			</p>
		)
	}
	if (error || !data) {
		return <p className="text-sm text-red-400">{t("serverSet.serversFailed")}</p>
	}

	const servers = [
		...data.content,
		...extra.filter(server => !data.content.some(known => known.id === server.id)),
	]
	const id = chosen ?? (data.webAdmin ? GLOBAL : (servers[0]?.id ?? null))

	const openTyped = () => {
		const typed = typedId.trim()
		if (!/^\d{5,25}$/.test(typed)) return toast(t("serverSet.badServerId"))
		if (!servers.some(server => server.id === typed)) {
			setExtra(current => [...current, { id: typed, name: null, joined: false }])
		}
		setChosen(typed)
		setTypedId("")
	}

	return (
		<div className="mx-auto max-w-5xl space-y-6 pb-8">
			<div className="border-b border-white/10 pb-6">
				<p className="text-sm font-medium text-violet-300">
					{data.webAdmin ? t("serverSet.eyebrowAdmin") : t("serverSet.eyebrowServer")}
				</p>
				<h2 className="mt-1 text-3xl font-bold tracking-tight">{t("nav.servers")}</h2>
				<p className="mt-2 max-w-2xl text-sm text-zinc-400">
					{data.webAdmin
						? t("serverSet.introAdmin")
						: t("serverSet.introServer")}
				</p>
				<p className="mt-2 max-w-2xl text-sm text-zinc-500">
					<DefaultTick label={t("admin.default")} /> {t("serverSet.defaultLegend")}
				</p>

				<div className="mt-5 flex flex-wrap items-center gap-2">
					<div className="w-full max-w-xs">
						<Select
							value={id ?? undefined}
							onValueChange={setChosen}
							disabled={!data.webAdmin && servers.length === 0}
						>
							<SelectTrigger aria-label={t("overview.colServer")}>
								<SelectValue placeholder={t("serverSet.noServers")} />
							</SelectTrigger>
							<SelectContent>
								{data.webAdmin && <SelectItem value={GLOBAL}>{t("admins.flag.servers")}</SelectItem>}
								{servers.map(server => (
									<SelectItem key={server.id} value={server.id}>
										{serverName(t, server)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					{data.webAdmin && (
						<form
							className="flex w-full max-w-xs gap-2"
							onSubmit={event => {
								event.preventDefault()
								openTyped()
							}}
						>
							<Input
								aria-label={t("serverSet.openById")}
								placeholder={t("serverSet.anyServerId")}
								inputMode="numeric"
								value={typedId}
								onChange={event => setTypedId(event.target.value)}
							/>
							<Button type="submit" variant="secondary">
								{t("serverSet.open")}
							</Button>
						</form>
					)}
				</div>
			</div>

			{id ? (
				<ServerSettings key={id} id={id} />
			) : (
				<p className="text-sm text-zinc-500">
					{t("serverSet.noManaged")}
				</p>
			)}
		</div>
	)
}
