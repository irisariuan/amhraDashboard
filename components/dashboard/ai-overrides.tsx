"use client"

import { useState } from "react"
import { Bot, Check, Undo2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useConfirm } from "@/components/ui/confirm"
import { actionsColumn, DataTable, LongText, type DataColumn } from "@/components/ui/data-table"
import { Empty } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Notice } from "@/components/ui/notice"
import { Pill } from "@/components/ui/pill"
import { useT } from "@/components/i18n/i18n-provider"
import { useAdded } from "@/hooks/use-added"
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
			className="text-sm font-medium [overflow-wrap:anywhere] text-zinc-100 hover:underline"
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
					icon={<Check aria-hidden="true" className="text-emerald-300" />}
					disabled={disabled || busy !== null}
					aria-label={song && t("songRules.alwaysAllowN", { name: song })}
					onClick={() => void choose(true)}
				>
					{t("songRules.alwaysAllow")}
				</Button>
			)}
			{current !== false && (
				<Button
					type="button"
					size="sm"
					variant="outline"
					loading={busy === false}
					icon={<X aria-hidden="true" className="text-red-300" />}
					disabled={disabled || busy !== null}
					aria-label={song && t("songRules.alwaysBlockN", { name: song })}
					onClick={() => void choose(false)}
				>
					{t("songRules.alwaysBlock")}
				</Button>
			)}
		</>
	)
}

/** Decide the other way, or hand the song back to the AI */
function OverrideButtons({
	entry,
	onChoose,
	onRemove,
}: {
	entry: AiOverride
	onChoose: Choose
	onRemove: (videoId: string) => Promise<boolean>
}) {
	const t = useT()
	const [removing, setRemoving] = useState(false)
	const name = entry.title ?? entry.videoId
	return (
		<span className="flex flex-wrap items-center gap-2 @[54rem]:flex-nowrap">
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
	)
}

function OverrideTable({
	entries,
	added,
	onChoose,
	onRemove,
}: {
	entries: AiOverride[]
	/** The one to show, just added */
	added?: string
	/** Without these two they are only shown */
	onChoose?: Choose
	onRemove?: (videoId: string) => Promise<boolean>
}) {
	const t = useT()
	const choice = (entry: AiOverride) => (
		<Pill tone={entry.allow ? "good" : "critical"}>
			{t(entry.allow ? "songRules.alwaysAllowed" : "songRules.alwaysBlocked")}
		</Pill>
	)
	const buttons = (entry: AiOverride) =>
		onChoose && onRemove && <OverrideButtons entry={entry} onChoose={onChoose} onRemove={onRemove} />
	const by = (entry: AiOverride) => entry.by ?? t("songRules.botAdmin")
	const columns: DataColumn<AiOverride>[] = [
		{
			id: "song",
			header: t("table.colSong"),
			className: "w-full",
			cell: entry => (
				<LongText className="min-w-40">
					<SongLink videoId={entry.videoId} title={entry.title} />
				</LongText>
			),
		},
		{ id: "choice", header: t("table.colChoice"), cell: choice },
		{ id: "by", header: t("table.colSetBy"), cell: entry => <LongText>{by(entry)}</LongText> },
		...(onChoose ? [actionsColumn(t, buttons)] : []),
	]
	return (
		<DataTable
			rows={entries}
			columns={columns}
			rowKey={entry => entry.videoId}
			reveal={added}
			item={entry => (
				<div className="space-y-2">
					<SongLink videoId={entry.videoId} title={entry.title} />
					<p className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
						{choice(entry)}
						{t("songRules.byName", { name: by(entry) })}
					</p>
					{buttons(entry)}
				</div>
			)}
		/>
	)
}

