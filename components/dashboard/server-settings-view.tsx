"use client"

import { useState } from "react"
import useSWR from "swr"
import { Check, Lock, LockOpen, Trash2 } from "lucide-react"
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

/** Shown with voice listening at the all-servers level, which reaches servers that never chose it */
const LISTEN_EVERYWHERE =
	"On for all servers, the bot listens in the voice channels of every server that has not turned this off for itself, including servers that never chose it. If it is also locked, every server listens."

const LANGUAGES: Record<string, string> = {
	en: "English",
	zhTw: "繁體中文",
	ja: "日本語",
	ko: "한국어",
}

const FLAG_LABELS: Record<string, string> = {
	voice: "Voice",
	chat: "Chat",
	playback: "Playback",
	starting: "Starting choices",
	roles: "Manage roles",
}

/** A value as words, for the tick's label and placeholders */
function describe(entry: ServerSettingEntry, value: ServerSettingValue | null): string {
	if (value === null) return entry.key === "language" ? "each member's own" : "none"
	if (typeof value === "boolean") return value ? "on" : "off"
	if (entry.type === "enum") return LANGUAGES[String(value)] ?? String(value)
	return String(value)
}

function serverName(server: ManagedServer) {
	const name = server.name ?? `Server ${server.id}`
	return server.joined ? name : `${name} (not joined)`
}

/** Where an unset setting's value comes from, in a few words */
function sourceText(entry: ServerSettingEntry, scope: View["scope"]) {
	const value = describe(entry, entry.inherited)
	if (scope === "server" && entry.inheritedFrom === "global") return `All servers: ${value}`
	return `Default: ${value}`
}

