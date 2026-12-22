"use client"

import useSWR from "swr"
import { Pencil, Timer, Trash2 } from "lucide-react"
import { notify, undo } from "@/components/ui/toast"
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
	FeatureUnsupported,
	getPlayLimits,
	removePlayLimit,
	savePlayLimit,
	type PlayLimit,
	type PlayLimitInput,
	type PlayLimitsView,
} from "@/lib/api/songRules"
import { useT } from "@/components/i18n/i18n-provider"
import { useAdded } from "@/hooks/use-added"
import { useDraft, useRowForms, type Draft } from "@/hooks/use-row-forms"
import { EditButtons, setByName, setByText, toastError } from "@/components/dashboard/song-rules-view"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { Notice } from "@/components/ui/notice"
import { Card } from "@/components/ui/card"
import { actionsColumn, DataTable, LongText, type DataColumn } from "@/components/ui/data-table"
import { RulesSkeleton } from "./skeletons"
import { Segmented } from "@/components/ui/segmented"
import { Empty } from "@/components/ui/empty"
import { Pill } from "@/components/ui/pill"

/**
 * Play limits under a server's settings (or "All servers"): "at most N plays
 * every period" for a song, a name pattern, or a topic the bot's AI judges,
 * counted in each voice channel, the whole server, or (all servers only)
 * every server together. Added, edited and removed here.
 */

const UNITS = { minutes: 60 * 1000, hours: 60 * 60 * 1000, days: 24 * 60 * 60 * 1000 } as const
type Unit = keyof typeof UNITS
/** The periods the bot takes (lib/playLimitPlan.ts in amhra) */
const MIN_PERIOD_MS = UNITS.minutes
const MAX_PERIOD_MS = 365 * UNITS.days

const KIND_LABELS: Record<PlayLimit["kind"], MessageKey> = {
	name: "songRules.kindName",
	video: "songRules.kindVideo",
	topic: "playLimits.kindTopic",
}

const WHERE_LABELS: Record<PlayLimit["countIn"], MessageKey> = {
	channel: "playLimits.inChannel",
	server: "playLimits.inServer",
	global: "playLimits.inGlobal",
}

const UNIT_LABELS: Record<Unit, MessageKey> = {
	minutes: "playLimits.minutes",
	hours: "playLimits.hours",
	days: "playLimits.days",
}

/** A period as an amount of its largest whole unit */
function splitPeriod(ms: number): { amount: number; unit: Unit } {
	if (ms % UNITS.days === 0) return { amount: ms / UNITS.days, unit: "days" }
	if (ms % UNITS.hours === 0) return { amount: ms / UNITS.hours, unit: "hours" }
	return { amount: Math.round(ms / UNITS.minutes), unit: "minutes" }
}

function ruleText(t: T, limit: PlayLimit) {
	const { amount, unit } = splitPeriod(limit.periodMs)
	return t("playLimits.rule", {
		max: limit.max,
		amount,
		unit: t(UNIT_LABELS[unit]),
		where: t(WHERE_LABELS[limit.countIn]),
	})
}

