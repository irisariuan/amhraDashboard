"use client"
import Link from "next/link"
import { useState } from "react"
import useSWR from "swr"
import { Download, ShieldCheck, Trash2 } from "lucide-react"
import { notify, retry, undo } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { PrivacySkeleton } from "./skeletons"
import { Card, PageHeader } from "@/components/ui/card"
import { useConfirm } from "@/components/ui/confirm"
import { Notice } from "@/components/ui/notice"
import { Progress } from "@/components/ui/progress"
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
	const { ask, box } = useConfirm()
	const [busy, setBusy] = useState(false)
	const [saving, setSaving] = useState(false)

	if (isLoading) {
		return (
			<PrivacySkeleton
				options={OPTIONS.map(id => ({
					label: t(`privacy.option.${id}` as MessageKey),
					description: t(`privacy.desc.${id}` as MessageKey),
				}))}
			/>
		)
	}
	if (data === "unlinked") {
		return (
			<div className="mx-auto w-full max-w-2xl">
				<PageHeader title={t("nav.privacy")} />
				<Notice>
					{t("privacy.unlinkedBefore")}<code>/privacy</code>{t("privacy.unlinkedAfter")}
				</Notice>
			</div>
		)
	}
	if (!data) {
		return <Notice tone="critical">{t("privacy.loadFailed")}</Notice>
	}
	const report = data

	// Older bots don't say which were chosen: everything then looks chosen
	const isDefault = (id: PrivacyOption) => !!report.chosen && !report.chosen.includes(id)

	/** `before` is what Undo goes back to. By then, what is shown here is out of date */
	async function toggle(id: PrivacyOption, value: boolean | null, before: boolean | null = isDefault(id) ? null : report.choices[id]) {
		const shown = value ?? report.defaults?.[id] ?? report.choices[id]
		// From what is shown by then: Undo comes later, after other changes maybe
		mutate(
			now =>
				now && now !== "unlinked"
					? {
							...now,
							choices: { ...now.choices, [id]: shown },
							chosen: now.chosen && (value === null ? now.chosen.filter(c => c !== id) : [...new Set([...now.chosen, id])]),
						}
					: now,
			{ revalidate: false },
		)
		setSaving(true)
		const next = await savePrivacy(value === null ? { $unset: [id] } : { [id]: value }).finally(() =>
			setSaving(false),
		)
		if (!next) {
			notify.error(t("common.saveFailed"), { description: t("toast.refused"), action: retry(t, () => void toggle(id, value, before)) })
			mutate()
			return
		}
		mutate(next, { revalidate: false })
		const deleted = next.deleted ? next.deleted.listens + next.deleted.uses + next.deleted.clips : 0
		const what = t(`privacy.option.${id}` as MessageKey)
		notify.success(t(value === null ? "privacy.backToDefault" : value ? "privacy.turnedOn" : "privacy.turnedOff"), {
			description: deleted ? t("privacy.alsoDeleted", { what, count: deleted }) : what,
			icon: <ShieldCheck />,
			// What was deleted does not come back, so that is not offered as if it did
			action: deleted ? undefined : undo(t, () => void toggle(id, before, value)),
		})
	}

	async function download() {
		if (await downloadPrivacyExport()) return
		notify.error(t("privacy.downloadFailed"), { description: t("toast.refused"), action: retry(t, () => void download()) })
	}

	async function forget(what: ForgetTarget) {
		setBusy(true)
		const next = await forgetPrivacy(what)
		setBusy(false)
		if (!next) {
			notify.error(t("privacy.deleteFailed"), { description: t("toast.refused"), action: retry(t, () => void forget(what)) })
			return
		}
		mutate(next, { revalidate: false })
		const d = next.deleted ?? { listens: 0, uses: 0, clips: 0 }
		notify.success(t("privacy.deletedTitle"), {
			description: t("privacy.deleted", { listens: d.listens, uses: d.uses, clips: d.clips }),
			icon: <Trash2 />,
		})
	}

	return (
		<div className="mx-auto w-full max-w-2xl">
			{box}
			<PageHeader title={t("nav.privacy")}>
				{t("privacy.intro")}{" "}
				<Link href="/privacy" className="text-sky-300 underline underline-offset-2">
					{t("privacy.policyLink")}
				</Link>
			</PageHeader>
			<Card className="flex flex-col divide-y divide-ink/5 py-1 sm:py-1">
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
							// A gray switch's first click makes the default a choice of theirs. A drag names a side
							onChange={(value, dragged) => toggle(id, isDefault(id) && !dragged ? report.choices[id] : value)}
							onReset={report.chosen && !waiting ? () => toggle(id, null) : undefined}
						/>
					)
				})}
			</Card>

			{report.topCommands.length > 0 && (
				<Card className="mt-6" title={t("privacy.topCommands")}>
					<ul className="flex flex-col gap-3">
						{report.topCommands.map(({ name, count }) => (
							<li key={name}>
								<Progress meter label={`/${name}`} detail={count} value={count} max={report.topCommands[0]?.count ?? 1} />
							</li>
						))}
					</ul>
				</Card>
			)}

			<Card className="mt-6" title={t("privacy.deleteTitle")} hint={t("privacy.deleteHint")}>
				<div className="grid gap-2 sm:grid-cols-2">
					{FORGET.map(id => {
						const what = t(`privacy.forget.${id}` as MessageKey)
						return (
							<Button
								key={id}
								variant={id === "all" ? "destructive" : "outline"}
								// Not `disabled`: it gets the focus back after the question
								aria-disabled={busy || undefined}
								onClick={() =>
									!busy &&
									ask({
										title: t("privacy.deleteAsk", { what }),
										body: t("privacy.deleteFinal"),
										label: t("privacy.delete"),
										danger: true,
										...(id === "all" && { slide: { label: t("privacy.slideToDelete"), done: t("privacy.deleting") } }),
										yes: () => void forget(id),
									})
								}
							>
								{what}
							</Button>
						)
					})}
				</div>
			</Card>

			<Button
				variant="outline"
				className="mt-6 w-full"
				onClick={() => void download()}
			>
				<Download aria-hidden className="h-4 w-4" />
				{t("privacy.download")}
			</Button>
		</div>
	)
}
