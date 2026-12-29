"use client"

import useSWR from "swr"
import { ShieldCheck } from "lucide-react"
import { notify, retry } from "@/components/ui/toast"
import { Avatar } from "@/components/ui/avatar"
import { Card } from "@/components/ui/card"
import { DataTable } from "@/components/ui/data-table"
import { Chip } from "@/components/ui/chip"
import { Fold } from "@/components/ui/fold"
import { Pill } from "@/components/ui/pill"
import { Notice } from "@/components/ui/notice"
import { getWebAccounts, saveAdminFlags, type AdminFlag } from "@/lib/api/servers"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { WebAdminsSkeleton } from "./skeletons"

/**
 * Who is a web admin, and of what. Web admin comes in pieces, so someone can
 * be trusted with the logs, say, and nothing else; every piece together is a
 * full admin. Shown to accounts that hold "Manage admins". Nobody changes
 * their own account, so whoever is managing admins always stays one.
 */

const FLAGS: Record<AdminFlag, { label: MessageKey; description: MessageKey }> = {
	globalSettings: { label: "admins.flag.globalSettings", description: "admins.flagDesc.globalSettings" },
	servers: { label: "admins.flag.servers", description: "admins.flagDesc.servers" },
	logs: { label: "nav.logs", description: "admins.flagDesc.logs" },
	operate: { label: "admins.flag.operate", description: "admins.flagDesc.operate" },
	manageAdmins: { label: "admins.flag.manageAdmins", description: "admins.flagDesc.manageAdmins" },
	botProfile: { label: "admins.flag.botProfile", description: "admins.flagDesc.botProfile" },
	aiReview: { label: "admins.flag.aiReview", description: "admins.flagDesc.aiReview" },
	tickets: { label: "admins.flag.tickets", description: "admins.flagDesc.tickets" },
}

export function WebAdminsView() {
	const t = useT()
	const { data, error, isLoading, mutate } = useSWR("/api/admin/accounts", getWebAccounts)

	const frame = { icon: <ShieldCheck aria-hidden />, title: t("admins.title"), hint: t("admins.intro"), className: "mx-auto max-w-5xl" }
	if (isLoading) {
		return (
			<Card {...frame}>
				<WebAdminsSkeleton flags={Object.values(FLAGS).map(flag => t(flag.label))} />
			</Card>
		)
	}
	if (error || !data) {
		return <Notice tone="critical">{t("admins.loadFailed")}</Notice>
	}
	const flags = data.flags.filter(flag => flag in FLAGS)
	// The bot refuses flags the viewer lacks, and accounts holding one
	const mine = data.content.find(account => account.self)?.flags ?? []

	const toggle = async (id: string, held: AdminFlag[], flag: AdminFlag, on: boolean) => {
		const others = held.filter(f => f !== flag)
		const next = on ? [...others, flag] : others
		const saved = await saveAdminFlags(id, next)
		if (!saved) {
			// All of them are sent, so again only with those they hold by then
			const again = async () => {
				const account = (await mutate())?.content.find(account => account.id === id)
				if (account) await toggle(id, account.flags, flag, on)
			}
			notify.error(t("admins.changeFailed"), { description: t("toast.refused"), action: retry(t, () => void again()) })
			return void mutate()
		}
		await mutate(
			now =>
				now && {
					...now,
					content: now.content.map(account =>
						account.id === id ? { ...account, flags: saved } : account,
					),
				},
			{ revalidate: false },
		)
	}

	return (
		<Card {...frame}>
			<Fold title={t("admins.whatEach")} className="mb-4">
				<dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
					{flags.map(flag => (
						<div key={flag}>
							<dt className="font-medium text-zinc-200">{t(FLAGS[flag].label)}</dt>
							<dd className="text-xs text-zinc-500">{t(FLAGS[flag].description)}</dd>
						</div>
					))}
				</dl>
			</Fold>
			<DataTable
				rows={data.content}
				rowKey={account => account.id}
				searchText={account => [account.displayName, account.discordUsername, account.id].filter(Boolean).join(" ")}
				// Not by what they may do: a row must not move from under a finger
				sorts={[
					{ id: "name", label: t("table.colName"), value: account => account.displayName ?? account.discordUsername },
					{ id: "discord", label: t("table.colDiscordName"), value: account => account.discordUsername },
				]}
				item={account => {
					const name = account.displayName ?? account.discordUsername ?? t("admins.accountN", { id: account.id })
					const locked = account.self || account.flags.some(held => !mine.includes(held))
					return (
						<>
							<div className="mb-3 flex items-center gap-3">
								<Avatar name={name} />
								<div className="min-w-0 flex-1">
									<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
										<span className="break-all text-sm font-medium text-zinc-100">{name}</span>
										{account.self && <Pill plain>{t("admins.you")}</Pill>}
										{account.flags.length === flags.length && <Pill tone="info">{t("admins.fullAdmin")}</Pill>}
									</div>
									<div className="break-all text-xs text-zinc-500">
										{account.discordUsername ? t("admins.discordName", { name: account.discordUsername }) : t("admins.noDiscord")}
										{" · "}
										{account.id}
									</div>
								</div>
							</div>
							<div role="group" aria-label={name} className="flex flex-wrap gap-2">
								{flags.map(flag => {
									const on = account.flags.includes(flag)
									return (
										<Chip
											key={flag}
											on={on}
											disabled={locked || !mine.includes(flag)}
											onClick={() => void toggle(account.id, account.flags, flag, !on)}
										>
											{t(FLAGS[flag].label)}
										</Chip>
									)
								})}
							</div>
						</>
					)
				}}
			/>
		</Card>
	)
}