function LimitForm({
	initial,
	draft,
	scope,
	topicsAllowed,
	submitLabel,
	onSubmit,
	onCancel,
}: {
	initial?: PlayLimit
	/** Of a row that is edited */
	draft?: Draft
	scope: "global" | "server"
	topicsAllowed: boolean
	submitLabel: string
	onSubmit: (limit: PlayLimitInput) => Promise<boolean>
	onCancel?: () => void
}) {
	const t = useT()
	const period = splitPeriod(initial?.periodMs ?? UNITS.days)
	const [kind, setKind] = useDraft<PlayLimit["kind"]>(draft, "kind", initial?.kind ?? "name")
	const [value, setValue] = useDraft(draft, "value", initial?.value ?? "")
	const [max, setMax] = useDraft(draft, "max", String(initial?.max ?? 3))
	const [amount, setAmount] = useDraft(draft, "amount", String(period.amount))
	const [unit, setUnit] = useDraft<Unit>(draft, "unit", period.unit)
	const [countIn, setCountIn] = useDraft<PlayLimit["countIn"]>(draft, "countIn", initial?.countIn ?? "server")
	const [reason, setReason] = useDraft(draft, "reason", initial?.reason ?? "")
	const kinds: PlayLimit["kind"][] = ["name", "video", ...(topicsAllowed || kind === "topic" ? (["topic"] as const) : [])]
	const places: PlayLimit["countIn"][] = ["channel", "server", ...(scope === "global" ? (["global"] as const) : [])]

	const submit = async () => {
		const plays = Number(max)
		const count = Number(amount)
		if (!Number.isInteger(plays) || plays < 1) return notify.warning(t("toast.check"), { description: t("playLimits.badMax") })
		if (!(count > 0)) return notify.warning(t("toast.check"), { description: t("playLimits.badPeriod") })
		const periodMs = Math.round(count * UNITS[unit])
		if (periodMs < MIN_PERIOD_MS || periodMs > MAX_PERIOD_MS) return notify.warning(t("toast.check"), { description: t("playLimits.periodRange") })
		if (!value.trim()) return
		const done = await onSubmit({
			kind,
			value,
			max: plays,
			periodMs,
			countIn,
			reason: reason || null,
		})
		if (done && !initial) {
			setValue("")
			setReason("")
		}
	}

	return (
		<form
			className="space-y-2 rounded-lg border border-ink/10 p-3"
			onSubmit={event => {
				event.preventDefault()
				void submit()
			}}
		>
			<div className="flex flex-wrap gap-2">
				<Segmented
					aria-label={t("playLimits.limitWhat")}
					value={kind}
					onChange={setKind}
					options={kinds.map(k => ({ value: k, label: t(KIND_LABELS[k]) }))}
				/>
				<Input
					className="min-w-48 flex-1"
					aria-label={t(KIND_LABELS[kind])}
					placeholder={
						kind === "video"
							? t("songRules.videoPlaceholder")
							: kind === "topic"
								? t("playLimits.topicPlaceholder")
								: t("songRules.patternPlaceholder")
					}
					value={value}
					onChange={event => setValue(event.target.value)}
				/>
			</div>
			{kind === "topic" && <p className="text-xs text-zinc-500">{t("playLimits.topicHelp")}</p>}
			<div className="flex flex-wrap items-center gap-2 text-sm text-zinc-300">
				<span>{t("playLimits.atMost")}</span>
				<Input
					className="w-28 pointer-coarse:w-36"
					type="number"
					numpad="digits"
					min={1}
					aria-label={t("playLimits.plays")}
					value={max}
					onChange={event => setMax(event.target.value)}
				/>
				<span>{t("playLimits.timesEvery")}</span>
				<Input
					className="w-28 pointer-coarse:w-36"
					type="number"
					numpad="digits"
					min={1}
					aria-label={t("playLimits.periodAmount")}
					value={amount}
					onChange={event => setAmount(event.target.value)}
				/>
				<div className="w-32">
					<Select value={unit} onValueChange={v => setUnit(v as Unit)}>
						<SelectTrigger aria-label={t("playLimits.periodUnit")}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{(Object.keys(UNITS) as Unit[]).map(u => (
								<SelectItem key={u} value={u}>
									{t(UNIT_LABELS[u])}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="w-56">
					<Select value={countIn} onValueChange={v => setCountIn(v as PlayLimit["countIn"])}>
						<SelectTrigger aria-label={t("playLimits.countWhere")}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{places.map(p => (
								<SelectItem key={p} value={p}>
									{t(WHERE_LABELS[p])}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>
			<div className="flex flex-wrap gap-2">
				<Input
					className="min-w-48 flex-1"
					aria-label={t("songRules.reason")}
					placeholder={t("songRules.reasonPlaceholder")}
					value={reason}
					onChange={event => setReason(event.target.value)}
				/>
				<Button type="submit" disabled={!value.trim()}>
					{submitLabel}
				</Button>
				{onCancel && (
					<Button type="button" variant="outline" onClick={onCancel}>
						{t("common.cancel")}
					</Button>
				)}
			</div>
		</form>
	)
}

function LimitTable({
	limits,
	added,
	view,
	scope,
	onSave,
	onRemove,
}: {
	limits: PlayLimit[]
	/** The one to show, just added */
	added?: string
	view: PlayLimitsView
	scope: "global" | "server"
	/** Without these two they are only shown */
	onSave?: (limit: PlayLimit, input: PlayLimitInput) => Promise<boolean>
	onRemove?: (limit: PlayLimit) => void
}) {
	const t = useT()
	const forms = useRowForms()
	const nameOf = (limit: PlayLimit) => (limit.kind === "video" ? (limit.title ?? limit.value) : limit.value)
	const kindOf = (limit: PlayLimit) => <Pill plain>{t(KIND_LABELS[limit.kind])}</Pill>
	const what = (limit: PlayLimit) => (
		<p className="font-medium text-zinc-100 [overflow-wrap:anywhere]">
			{limit.kind === "video" ? (
				<a
					href={`https://www.youtube.com/watch?v=${limit.value}`}
					target="_blank"
					rel="noreferrer"
					className="hover:underline"
				>
					{nameOf(limit)}
				</a>
			) : limit.kind === "name" ? (
				<code className="rounded bg-ink/5 px-1">{nameOf(limit)}</code>
			) : (
				<span>“{nameOf(limit)}”</span>
			)}
		</p>
	)
	const buttons = (limit: PlayLimit) => (
		<EditButtons
			edit={t("songRules.editN", { name: nameOf(limit) })}
			remove={t("playLimits.removeN", { name: nameOf(limit) })}
			removeTitle={t("common.remove")}
			onEdit={() => forms.edit(limit.id)}
			onRemove={() => onRemove?.(limit)}
		/>
	)
	const columns: DataColumn<PlayLimit>[] = [
		{ id: "what", header: t("table.colSong"), className: "w-1/3", cell: limit => <LongText className="min-w-40">{what(limit)}</LongText> },
		{ id: "type", header: t("table.colType"), cell: kindOf },
		{
			id: "limit",
			header: t("table.colLimit"),
			className: "w-1/3",
			cell: limit => <LongText className="min-w-32 text-violet-200">{ruleText(t, limit)}</LongText>,
		},
		{ id: "by", header: t("table.colSetBy"), cell: limit => <LongText>{setByName(t, limit)}</LongText> },
		{ id: "reason", header: t("songRules.reason"), cell: limit => <LongText className="min-w-28">{limit.reason ?? "—"}</LongText> },
		...(onSave ? [actionsColumn(t, buttons)] : []),
	]
	return (
		<DataTable
			rows={limits}
			columns={columns}
			rowKey={limit => limit.id}
			reveal={added}
			instead={limit => {
				const draft = forms.draftOf(limit.id)
				return (
					onSave &&
					draft && (
						<LimitForm
							initial={limit}
							draft={draft}
							scope={scope}
							topicsAllowed={view.topicsAllowed}
							submitLabel={t("songRules.save")}
							onSubmit={async input => {
								const done = await onSave(limit, input)
								if (done) forms.close(limit.id)
								return done
							}}
							onCancel={() => forms.close(limit.id)}
						/>
					)
				)
			}}
			item={limit => (
				<div className="flex items-start gap-3">
					<div className="min-w-0 flex-1 space-y-1">
						{what(limit)}
						{kindOf(limit)}
						<p className="text-sm text-violet-200">{ruleText(t, limit)}</p>
						<p className="text-xs text-zinc-500">
							{setByText(t, limit)}
							{limit.reason && <span className="block text-zinc-400">{limit.reason}</span>}
						</p>
					</div>
					{onSave && buttons(limit)}
				</div>
			)}
		/>
	)
}

export function PlayLimitsSection({ id }: { id: string }) {
	const t = useT()
	const { data, error, isLoading, mutate } = useSWR(["/api/servers/limits", id], () => getPlayLimits(id), {
		shouldRetryOnError: false,
	})

	const { added, showAdded } = useAdded(data?.limits.map(limit => limit.id) ?? [])

	const frame = { icon: <Timer aria-hidden />, title: t("playLimits.title"), hint: id === "global" ? t("playLimits.introAll") : t("playLimits.intro") }
	if (isLoading) return <RulesSkeleton quiet {...frame} columns={["table.colSong", "table.colType", "table.colLimit", "table.colSetBy", "songRules.reason"]} />
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <Notice tone="critical">{t("playLimits.loadFailed")}</Notice>

	const scope = id === "global" ? "global" : "server"
	const apply = async (done: Promise<{ view: PlayLimitsView } | { error: string }>) => {
		const result = await done
		if ("error" in result) {
			toastError(t, result.error, "songRules.saveFailed", {
				full: t("playLimits.full", { max: data.max }),
				"ai-not-allowed": t(scope === "global" ? "playLimits.aiNeedsFlag" : "playLimits.aiNotAllowed"),
			})
			void mutate()
			return false
		}
		await mutate(result.view, { revalidate: false })
		return true
	}
	const remove = async (limit: PlayLimit) => {
		if (!(await apply(removePlayLimit(id, limit.id)))) return
		const { kind, value, max, periodMs, countIn, reason } = limit
		notify.success(t("playLimits.removed"), {
			description: limit.title ?? value,
			icon: <Trash2 />,
			action: undo(t, () => void apply(savePlayLimit(id, null, { kind, value, max, periodMs, countIn, reason: reason ?? null }))),
		})
	}
	const hasTopics = [...data.limits, ...data.global].some(limit => limit.kind === "topic")

	return (
		<Card {...frame}>

			{hasTopics && !data.modelReady && (
				<Notice tone="warning" className="mb-4">
					{t("playLimits.noModel")}
				</Notice>
			)}

			{data.canEdit && (
				<div className="mb-5">
					<LimitForm
						scope={scope}
						topicsAllowed={data.topicsAllowed}
						submitLabel={t("playLimits.add")}
						onSubmit={async input => {
							const done = await apply(savePlayLimit(id, null, input))
							if (done) showAdded()
							return done
						}}
					/>
				</div>
			)}

			{data.limits.length === 0 ? (
				<Empty small icon={<Timer />} title={t("playLimits.none")} />
			) : (
				<LimitTable
					limits={data.limits}
					added={added}
					view={data}
					scope={scope}
					onSave={data.canEdit ? (limit, input) => apply(savePlayLimit(id, limit.id, input)) : undefined}
					onRemove={limit => void remove(limit)}
				/>
			)}

			{data.global.length > 0 && (
				<div className="mt-5">
					<h4 className="mb-2 text-sm font-medium text-zinc-300">{t("playLimits.globalLimits")}</h4>
					<LimitTable limits={data.global} view={data} scope="global" />
				</div>
			)}
		</Card>
	)
}
