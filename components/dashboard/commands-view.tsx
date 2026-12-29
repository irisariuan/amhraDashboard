"use client"

import { useRef, useState } from "react"
import useSWR from "swr"
import { SquareSlash, Trash2 } from "lucide-react"
import { useT } from "@/components/i18n/i18n-provider"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Chip } from "@/components/ui/chip"
import { Combobox } from "@/components/ui/combobox"
import { DataTable } from "@/components/ui/data-table"
import { Fold } from "@/components/ui/fold"
import { Notice } from "@/components/ui/notice"
import { Pill } from "@/components/ui/pill"
import { notify } from "@/components/ui/toast"
import {
	countOff,
	getCommands,
	isOff,
	saveCommands,
	withCommand,
	withGroup,
	type CommandGroup,
	type CommandsView,
	type OffList,
} from "@/lib/api/commands"
import type { ServerSettingsView } from "@/lib/api/servers"
import { FeatureUnsupported } from "@/lib/api/songRules"
import { hasMessage, type MessageKey, type T } from "@/lib/i18n/translate"
import { RulesSkeleton } from "./skeletons"

/**
 * Which commands people may use. Everything is allowed until it is turned off,
 * one command or a whole group: for everyone or a role here, and for one
 * person with a block (moderation-view.tsx), which picks commands the same way.
 */

/** A command as Discord shows it in this language. A newer bot's own name for one without words here */
function commandName(t: T, command: string) {
	const key = `commands.name.${command}`
	return `/${hasMessage(key) ? t(key) : command}`
}

function groupName(t: T, group: CommandGroup) {
	const key = `commands.group.${group.id}`
	return hasMessage(key) ? t(key) : group.id
}

/** What a list turns off, in words: whole groups by their name, then single commands */
export function offText(t: T, groups: CommandGroup[], off: OffList) {
	return groups
		.flatMap(group =>
			off.includes(`group:${group.id}`)
				? [groupName(t, group)]
				: group.commands.filter(command => off.includes(command)).map(command => commandName(t, command)),
		)
		.join(t("common.listSeparator"))
}

/**
 * Every command in its group. With `lit="allowed"` what may be used is lit,
 * and with `lit="off"` what may not, for picking what to block someone from.
 */
export function CommandPicker({
	groups,
	off,
	lit,
	fixed = [],
	onChange,
}: {
	groups: CommandGroup[]
	off: OffList
	lit: "allowed" | "off"
	/** Off whatever is picked here, and why */
	fixed?: { off: OffList; why: string }[]
	onChange: (off: OffList) => void
}) {
	const t = useT()
	const litOff = lit === "off"
	const fixedBy = (group: CommandGroup, command: string) => fixed.find(each => isOff(each.off, group, command))
	return (
		<div className="space-y-4">
			{groups.map(group => {
				const open = group.commands.filter(command => !fixedBy(group, command))
				const lits = open.filter(command => isOff(off, group, command) === litOff).length
				const all = open.length > 0 && lits === open.length
				return (
					<div key={group.id} role="group" aria-label={groupName(t, group)}>
						<label className="mb-2 inline-flex items-center gap-2.5 text-sm font-medium text-zinc-200">
							<Checkbox
								checked={all}
								indeterminate={lits > 0 && !all}
								disabled={!open.length}
								onChange={() => onChange(withGroup(off, group, all !== litOff))}
							/>
							{groupName(t, group)}
						</label>
						<div className="flex flex-wrap gap-2">
							{group.commands.map(command => {
								const gone = fixedBy(group, command)
								const isLit = !gone && isOff(off, group, command) === litOff
								return (
									<Chip
										key={command}
										on={isLit}
										disabled={!!gone}
										title={gone?.why}
										onClick={() => onChange(withCommand(off, group, command, isLit !== litOff))}
									>
										{commandName(t, command)}
									</Chip>
								)
							})}
						</div>
					</div>
				)
			})}
		</div>
	)
}

/** In a role's colour, or gray where it has none */
export function RoleDot({ color }: { color?: string }) {
	return (
		<span
			aria-hidden
			className="h-2.5 w-2.5 shrink-0 rounded-full"
			style={{ backgroundColor: color && color !== "#000000" ? color : "#71717a" }}
		/>
	)
}

const EVERYONE = "everyone"
const DISCORD_ID = /^\d{5,25}$/

const ERRORS: Record<string, MessageKey> = {
	exempt: "commands.errExempt",
	full: "commands.errFull",
	"403": "songRules.errorForbidden",
}

