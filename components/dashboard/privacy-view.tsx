"use client"
import Link from "next/link"
import { useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Toggle } from "@/components/shared/toggle"
import {
	downloadPrivacyExport,
	type ForgetTarget,
	forgetPrivacy,
	getPrivacy,
	type PrivacyOption,
	type PrivacyReport,
	savePrivacy,
} from "@/lib/api/privacy"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"

const OPTIONS: PrivacyOption[] = [
	"voiceCommands",
	"listenHistory",
	"usageHistory",
	"wakeClips",
	"transcriptLogs",
	"voiceMemory",
	"chatContext",
]

const FORGET: ForgetTarget[] = ["listenHistory", "usageHistory", "wakeClips", "all"]

function storedText(t: T, id: PrivacyOption, report: PrivacyReport) {
	const { listens, uses, clips } = report.stored
	if (id === "listenHistory") return t("privacy.storedListens", { count: listens })
	if (id === "usageHistory") return t("privacy.storedUses", { count: uses })
	if (id === "wakeClips") {
		return report.clipKeepDays > 0
			? t("privacy.storedClipsDays", { count: clips, days: report.clipKeepDays })
			: t("privacy.storedClips", { count: clips })
	}
	return null
}

/**
 * What the bot keeps about you: a switch for each kind, what is kept now, and
 * ways to delete or download it. Keyed by your linked Discord account.
 */
export function PrivacyView() {
	const t = useT()
	const { data, isLoading, mutate } = useSWR("/api/privacy", getPrivacy)
	const [confirming, setConfirming] = useState<ForgetTarget | null>(null)
	const [busy, setBusy] = useState(false)
	const [saving, setSaving] = useState(false)

	if (isLoading) return <Skeleton className="w-full h-60" />
	if (data === "unlinked") {
		return (
			<div className="max-w-lg">
				<h2 className="text-2xl font-bold mb-4">{t("nav.privacy")}</h2>
				<p className="text-zinc-400">
					{t("privacy.unlinkedBefore")}<code>/privacy</code>{t("privacy.unlinkedAfter")}
				</p>
			</div>
		)
	}
	if (!data) {
		return <p className="text-zinc-400">{t("privacy.loadFailed")}</p>
	}
	const report = data

	// Older bots don't say which were chosen: everything then looks chosen
	const isDefault = (id: PrivacyOption) => !!report.chosen && !report.chosen.includes(id)

	async function toggle(id: PrivacyOption, value: boolean | null) {
		const shown = value ?? report.defaults?.[id] ?? report.choices[id]
		mutate(
			{
				...report,
				choices: { ...report.choices, [id]: shown },
				chosen: report.chosen && (value === null ? report.chosen.filter(c => c !== id) : [...new Set([...report.chosen, id])]),
			},
			{ revalidate: false },
		)
		setSaving(true)
		const next = await savePrivacy(value === null ? { $unset: [id] } : { [id]: value }).finally(() =>
			setSaving(false),
		)
		if (!next) {
			toast(t("common.saveFailed"))
			mutate()
			return
		}
		mutate(next, { revalidate: false })
		const deleted = next.deleted ? next.deleted.listens + next.deleted.uses + next.deleted.clips : 0
		toast(
			value === null
				? t("privacy.backToDefault")
				: value
					? t("privacy.turnedOn")
					: deleted
						? t("privacy.turnedOffDeleted", { count: deleted })
						: t("privacy.turnedOff"),
		)
	}

	async function forget(what: ForgetTarget) {
		if (confirming !== what) {
			setConfirming(what)
			return
		}
		setConfirming(null)
		setBusy(true)
		const next = await forgetPrivacy(what)
		setBusy(false)
		if (!next) {
			toast(t("privacy.deleteFailed"))
			return
		}
		mutate(next, { revalidate: false })
		const d = next.deleted ?? { listens: 0, uses: 0, clips: 0 }
		toast(t("privacy.deleted", { listens: d.listens, uses: d.uses, clips: d.clips }))
	}

	return (
		<div className="max-w-lg">
			<h2 className="text-2xl font-bold mb-2">{t("nav.privacy")}</h2>
			<p className="text-sm text-zinc-500 mb-4">
				{t("privacy.intro")}{" "}
				<Link href="/privacy" className="text-indigo-400 underline">
					{t("privacy.policyLink")}
				</Link>
			</p>
			<div className="flex flex-col divide-y divide-white/5">
				{/* A bot from before a choice existed does not report it */}
				{OPTIONS.filter(id => id in report.choices).map(id => {
					const label = t(`privacy.option.${id}` as MessageKey)
					const description = t(`privacy.desc.${id}` as MessageKey)
					const stored = storedText(t, id, report)
					// Voice commands stay off, whatever they chose, until they agree to the terms
					const waiting = id === "voiceCommands" && report.available[id] && report.agreed === false
					const unused = !report.available[id]
						? ` ${t("privacy.unused")}`
						: waiting
							? ` ${t("privacy.notAgreed")}`
							: ""
					const checked = report.choices[id] && !waiting
					return (
						<Toggle
							key={id}
							label={label}
							description={`${description}${unused}${stored ? ` · ${stored}` : ""}`}
							checked={checked}
							disabled={saving || waiting}
							isDefault={isDefault(id) && !waiting}
							defaultLabel={t("privacy.notSet", { value: checked ? t("admin.on") : t("admin.off") })}
							// A gray switch's first click makes the default a choice of theirs
							onChange={(value) => toggle(id, isDefault(id) ? report.choices[id] : value)}
							onReset={report.chosen && !waiting ? () => toggle(id, null) : undefined}
						/>
					)
				})}
			</div>

			{report.topCommands.length > 0 && (
				<section className="mt-8">
					<h3 className="font-semibold mb-3">{t("privacy.topCommands")}</h3>
					<ul className="flex flex-col gap-2">
						{report.topCommands.map(({ name, count }) => {
							const most = report.topCommands[0]?.count ?? 1
							return (
								<li key={name} className="flex items-center gap-3 text-sm">
									<span className="w-28 shrink-0 font-mono text-zinc-300">/{name}</span>
									<span
										className="h-2 rounded-full bg-indigo-500"
										style={{ width: `${Math.max(4, (count / most) * 100)}%` }}
									/>
									<span className="text-zinc-500">{count}</span>
								</li>
							)
						})}
					</ul>
				</section>
			)}

			<section className="mt-8">
				<h3 className="font-semibold mb-1">{t("privacy.deleteTitle")}</h3>
				<p className="text-sm text-zinc-500 mb-3">{t("privacy.deleteHint")}</p>
				<div className="grid grid-cols-2 gap-2">
					{FORGET.map(id => (
						<Button
							key={id}
							variant={id === "all" || confirming === id ? "destructive" : "secondary"}
							disabled={busy}
							onClick={() => forget(id)}
						>
							{confirming === id ? t("privacy.tapAgain") : t(`privacy.forget.${id}` as MessageKey)}
						</Button>
					))}
				</div>
			</section>

			<section className="mt-8">
				<Button
					variant="secondary"
					className="w-full"
					onClick={async () => {
						if (!(await downloadPrivacyExport())) toast(t("privacy.downloadFailed"))
					}}
				>
					{t("privacy.download")}
				</Button>
			</section>
		</div>
	)
}