function RecentTable({ reviews, onChoose }: { reviews: RecentReview[]; onChoose?: Choose }) {
	const t = useT()
	const answer = (review: RecentReview) => (
		<Pill plain={review.allow} tone={review.allow ? "neutral" : "warning"}>
			{t(review.allow ? "songRules.aiLetThrough" : "songRules.aiSkipped")}
		</Pill>
	)
	const buttons = (review: RecentReview) =>
		onChoose && (
			<span className="flex flex-wrap gap-2 @[54rem]:flex-nowrap">
				<ChooseButtons song={review.title} onChoose={allow => onChoose(review.videoId, allow)} />
			</span>
		)
	const song = (review: RecentReview) => (
		<div className="space-y-1">
			<SongLink videoId={review.videoId} title={review.title} />
			{review.reason && <p className="text-xs text-zinc-400 [overflow-wrap:anywhere]">{review.reason}</p>}
		</div>
	)
	const columns: DataColumn<RecentReview>[] = [
		{ id: "song", header: t("table.colSong"), className: "w-full", cell: review => <LongText className="min-w-40">{song(review)}</LongText>, sort: review => review.title },
		{ id: "result", header: t("table.colResult"), cell: answer },
		{
			id: "time",
			header: t("logs.colTime"),
			cell: review => <span className="whitespace-nowrap text-xs text-zinc-500">{formatLogDate(review.at, t.lang)}</span>,
			sort: review => review.at,
		},
		...(onChoose ? [actionsColumn(t, buttons)] : []),
	]
	return (
		<DataTable
			rows={reviews}
			columns={columns}
			rowKey={review => review.videoId}
			pageSizes={[5, 10, 25]}
			item={review => (
				<div className="space-y-2">
					{song(review)}
					<p className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
						{answer(review)}
						{formatLogDate(review.at, t.lang)}
					</p>
					{buttons(review)}
				</div>
			)}
		/>
	)
}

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
	const { ask, box } = useConfirm()
	const { added, showAdded } = useAdded(data.overrides?.map(entry => entry.videoId) ?? [])
	// A bot from before this has no such lists
	if (!data.overrides) return null

	const isServer = data.scope === "server"
	const global = data.globalOverrides ?? []
	const decided = new Set([...data.overrides, ...global].map(entry => entry.videoId))
	const recent = (data.recent ?? []).filter(review => !decided.has(review.videoId))

	const off = isServer && !(data.enabled && data.effectiveAllowed)

	/** Blocking in every server stops the song wherever it plays, so that is asked first */
	const choose: Choose = async (video, allow) => {
		const save = async () => {
			const saved = await onChoose(video, allow)
			if (saved) {
				showAdded()
				setLink(typed => (typed.trim() === video ? "" : typed))
			}
			return saved
		}
		if (isServer || allow) return save()
		ask({
			title: t("songRules.blockAllAsk"),
			body: t("songRules.blockAllBody"),
			label: t("songRules.alwaysBlock"),
			danger: true,
			yes: () => void save(),
		})
		return false
	}

	return (
		<>
			{box}
			<section className="rounded-lg border border-ink/10 p-3">
				<h4 className="text-sm font-medium text-zinc-100">{t("songRules.overridesTitle")}</h4>
				<p className="mb-3 text-xs text-zinc-500">
					{t(isServer ? "songRules.overridesHint" : "songRules.overridesHintAll")}
				</p>
				{off && (
					<Notice tone="info" className="mb-3">
						{t("songRules.overridesOff")}
					</Notice>
				)}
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
							onChoose={allow => choose(link.trim(), allow)}
						/>
					</div>
				)}
				{data.overrides.length === 0 ? (
					<Empty small icon={<Bot />} title={t("songRules.noOverrides")} />
				) : (
					<OverrideTable
						entries={data.overrides}
						added={added}
						onChoose={editable ? choose : undefined}
						onRemove={editable ? onRemove : undefined}
					/>
				)}
				{global.length > 0 && (
					<div className="mt-4">
						<h5 className="mb-2 text-xs font-medium text-zinc-300">{t("songRules.globalOverrides")}</h5>
						<OverrideTable entries={global} />
					</div>
				)}
			</section>

			{isServer && recent.length > 0 && (
				<section className="rounded-lg border border-ink/10 p-3">
					<h4 className="text-sm font-medium text-zinc-100">{t("songRules.recentTitle")}</h4>
					<p className="mb-3 text-xs text-zinc-500">{t("songRules.recentHint")}</p>
					<RecentTable reviews={recent} onChoose={editable ? choose : undefined} />
				</section>
			)}
		</>
	)
}
