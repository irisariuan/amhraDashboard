import { apiFetch } from "./client"
import type { ServerId } from "./servers"
import { FeatureUnsupported } from "./songRules"

/**
 * Commands turned off for everyone or a role, as amhra's
 * lib/server/commandOffRoutes.ts serves them (docs/MODERATION.md in amhra).
 * One person is blocked from commands instead: see ./moderation.
 */

export interface CommandGroup {
	id: string
	commands: string[]
}

/** What is off: command names, and "group:<id>" for a whole group */
export type OffList = string[]

export interface CommandsView {
	id: ServerId
	/** Roles that can have something off */
	max: number
	groups: CommandGroup[]
	everyone: OffList
	roles: Record<string, OffList>
	/** Off for everyone in every server, which a server can't turn back on */
	global: OffList
}

export type OffTarget = { kind: "everyone" } | { kind: "role"; id: string }

const groupKey = (group: CommandGroup) => `group:${group.id}`

export const isOff = (off: OffList, group: CommandGroup, command: string) =>
	off.includes(groupKey(group)) || off.includes(command)

/** How many commands a list turns off, its groups counted out */
export const countOff = (groups: CommandGroup[], off: OffList) =>
	groups.reduce((sum, group) => sum + group.commands.filter(command => isOff(off, group, command)).length, 0)

/** The list with a whole group turned off or back on */
export function withGroup(off: OffList, group: CommandGroup, turnOff: boolean): OffList {
	const rest = off.filter(key => key !== groupKey(group) && !group.commands.includes(key))
	return turnOff ? [...rest, groupKey(group)] : rest
}

/** The list with one command turned off or back on. One turned on out of a group leaves the others of it off. */
export function withCommand(off: OffList, group: CommandGroup, command: string, turnOff: boolean): OffList {
	if (turnOff) return isOff(off, group, command) ? off : [...off, command]
	const others = off.includes(groupKey(group)) ? group.commands : off.filter(key => group.commands.includes(key))
	return [...withGroup(off, group, false), ...others.filter(other => other !== command)]
}

export async function getCommands(id: ServerId): Promise<CommandsView> {
	const res = await apiFetch(`/api/servers/${id}/commands`)
	if (res.status === 404) throw new FeatureUnsupported("commands")
	if (!res.ok) throw new Error(`commands ${res.status}`)
	return res.json()
}

/** Replaces all that is off for one target; an empty list turns everything back on. */
export async function saveCommands(
	id: ServerId,
	target: OffTarget,
	off: OffList,
): Promise<{ view: CommandsView } | { error: string }> {
	const res = await apiFetch(`/api/servers/${id}/commands`, { method: "POST", body: { target, off } })
	if (res.ok) return { view: await res.json() }
	const body: { error?: string } | null = await res.json().catch(() => null)
	return { error: body?.error ?? `${res.status}` }
}
