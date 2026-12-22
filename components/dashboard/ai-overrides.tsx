"use client"

import { useState } from "react"
import { Bot, Check, Undo2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Pill } from "@/components/ui/pill"
import { useT } from "@/components/i18n/i18n-provider"
import { formatLogDate } from "@/lib/format"
import type { AiOverride, AiReviewView, RecentReview } from "@/lib/api/songRules"

/**
 * Where an admin decides on one song in place of the AI: always play it, or
 * never. By link, or with the buttons on what the AI decided lately. Songs
 * set here are listed first, and can be changed or handed back to the AI.
 */

type Choose = (video: string, allow: boolean) => Promise<boolean>

function SongLink({ videoId, title }: { videoId: string; title?: string }) {
	return (
		<a
			href={`https://www.youtube.com/watch?v=${videoId}`}
			target="_blank"
			rel="noreferrer"
			className="break-words text-sm font-medium text-zinc-100 hover:underline"
		>
			{title ?? videoId}
		</a>
	)
}

/** Always allow and Always block; the one already chosen is left out */
function ChooseButtons({
	song,
	current,
	disabled,
	onChoose,
}: {
	/** What to choose for; named for screen readers, as the buttons repeat on every row */
	song?: string
	current?: boolean
	disabled?: boolean
	onChoose: (allow: boolean) => Promise<unknown>
}) {
	const t = useT()
	const [busy, setBusy] = useState<boolean | null>(null)
	const choose = async (allow: boolean) => {
		setBusy(allow)
		await onChoose(allow)
		setBusy(null)
	}
	return (
		<>
			{current !== true && (
				<Button
					type="button"
					size="sm"
					variant="outline"
					loading={busy === true}
					disabled={disabled || busy !== null}
					aria-label={song && t("songRules.alwaysAllowN", { name: song })}
					onClick={() => void choose(true)}
				>
					<Check aria-hidden="true" className="text-emerald-300" />
					{t("songRules.alwaysAllow")}
				</Button>
			)}
			{current !== false && (
				<Button
					type="button"
					size="sm"
					variant="outline"
					loading={busy === false}
					disabled={disabled || busy !== null}
					aria-label={song && t("songRules.alwaysBlockN", { name: song })}
					onClick={() => void choose(false)}
				>
					<X aria-hidden="true" className="text-red-300" />
					{t("songRules.alwaysBlock")}
				</Button>
			)}
		</>
	)
}

const ROW = "flex flex-col gap-2 rounded-lg border border-ink/10 p-3 sm:flex-row sm:items-center sm:gap-3"

function OverrideRow({
	entry,
	onChoose,
	onRemove,
}: {
	entry: AiOverride
	onChoose?: Choose
	onRemove?: (videoId: string) => Promise<boolean>
}) {
	const t = useT()
	const [removing, setRemoving] = useState(false)
	const name = entry.title ?? entry.videoId
	return (
		<li className={ROW}>
			<div className="min-w-0 flex-1 space-y-1">
				<SongLink videoId={entry.videoId} title={entry.title} />
				<p className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
					<Pill tone={entry.allow ? "good" : "critical"}>
						{t(entry.allow ? "songRules.alwaysAllowed" : "songRules.alwaysBlocked")}
					</Pill>
					{t("songRules.byName", { name: entry.by ?? t("songRules.botAdmin") })}
				</p>
			</div>
			{onChoose && onRemove && (
				<span className="flex shrink-0 flex-wrap items-center gap-2">
					<ChooseButtons
						song={name}
						current={entry.allow}
						disabled={removing}
						onChoose={allow => onChoose(entry.videoId, allow)}
					/>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						loading={removing}
						title={t("songRules.letAiDecide")}
						aria-label={t("songRules.letAiDecideN", { name })}
						onClick={async () => {
							setRemoving(true)
							await onRemove(entry.videoId)
							setRemoving(false)
						}}
						className="shrink-0 text-zinc-400"
					>
						<Undo2 aria-hidden="true" />
					</Button>
				</span>
			)}
		</li>
	)
}