function DefaultTick({ label }: { label: string }) {
	return (
		<span
			className="inline-flex shrink-0 items-center gap-1 align-middle text-xs font-normal text-zinc-500"
			title={`Not set here. ${label}`}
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
	// A lock set for every server is taken off there, not on one server's page
	const fromAbove = scope === "server" && entry.locked === "global"
	if (!canLock || fromAbove) {
		if (!entry.locked) return null
		return (
			<span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300">
				<Lock className="h-3 w-3" aria-hidden="true" />
				{fromAbove ? "Locked for all servers" : "Locked by a web admin"}
			</span>
		)
	}
	const locked = entry.locked !== null
	return (
		<button
			type="button"
			aria-pressed={locked}
			aria-label={`${locked ? "Unlock" : "Lock"} ${entry.label}`}
			title={
				locked
					? "Locked: only web admins can change this. Click to unlock."
					: "Lock, so only web admins can change this"
			}
			onClick={onToggle}
			className={cn(
				"grid h-7 w-7 shrink-0 place-items-center rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400",
				locked
					? "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
					: "text-zinc-500 hover:bg-white/10 hover:text-zinc-200",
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
				? "Must be a number."
				: entry.type === "integer" && !Number.isInteger(n)
					? "Must be a whole number."
					: entry.min !== null && n < entry.min
						? `Must be at least ${entry.min}.`
						: entry.max !== null && n > entry.max
							? `Must be at most ${entry.max}.`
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

function SettingRow({
	entry,
	scope,
	canLock,
	onSet,
	onUnset,
	onToggleLock,
}: {
	entry: ServerSettingEntry
	scope: View["scope"]
	canLock: boolean
	onSet: (value: ServerSettingValue) => void
	onUnset: () => void
	onToggleLock: () => void
}) {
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
				<span>{entry.label}</span>
				{unset && <DefaultTick label={sourceText(entry, scope)} />}
			</label>
			<span className="flex items-center gap-1">
				{!unset && entry.editable && (
					<button
						type="button"
						onClick={onUnset}
						className="shrink-0 rounded px-1.5 py-1 text-xs text-zinc-400 underline-offset-2 hover:text-zinc-200 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
					>
						Use default
					</button>
				)}
				<LockControl entry={entry} scope={scope} canLock={canLock} onToggle={onToggleLock} />
			</span>
		</div>
	)
	const hint = (
		<p className="text-xs text-zinc-500">
			{entry.description}
			{overridden && (
				<span className="text-amber-300/80">
					{" "}
					In use now: {describe(entry, entry.effective)}, locked for all servers.
				</span>
			)}
			{listensEverywhere && <span className="block text-amber-300/80">{LISTEN_EVERYWHERE}</span>}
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
			{entry.type === "enum" ? (
				<Select
					// Radix keeps the last value shown when it goes back to none
					key={String(entry.value)}
					value={entry.value === null ? undefined : String(entry.value)}
					onValueChange={onSet}
					disabled={!entry.editable}
				>
					<SelectTrigger id={id}>
						<SelectValue placeholder={describe(entry, entry.inherited)} />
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
					placeholder={describe(entry, entry.inherited)}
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
		if (!/^\d{5,25}$/.test(roleId)) return toast("That is not a role ID")
		if (!rows.includes(roleId)) setPending(current => [...current, roleId])
		setAdding("")
	}

	return (
		<section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
			<div className="mb-5">
				<h3 className="text-base font-semibold text-zinc-100">Roles that can change settings</h3>
				<p className="mt-1 text-sm text-zinc-400">
					Administrators of the server can always change everything here. Tick what each
					other role may change. &ldquo;Manage roles&rdquo; lets a role edit this table too.
				</p>
			</div>

			{rows.length === 0 ? (
				<p className="text-sm text-zinc-500">
					No roles yet. Only administrators can change this server&apos;s settings.
				</p>
			) : (
				<div className="-mx-2 overflow-x-auto">
					<table className="w-full min-w-[34rem] text-sm">
						<thead>
							<tr className="text-left text-xs text-zinc-500">
								<th className="px-2 py-2 font-medium">Role</th>
								{view.roleFlags.map(flag => (
									<th key={flag} className="px-2 py-2 text-center font-medium">
										{FLAG_LABELS[flag] ?? flag}
									</th>
								))}
								<th className="w-10" />
							</tr>
						</thead>
						<tbody>
							{rows.map(roleId => {
								const role = names.get(roleId)
								const label = role?.name ?? `Role ${roleId}`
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
													aria-label={`${label}: ${FLAG_LABELS[flag] ?? flag}`}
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
													aria-label={`Remove ${label}`}
													title="Remove"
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
								<SelectTrigger aria-label="Add a role">
									<SelectValue placeholder="Add a role…" />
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
								aria-label="Role ID"
								placeholder="Role ID"
								inputMode="numeric"
								value={adding}
								onChange={event => setAdding(event.target.value)}
							/>
							<Button type="submit" variant="secondary">
								Add
							</Button>
						</form>
					)}
				</div>
			)}
		</section>
	)
}

function ServerSettings({ id }: { id: string }) {
	const { data: view, error, isLoading, mutate } = useSWR(
		["/api/servers/settings", id],
		() => getServerSettings(id),
	)

	if (isLoading) return <p className="text-sm text-zinc-500">Loading…</p>
	if (error || !view) {
		return (
			<p className="text-sm text-red-400">
				Could not load these settings. You may no longer be allowed to change them.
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
		const ask =
			"Locked on, the bot listens in the voice channels of every server, including servers that turned this off. Lock it?"
		if (listenAll && !window.confirm(ask)) return
		void save({ locked: locking ? [...locked, key] : locked.filter(k => k !== key) })
	}

	return (
		<div className="space-y-6">
			{view.scope === "server" && !view.joined && (
				<p className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-sm text-zinc-400">
					The bot is not in this server. What you set here is kept, and applies when it joins.
				</p>
			)}

			{view.chunks.map(chunk => {
				const entries = view.settings.filter(entry => entry.chunk === chunk.id)
				if (entries.length === 0) return null
				return (
					<section
						key={chunk.id}
						className="rounded-xl border border-white/10 bg-white/[0.03] p-5"
					>
						<div className="mb-5 flex flex-wrap items-start justify-between gap-2">
							<div>
								<h3 className="text-base font-semibold text-zinc-100">{chunk.label}</h3>
								<p className="mt-1 text-sm text-zinc-400">{chunk.description}</p>
							</div>
							{!chunk.editable && (
								<span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-zinc-400">
									View only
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
									onSet={value => {
										// Listening in every server is privacy-sensitive: ask before turning it on
										const everywhere =
											view.scope === "global" &&
											entry.key === "voiceCommands" &&
											value === true &&
											entry.effective !== true
										if (everywhere && !window.confirm(`${LISTEN_EVERYWHERE} Turn it on?`)) return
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
		</div>
	)
}

export function ServerSettingsView() {
	const { data, error, isLoading } = useSWR("/api/servers", getManagedServers, {
		shouldRetryOnError: false,
	})
	const [chosen, setChosen] = useState<string | null>(null)
	// Servers a web admin opened by ID, which the bot does not list until saved
	const [extra, setExtra] = useState<ManagedServer[]>([])
	const [typedId, setTypedId] = useState("")

	if (isLoading) return <p className="text-sm text-zinc-500">Loading…</p>
	if (error instanceof ServersUnsupported) {
		return (
			<p className="text-sm text-red-400">
				The bot is running a version that predates server settings.
			</p>
		)
	}
	if (error || !data) {
		return <p className="text-sm text-red-400">Could not load your servers.</p>
	}

	const servers = [
		...data.content,
		...extra.filter(server => !data.content.some(known => known.id === server.id)),
	]
	const id = chosen ?? (data.webAdmin ? GLOBAL : (servers[0]?.id ?? null))

	const openTyped = () => {
		const typed = typedId.trim()
		if (!/^\d{5,25}$/.test(typed)) return toast("A server ID is a long number")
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
					{data.webAdmin ? "Web admin" : "Server admins and chosen roles"}
				</p>
				<h2 className="mt-1 text-3xl font-bold tracking-tight">Server settings</h2>
				<p className="mt-2 max-w-2xl text-sm text-zinc-400">
					{data.webAdmin
						? "Set values for all servers, or for one. A server's own value wins over the one for all servers, unless you lock it."
						: "How the bot behaves in your server. Changes are saved as you make them."}
				</p>
				<p className="mt-2 max-w-2xl text-sm text-zinc-500">
					<DefaultTick label="Default" /> marks a setting not set here, with the value it
					uses instead. Click a gray box once to keep that value as your own choice.
				</p>

				<div className="mt-5 flex flex-wrap items-center gap-2">
					<div className="w-full max-w-xs">
						<Select
							value={id ?? undefined}
							onValueChange={setChosen}
							disabled={!data.webAdmin && servers.length === 0}
						>
							<SelectTrigger aria-label="Server">
								<SelectValue placeholder="No servers" />
							</SelectTrigger>
							<SelectContent>
								{data.webAdmin && <SelectItem value={GLOBAL}>All servers</SelectItem>}
								{servers.map(server => (
									<SelectItem key={server.id} value={server.id}>
										{serverName(server)}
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
								aria-label="Open a server by ID"
								placeholder="Any server ID"
								inputMode="numeric"
								value={typedId}
								onChange={event => setTypedId(event.target.value)}
							/>
							<Button type="submit" variant="secondary">
								Open
							</Button>
						</form>
					)}
				</div>
			</div>

			{id ? (
				<ServerSettings key={id} id={id} />
			) : (
				<p className="text-sm text-zinc-500">
					You do not manage any server the bot is in. A server&apos;s administrators can
					change its settings, and can let roles do so with <code>/managers</code>.
				</p>
			)}
		</div>
	)
}
