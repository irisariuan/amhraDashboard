"use client"

import useSWR from "swr"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { getWebAccounts, saveAdminFlags, type AdminFlag } from "@/lib/api/servers"

/**
 * Who is a web admin, and of what. Web admin comes in pieces, so someone can
 * be trusted with the logs, say, and nothing else; every piece together is a
 * full admin. Shown to accounts that hold "Manage admins". Nobody changes
 * their own row, so whoever is managing admins always stays one.
 */

const FLAGS: Record<AdminFlag, { label: string; description: string }> = {
	globalSettings: {
		label: "Bot settings",
		description: "Change the bot's own configuration on the Administration page.",
	},
	servers: {
		label: "All servers",
		description: "Change any server's settings, the ones for all servers, and locks.",
	},
	logs: { label: "Logs", description: "Read the bot's logs." },
	operate: {
		label: "Updates & restart",
		description: "Restart, update, schedule maintenance and see CI/CD.",
	},
	manageAdmins: {
		label: "Manage admins",
		description: "Give and take these on other accounts.",
	},
	botProfile: {
		label: "Bot profile",
		description: "Change the bot's and helpers' status, activity, name and avatar.",
	},
}

export function WebAdminsView() {
	const { data, error, isLoading, mutate } = useSWR("/api/admin/accounts", getWebAccounts)

	if (isLoading) return <p className="text-sm text-zinc-500">Loading…</p>
	if (error || !data) {
		return <p className="text-sm text-red-400">Could not load the accounts.</p>
	}
	const flags = data.flags.filter(flag => flag in FLAGS)
	// The bot refuses flags the viewer lacks, and accounts holding one
	const mine = data.content.find(account => account.self)?.flags ?? []

	const toggle = async (id: string, held: AdminFlag[], flag: AdminFlag, on: boolean) => {
		const next = on ? [...held, flag] : held.filter(f => f !== flag)
		const saved = await saveAdminFlags(id, next)
		if (!saved) {
			toast("Could not change that account")
			return void mutate()
		}
		await mutate(
			{
				...data,
				content: data.content.map(account =>
					account.id === id ? { ...account, flags: saved } : account,
				),
			},
			{ revalidate: false },
		)
	}

	return (
		<section className="mx-auto max-w-5xl rounded-xl border border-white/10 bg-white/[0.03] p-5">
			<div className="mb-5">
				<h3 className="text-base font-semibold text-zinc-100">Web admins</h3>
				<p className="mt-1 text-sm text-zinc-400">
					Tick what each account may do. All of them together make a full admin. You cannot
					change your own row.
				</p>
				<dl className="mt-3 grid gap-x-6 gap-y-1 text-xs text-zinc-500 sm:grid-cols-2">
					{flags.map(flag => (
						<div key={flag} className="flex gap-1.5">
							<dt className="shrink-0 font-medium text-zinc-400">{FLAGS[flag].label}:</dt>
							<dd>{FLAGS[flag].description}</dd>
						</div>
					))}
				</dl>
			</div>
			<div className="-mx-2 overflow-x-auto">
				<table className="w-full min-w-[40rem] text-sm">
					<thead>
						<tr className="text-left text-xs text-zinc-500">
							<th className="px-2 py-2 font-medium">Account</th>
							{flags.map(flag => (
								<th key={flag} className="px-2 py-2 text-center font-medium">
									{FLAGS[flag].label}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{data.content.map(account => {
							const name =
								account.displayName ?? account.discordUsername ?? `Account ${account.id}`
							return (
								<tr key={account.id} className="border-t border-white/5">
									<td className="px-2 py-2">
										<div className="flex flex-wrap items-center gap-2">
											<span className="break-all font-medium text-zinc-100">{name}</span>
											{account.self && <Badge variant="secondary">you</Badge>}
											{account.flags.length === flags.length && <Badge>full admin</Badge>}
										</div>
										<div className="break-all text-xs text-zinc-500">
											{account.discordUsername
												? `Discord: ${account.discordUsername}`
												: "No Discord linked"}
											{" · "}
											{account.id}
										</div>
									</td>
									{flags.map(flag => (
										<td key={flag} className="px-2 py-2 text-center">
											<input
												type="checkbox"
												className="h-4 w-4 cursor-pointer accent-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
												aria-label={`${name}: ${FLAGS[flag].label}`}
												disabled={
													account.self ||
													!mine.includes(flag) ||
													account.flags.some(held => !mine.includes(held))
												}
												checked={account.flags.includes(flag)}
												onChange={event =>
													toggle(account.id, account.flags, flag, event.target.checked)
												}
											/>
										</td>
									))}
								</tr>
							)
						})}
					</tbody>
				</table>
			</div>
		</section>
	)
}