function RecentRow({ review, onChoose }: { review: RecentReview; onChoose?: Choose }) {
	const t = useT()
	return (
		<li className={ROW}>
			<div className="min-w-0 flex-1 space-y-1">
				<SongLink videoId={review.videoId} title={review.title} />
				<p className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
					<Pill plain={review.allow} tone={review.allow ? "neutral" : "warning"}>
						{t(review.allow ? "songRules.aiLetThrough" : "songRules.aiSkipped")}
					</Pill>
					{formatLogDate(review.at, t.lang)}
				</p>
				{review.reason && <p className="break-words text-xs text-zinc-400">{review.reason}</p>}
			</div>
			{onChoose && (
				<span className="flex shrink-0 flex-wrap gap-2">
					<ChooseButtons song={review.title} onChoose={allow => onChoose(review.videoId, allow)} />
				</span>
			)}
		</li>
	)
}

const SHOWN = 5

export function AiOverrides({
	data,
	editable,
	onChoose,
	onRemove,
}: {
	data: AiReviewView
	editable: boolean
	onChoose: Choose
	onRemove: (videoId: string) => Promise<boolean>
}) {
	const t = useT()
	const [link, setLink] = useState("")
	const [all, setAll] = useState(false)
	// A bot from before this has no such lists
	if (!data.overrides) return null

	const isServer = data.scope === "server"
	const global = data.globalOverrides ?? []
	const decided = new Set([...data.overrides, ...global].map(entry => entry.videoId))
	const recent = (data.recent ?? []).filter(review => !decided.has(review.videoId))

	return (
		<>
			<section className="rounded-lg border border-ink/10 p-3">
				<h4 className="text-sm font-medium text-zinc-100">{t("songRules.overridesTitle")}</h4>
				<p className="mb-3 text-xs text-zinc-500">
					{t(isServer ? "songRules.overridesHint" : "songRules.overridesHintAll")}
				</p>
				{editable && (
					<div className="mb-3 flex flex-wrap items-center gap-2">
						<Input
							className="min-w-48 flex-1"
							aria-label={t("songRules.videoLink")}
							placeholder={t("songRules.videoPlaceholder")}
							value={link}
							onChange={event => setLink(event.target.value)}
						/>
						<ChooseButtons
							disabled={!link.trim()}
							onChoose={async allow => {
								if (await onChoose(link.trim(), allow)) setLink("")
							}}
						/>
					</div>
				)}
				{data.overrides.length === 0 ? (
					<Empty small icon={<Bot />} title={t("songRules.noOverrides")} />
				) : (
					<ul className="space-y-2">
						{data.overrides.map(entry => (
							<OverrideRow
								key={entry.videoId}
								entry={entry}
								onChoose={editable ? onChoose : undefined}
								onRemove={editable ? onRemove : undefined}
							/>
						))}
					</ul>
				)}
				{global.length > 0 && (
					<div className="mt-4">
						<h5 className="mb-2 text-xs font-medium text-zinc-300">{t("songRules.globalOverrides")}</h5>
						<ul className="space-y-2 opacity-80">
							{global.map(entry => (
								<OverrideRow key={entry.videoId} entry={entry} />
							))}
						</ul>
					</div>
				)}
			</section>

			{isServer && recent.length > 0 && (
				<section className="rounded-lg border border-ink/10 p-3">
					<h4 className="text-sm font-medium text-zinc-100">{t("songRules.recentTitle")}</h4>
					<p className="mb-3 text-xs text-zinc-500">{t("songRules.recentHint")}</p>
					<ul className="space-y-2">
						{recent.slice(0, all ? undefined : SHOWN).map(review => (
							<RecentRow key={review.videoId} review={review} onChoose={editable ? onChoose : undefined} />
						))}
					</ul>
					{!all && recent.length > SHOWN && (
						<Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setAll(true)}>
							{t("moderation.showMore")}
						</Button>
					)}
				</section>
			)}
		</>
	)
}