export function CommandsSection({ id, server }: { id: string; server: ServerSettingsView }) {
	const t = useT()
	// A role added here has nothing off yet, so it is kept here until it has
	const [pending, setPending] = useState<string[]>([])
	const [shown, setShown] = useState<string>()
	// Taps come faster than answers: saved one after another, and shown at once
	const queue = useRef(Promise.resolve())
	const saving = useRef(0)
	const { data, error, isLoading, mutate } = useSWR(["/api/servers/commands", id], () => getCommands(id), {
		shouldRetryOnError: false,
		// An answer from before a save would undo it on screen, and with the next tap for good
		isPaused: () => saving.current > 0,
	})

	const isGlobal = id === "global"
	const frame = {
		icon: <SquareSlash aria-hidden />,
		title: t("commands.title"),
		hint: t(isGlobal ? "commands.introAll" : "commands.intro"),
	}
	if (isLoading) return <RulesSkeleton quiet {...frame} columns={["commands.title"]} />
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <Notice tone="critical">{t("commands.loadFailed")}</Notice>

	const offOf = (view: CommandsView, target: string) => (target === EVERYONE ? view.everyone : (view.roles[target] ?? []))
	const withTarget = (view: CommandsView, target: string, off: OffList): CommandsView => {
		if (target === EVERYONE) return { ...view, everyone: off }
		const { [target]: _before, ...roles } = view.roles
		return { ...view, roles: off.length ? { ...roles, [target]: off } : roles }
	}
	const save = (target: string, off: OffList) => {
		// With nothing off the bot forgets the role: its row stays until it is taken out
		if (target !== EVERYONE && !pending.includes(target)) setPending(current => [...current, target])
		void mutate(view => view && withTarget(view, target, off), { revalidate: false })
		saving.current++
		queue.current = queue.current.then(async () => {
			const result = await saveCommands(id, target === EVERYONE ? { kind: "everyone" } : { kind: "role", id: target }, off).catch(
				() => ({ error: t("toast.refused") }),
			)
			const last = --saving.current === 0
			if ("error" in result) {
				const known = ERRORS[result.error]
				notify.error(t("common.saveFailed"), { description: known ? t(known, { max: data.max }) : result.error })
				if (last) void mutate()
			} else if (last) await mutate(result.view, { revalidate: false })
		})
	}

	const names = new Map(server.guildRoles.map(role => [role.id, role]))
	const listed = Object.keys(data.roles)
	// In the server's own order, whatever changed last: a row must not move from under a finger
	const order = new Map(server.guildRoles.map((role, at) => [role.id, at]))
	const place = (role: string) => order.get(role) ?? order.size
	const rows = [
		EVERYONE,
		...[...new Set([...listed, ...pending])].sort((a, b) => place(a) - place(b) || a.localeCompare(b)),
	]
	const labelOf = (target: string) =>
		target === EVERYONE ? t("commands.everyone") : (names.get(target)?.name ?? t("serverSet.roleN", { id: target }))
	// Those who may turn commands off are not held to it
	const free = server.guildRoles.filter(role => !rows.includes(role.id) && !server.roles[role.id]?.includes("commands"))
	const total = data.groups.reduce((sum, group) => sum + group.commands.length, 0)

	return (
		<Card {...frame}>
			{data.global.length > 0 && (
				<Notice className="mb-4">{t("commands.globalOff", { list: offText(t, data.groups, data.global) })}</Notice>
			)}
			<DataTable
				rows={rows}
				rowKey={target => target}
				reveal={shown}
				searchText={labelOf}
				sorts={[{ id: "name", label: t("table.colName"), value: labelOf }]}
				item={target => {
					const role = names.get(target)
					const label = labelOf(target)
					const off = offOf(data, target)
					// A role can't get back what is off for everyone
					const fixed = [
						{ off: data.global, why: t("commands.offEverywhere") },
						...(target === EVERYONE ? [] : [{ off: data.everyone, why: t("commands.offForEveryone") }]),
					]
					const count = countOff(data.groups, [...off, ...fixed.flatMap(each => each.off)])
					return (
						<>
							<div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1">
								{target !== EVERYONE && <RoleDot color={role?.color} />}
								<span className="min-w-0 flex-1 break-words text-sm font-medium text-zinc-100">{label}</span>
								<Pill plain tone={count ? "warning" : undefined}>
									{count === 0 ? t("commands.allOn") : count === total ? t("commands.allOff") : t("commands.nOff", { n: count })}
								</Pill>
								{target !== EVERYONE && (
									<Button
										type="button"
										variant="ghost"
										size="icon-sm"
										aria-label={t("commands.removeRole", { name: label })}
										title={t("common.remove")}
										onClick={() => {
											if (off.length) save(target, [])
											setPending(current => current.filter(other => other !== target))
										}}
										className="shrink-0 text-zinc-400 hover:text-red-300"
									>
										<Trash2 aria-hidden />
									</Button>
								)}
							</div>
							<Fold
								small
								title={<>{t("commands.choose")}<span className="sr-only"> ({label})</span></>}
								defaultOpen={target === shown}
							>
								<p className="mb-3 mt-1 text-xs text-zinc-500">{t("commands.chooseHint")}</p>
								<CommandPicker groups={data.groups} off={off} lit="allowed" fixed={fixed} onChange={next => save(target, next)} />
							</Fold>
							{/* Under the commands, which it would push away as it grows */}
							{off.length > 0 && <p className="mt-2 text-xs text-zinc-400">{t("commands.offList", { list: offText(t, data.groups, off) })}</p>}
						</>
					)
				}}
			/>
			{!isGlobal && (
				<Combobox
					className="mt-4 max-w-sm"
					aria-label={t("serverSet.addRole")}
					placeholder={t("serverSet.addRolePlaceholder")}
					disabled={server.joined && !free.length}
					options={free.map(role => ({ value: role.id, label: role.name, icon: <RoleDot color={role.color} /> }))}
					value=""
					onValueChange={role => {
						if (!rows.includes(role)) setPending(current => [...current, role])
						setShown(role)
					}}
					// Not joined, there is no list of roles to pick from
					{...(!server.joined && {
						own: typed => (DISCORD_ID.test(typed) ? { value: typed, label: t("serverSet.useAsId", { id: typed }) } : null),
						tip: t("serverSet.roleTip"),
					})}
				/>
			)}
		</Card>
	)
}
