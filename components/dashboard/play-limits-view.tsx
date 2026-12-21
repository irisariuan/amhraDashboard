"use client"

import { useState } from "react"
import useSWR from "swr"
import { Pencil, Timer, Trash2 } from "lucide-react"
import { toast } from "sonner"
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
import { setByText, toastError } from "@/components/dashboard/song-rules-view"
import type { MessageKey, T } from "@/lib/i18n/translate"

/**
 * Play limits under a server's settings (or "All servers"): "at most N plays
 * every period" for a song, a name pattern, or a topic the bot's AI judges,
 * counted in each voice channel, the whole server, or (all servers only)
 * every server together. Added, edited and removed here.
 */

const CARD = "rounded-xl border border-white/10 bg-white/[0.03] p-5"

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
	scope,
	topicsAllowed,
	submitLabel,
	onSubmit,
	onCancel,
}: {
	initial?: PlayLimit
	scope: "global" | "server"
	topicsAllowed: boolean
	submitLabel: string
	onSubmit: (limit: PlayLimitInput) => Promise<boolean>
	onCancel?: () => void
}) {
	const t = useT()
	const period = splitPeriod(initial?.periodMs ?? UNITS.days)
	const [kind, setKind] = useState<PlayLimit["kind"]>(initial?.kind ?? "name")
	const [value, setValue] = useState(initial?.value ?? "")
	const [max, setMax] = useState(String(initial?.max ?? 3))
	const [amount, setAmount] = useState(String(period.amount))
	const [unit, setUnit] = useState<Unit>(period.unit)
	const [countIn, setCountIn] = useState<PlayLimit["countIn"]>(initial?.countIn ?? "server")
	const [reason, setReason] = useState(initial?.reason ?? "")
	const kinds: PlayLimit["kind"][] = ["name", "video", ...(topicsAllowed || kind === "topic" ? (["topic"] as const) : [])]
	const places: PlayLimit["countIn"][] = ["channel", "server", ...(scope === "global" ? (["global"] as const) : [])]

	const submit = async () => {
		const plays = Number(max)
		const count = Number(amount)
		if (!Number.isInteger(plays) || plays < 1) return toast(t("playLimits.badMax"))
		if (!(count > 0)) return toast(t("playLimits.badPeriod"))
		const periodMs = Math.round(count * UNITS[unit])
		if (periodMs < MIN_PERIOD_MS || periodMs > MAX_PERIOD_MS) return toast(t("playLimits.periodRange"))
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
			className="space-y-2 rounded-lg border border-white/10 p-3"
			onSubmit={event => {
				event.preventDefault()
				void submit()
			}}
		>
			<div className="flex flex-wrap gap-2">
				<div className="w-40">
					<Select value={kind} onValueChange={v => setKind(v as PlayLimit["kind"])}>
						<SelectTrigger aria-label={t("playLimits.limitWhat")}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{kinds.map(k => (
								<SelectItem key={k} value={k}>
									{t(KIND_LABELS[k])}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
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
					className="w-20"
					type="number"
					min={1}
					aria-label={t("playLimits.plays")}
					value={max}
					onChange={event => setMax(event.target.value)}
				/>
				<span>{t("playLimits.timesEvery")}</span>
				<Input
					className="w-20"
					type="number"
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
					<Button type="button" variant="secondary" onClick={onCancel}>
						{t("common.cancel")}
					</Button>
				)}
			</div>
		</form>
	)
}

function LimitRow({
	limit,
	view,
	scope,
	editable,
	onSave,
	onRemove,
}: {
	limit: PlayLimit
	view: PlayLimitsView
	scope: "global" | "server"
	editable: boolean
	onSave: (limit: PlayLimitInput) => Promise<boolean>
	onRemove: () => void
}) {
	const t = useT()
	const [editing, setEditing] = useState(false)
	const name = limit.kind === "video" ? (limit.title ?? limit.value) : limit.value

	if (editing) {
		return (
			<li>
				<LimitForm
					initial={limit}
					scope={scope}
					topicsAllowed={view.topicsAllowed}
					submitLabel={t("songRules.save")}
					onSubmit={async input => {
						const done = await onSave(input)
						if (done) setEditing(false)
						return done
					}}
					onCancel={() => setEditing(false)}
				/>
			</li>
		)
	}

	return (
		<li className="flex items-start gap-3 rounded-lg border border-white/10 p-3">
			<span className="mt-0.5 shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-xs text-zinc-400">
				{t(KIND_LABELS[limit.kind])}
			</span>
			<div className="min-w-0 flex-1 space-y-0.5">
				<p className="break-words text-sm font-medium text-zinc-100">
					{limit.kind === "video" ? (
						<a
							href={`https://www.youtube.com/watch?v=${limit.value}`}
							target="_blank"
							rel="noreferrer"
							className="hover:underline"
						>
							{name}
						</a>
					) : limit.kind === "name" ? (
						<code className="rounded bg-white/5 px-1">{name}</code>
					) : (
						<span>“{name}”</span>
					)}
				</p>
				<p className="text-sm text-violet-200">{ruleText(t, limit)}</p>
				<p className="text-xs text-zinc-500">
					{setByText(t, limit)}
					{limit.reason && <span className="block text-zinc-400">{limit.reason}</span>}
				</p>
			</div>
			{editable && (
				<span className="flex shrink-0 gap-1">
					<button
						type="button"
						title={t("songRules.edit")}
						aria-label={t("songRules.editN", { name })}
						onClick={() => setEditing(true)}
						className="grid h-7 w-7 place-items-center rounded-md text-zinc-500 outline-none hover:bg-white/10 hover:text-zinc-200 focus-visible:ring-2 focus-visible:ring-violet-400"
					>
						<Pencil className="h-3.5 w-3.5" aria-hidden="true" />
					</button>
					<button
						type="button"
						title={t("common.remove")}
						aria-label={t("playLimits.removeN", { name })}
						onClick={onRemove}
						className="grid h-7 w-7 place-items-center rounded-md text-zinc-500 outline-none hover:bg-white/10 hover:text-red-300 focus-visible:ring-2 focus-visible:ring-violet-400"
					>
						<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
					</button>
				</span>
			)}
		</li>
	)
}

export function PlayLimitsSection({ id }: { id: string }) {
	const t = useT()
	const { data, error, isLoading, mutate } = useSWR(["/api/servers/limits", id], () => getPlayLimits(id), {
		shouldRetryOnError: false,
	})

	if (isLoading) return null
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <p className="text-sm text-red-400">{t("playLimits.loadFailed")}</p>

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
	const hasTopics = [...data.limits, ...data.global].some(limit => limit.kind === "topic")

	return (
		<section className={CARD}>
			<div className="mb-5">
				<h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
					<Timer className="h-4 w-4 text-sky-300" aria-hidden="true" />
					{t("playLimits.title")}
				</h3>
				<p className="mt-1 text-sm text-zinc-400">
					{scope === "global" ? t("playLimits.introAll") : t("playLimits.intro")}
				</p>
			</div>

			{hasTopics && !data.modelReady && (
				<p className="mb-4 rounded-lg border border-amber-400/20 bg-amber-500/5 p-3 text-sm text-amber-300/90">
					{t("playLimits.noModel")}
				</p>
			)}

			{data.canEdit && (
				<div className="mb-5">
					<LimitForm
						scope={scope}
						topicsAllowed={data.topicsAllowed}
						submitLabel={t("playLimits.add")}
						onSubmit={input => apply(savePlayLimit(id, null, input))}
					/>
				</div>
			)}

			{data.limits.length === 0 ? (
				<p className="text-sm text-zinc-500">{t("playLimits.none")}</p>
			) : (
				<ul className="space-y-2">
					{data.limits.map(limit => (
						<LimitRow
							key={limit.id}
							limit={limit}
							view={data}
							scope={scope}
							editable={data.canEdit}
							onSave={input => apply(savePlayLimit(id, limit.id, input))}
							onRemove={() => void apply(removePlayLimit(id, limit.id))}
						/>
					))}
				</ul>
			)}

			{data.global.length > 0 && (
				<div className="mt-5">
					<h4 className="mb-2 text-sm font-medium text-zinc-300">{t("playLimits.globalLimits")}</h4>
					<ul className="space-y-2 opacity-80">
						{data.global.map(limit => (
							<LimitRow
								key={limit.id}
								limit={limit}
								view={data}
								scope="global"
								editable={false}
								onSave={async () => false}
								onRemove={() => {}}
							/>
						))}
					</ul>
				</div>
			)}
		</section>
	)
}
