"use client"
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

const OPTIONS: { id: PrivacyOption; label: string; description: string }[] = [
	{
		id: "listenHistory",
		label: "Listen history",
		description:
			"Songs played while you're in the voice channel, kept under your name so radio mode knows your taste in every server. Off: radio only learns from each server's own history.",
	},
	{
		id: "usageHistory",
		label: "Usage history",
		description:
			"Which commands you used, when and where, shown below as your stats. Never what you typed or said. Kept 90 days.",
	},
	{
		id: "wakeClips",
		label: "Voice clips",
		description:
			"The second or so of audio when you say the bot's name, kept to train it to hear the name better.",
	},
	{
		id: "transcriptLogs",
		label: "Voice transcripts in the log",
		description:
			"Your words after the bot's name may be written to its log while the owner tunes voice commands.",
	},
	{
		id: "voiceMemory",
		label: "Follow-ups",
		description:
			"What you asked the bot in the last minute, by voice or by tagging it, so \"a bit louder\" follows \"volume 40\". In memory only, never saved.",
	},
	{
		id: "chatContext",
		label: "Chat context",
		description:
			"Your last few messages in a text channel, shown to the bot's language model when someone tags it there, so it follows the conversation. Read at that moment, never saved.",
	},
]

/** Words added for the "Default" tick, kept together for translation. */
const STRINGS = {
	notSet: "Not set, using the default",
	on: "on",
	off: "off",
	backToDefault: "Back to the default",
}

const FORGET: { id: ForgetTarget; label: string }[] = [
	{ id: "listenHistory", label: "Listen history" },
	{ id: "usageHistory", label: "Usage history" },
	{ id: "wakeClips", label: "Voice clips" },
	{ id: "all", label: "Everything" },
]

function storedText(id: PrivacyOption, report: PrivacyReport) {
	const { listens, uses, clips } = report.stored
	if (id === "listenHistory") return `${listens} songs kept`
	if (id === "usageHistory") return `${uses} uses kept`
	if (id === "wakeClips") {
		return report.clipKeepDays > 0
			? `${clips} clips kept, each deleted after ${report.clipKeepDays} days; copies taken for training are kept until you turn this off or delete them`
			: `${clips} clips kept`
	}
	return null
}

/**
 * What the bot keeps about you: a switch for each kind, what is kept now, and
 * ways to delete or download it. Keyed by your linked Discord account.
 */
export function PrivacyView() {
	const { data, isLoading, mutate } = useSWR("/api/privacy", getPrivacy)
	const [confirming, setConfirming] = useState<ForgetTarget | null>(null)
	const [busy, setBusy] = useState(false)
	const [saving, setSaving] = useState(false)

	if (isLoading) return <Skeleton className="w-full h-60" />
	if (data === "unlinked") {
		return (
			<div className="max-w-lg">
				<h2 className="text-2xl font-bold mb-4">Privacy</h2>
				<p className="text-zinc-400">
					The bot keeps data under your Discord account. Link Discord on the Account tab
					to see and change it here, or use <code>/privacy</code> in Discord.
				</p>
			</div>
		)
	}
	if (!data) {
		return <p className="text-zinc-400">Could not load your privacy choices.</p>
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
			toast("Failed to save")
			mutate()
			return
		}
		mutate(next, { revalidate: false })
		const deleted = next.deleted ? next.deleted.listens + next.deleted.uses + next.deleted.clips : 0
		toast(
			value === null
				? STRINGS.backToDefault
				: value
					? "Turned on"
					: deleted
						? `Turned off and deleted ${deleted} items`
						: "Turned off",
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
			toast("Failed to delete")
			return
		}
		mutate(next, { revalidate: false })
		const d = next.deleted ?? { listens: 0, uses: 0, clips: 0 }
		toast(`Deleted ${d.listens} songs, ${d.uses} uses and ${d.clips} clips`)
	}

	return (
		<div className="max-w-lg">
			<h2 className="text-2xl font-bold mb-2">Privacy</h2>
			<p className="text-sm text-zinc-500 mb-4">
				Listen history, usage history and voice clips are on unless you turn them off.
				Turning something off also deletes what it kept.
			</p>
			<div className="flex flex-col divide-y divide-white/5">
				{OPTIONS.map(({ id, label, description }) => {
					const stored = storedText(id, report)
					const unused = report.available[id] ? "" : " Not used on this bot right now."
					return (
						<Toggle
							key={id}
							label={label}
							description={`${description}${unused}${stored ? ` · ${stored}` : ""}`}
							checked={report.choices[id]}
							disabled={saving}
							isDefault={isDefault(id)}
							defaultLabel={`${STRINGS.notSet} (${report.choices[id] ? STRINGS.on : STRINGS.off})`}
							// A gray switch's first click makes the default a choice of theirs
							onChange={(value) => toggle(id, isDefault(id) ? report.choices[id] : value)}
							onReset={report.chosen ? () => toggle(id, null) : undefined}
						/>
					)
				})}
			</div>

			{report.topCommands.length > 0 && (
				<section className="mt-8">
					<h3 className="font-semibold mb-3">Your most used commands</h3>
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
				<h3 className="font-semibold mb-1">Delete your data</h3>
				<p className="text-sm text-zinc-500 mb-3">Your choices stay as they are. Tap twice to confirm.</p>
				<div className="grid grid-cols-2 gap-2">
					{FORGET.map(({ id, label }) => (
						<Button
							key={id}
							variant={id === "all" || confirming === id ? "destructive" : "secondary"}
							disabled={busy}
							onClick={() => forget(id)}
						>
							{confirming === id ? "Tap again to delete" : label}
						</Button>
					))}
				</div>
			</section>

			<section className="mt-8">
				<Button
					variant="secondary"
					className="w-full"
					onClick={async () => {
						if (!(await downloadPrivacyExport())) toast("Failed to download")
					}}
				>
					Download everything kept about you
				</Button>
			</section>
		</div>
	)
}
