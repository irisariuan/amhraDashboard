"use client"

import { useState } from "react"
import useSWR from "swr"
import { Ban, Bot, CalendarClock, Pencil, Trash2 } from "lucide-react"
import { notify, undo } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/shared/toggle"
import { DateTimePicker } from "@/components/ui/date-time-picker"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import {
	addSongBan,
	editSongBan,
	FeatureUnsupported,
	Forbidden,
	getAiReview,
	getSongBans,
	removeAiOverride,
	removeSongBan,
	saveAiReview,
	setAiOverride,
	testAiReview,
	type AiReviewView,
	type AiVerdict,
	type SongBan,
	type SongBanInput,
	type SongBansView,
} from "@/lib/api/songRules"
import { useT } from "@/components/i18n/i18n-provider"
import { useAdded } from "@/hooks/use-added"
import { useDraft, useRowForms, type Draft } from "@/hooks/use-row-forms"
import { formatLogDate } from "@/lib/format"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { UNIT_MS } from "@/lib/time-span"
import { PeriodPicker } from "./period-picker"
import { SliderSetting } from "./setting-controls"
import { Notice } from "@/components/ui/notice"
import { Card } from "@/components/ui/card"
import { actionsColumn, DataTable, LongText, type DataColumn } from "@/components/ui/data-table"
import { AiReviewSkeleton, RulesSkeleton } from "./skeletons"
import { useAccount } from "@/hooks/use-account"
import { holdsAdminFlag } from "@/lib/api/types"
import { Segmented } from "@/components/ui/segmented"
import { Empty } from "@/components/ui/empty"
import { Pill } from "@/components/ui/pill"
import { cn } from "@/lib/utils"
import { AiOverrides } from "./ai-overrides"

/**
 * Two cards under a server's settings (or "All servers"):
 *
 * - Song bans: songs that will not play here, by YouTube link or by a name
 *   pattern (`*` for anything), for a while or for good. Added, edited and
 *   lifted here; every-server bans show read-only on a server's page.
 * - AI song review: a web admin with the AI review flag allows it, the
 *   server switches it on and writes its rules, and the bot's own model
 *   checks each song as it plays. A test box tries the rules on a title, and
 *   admins can decide on single songs over the AI (ai-overrides.tsx).
 */

export type Duration = "1h" | "1d" | "7d" | "30d" | "length" | "forever" | "date" | "keep"

/** The length "another length" starts with */
export const USUAL_LENGTH = 3 * UNIT_MS.day

const DURATIONS: Record<Exclude<Duration, "length" | "date" | "keep" | "forever">, number> = {
	"1h": UNIT_MS.hour,
	"1d": UNIT_MS.day,
	"7d": 7 * UNIT_MS.day,
	"30d": 30 * UNIT_MS.day,
}

const DURATION_LABELS: Record<Duration, MessageKey> = {
	"1h": "songRules.for1h",
	"1d": "songRules.for1d",
	"7d": "songRules.for7d",
	"30d": "songRules.for30d",
	length: "songRules.forLength",
	forever: "songRules.forever",
	date: "songRules.untilDate",
	keep: "songRules.keepEnd",
}

/** The `until` a duration choice means; undefined to leave it as it is, NaN for a bad date */
export function untilOf(duration: Duration, date: string, length: number): number | null | undefined {
	if (duration === "keep") return undefined
	if (duration === "forever") return null
	if (duration === "date") return date ? new Date(date).getTime() : Number.NaN
	return Date.now() + (duration === "length" ? length : DURATIONS[duration])
}

function endText(t: T, ban: SongBan) {
	if (ban.until === null) return t("songRules.permanent")
	return t("songRules.endsAt", { time: formatLogDate(ban.until, t.lang) })
}

/** Who set a ban or limit; every-server ones shown on a server's page don't say */
export function setByName(t: T, entry: { by?: string; editedBy?: string }) {
	return entry.editedBy ?? entry.by ?? t("songRules.botAdmin")
}

export function setByText(t: T, entry: { by?: string; editedBy?: string }) {
	return t("songRules.byName", { name: setByName(t, entry) })
}

/** The bot's error codes for these cards, as said in the dashboard's language */
const ERROR_KEYS: Record<string, MessageKey> = {
	"403": "songRules.errorForbidden",
	"404": "songRules.errorGone",
	"not-allowed": "songRules.errorForbidden",
	"needs-ai-review-flag": "songRules.errorNeedsFlag",
	"too-soon": "songRules.testTooSoon",
	"bad-video": "songRules.errorBadVideo",
}

/**
 * Toast a refused change: `fallback`, with a known code in words or the bot's
 * own text as the detail. `known` adds codes for one card.
 */
export function toastError(
	t: T,
	error: string,
	fallback: MessageKey = "songRules.saveFailed",
	known: Record<string, string> = {},
) {
	const why = known[error] ?? (error in ERROR_KEYS ? t(ERROR_KEYS[error]) : error)
	return notify.error(t(fallback), { description: why })
}

/** Toast and false when a chosen end time has already passed */
function endIsPast(t: T, until: number | null | undefined) {
	if (typeof until !== "number" || until > Date.now()) return false
	notify.warning(t("toast.check"), { description: t("songRules.dateInPast"), icon: <CalendarClock /> })
	return true
}

export function DurationPicker({
	value,
	date,
	length,
	onChange,
	onDate,
	onLength,
	withKeep = false,
}: {
	value: Duration
	date: string
	/** Of "another length", in ms */
	length: number
	onChange: (value: Duration) => void
	onDate: (date: string) => void
	onLength: (ms: number) => void
	withKeep?: boolean
}) {
	const t = useT()
	const options: Duration[] = [...(withKeep ? (["keep"] as const) : []), "1h", "1d", "7d", "30d", "length", "forever", "date"]
	return (
		<div className="flex flex-wrap gap-2">
			<div className="w-44">
				<Select value={value} onValueChange={v => onChange(v as Duration)}>
					<SelectTrigger aria-label={t("songRules.howLong")}>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{options.map(option => (
							<SelectItem key={option} value={option}>
								{t(DURATION_LABELS[option])}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			{value === "date" && (
				<DateTimePicker className="w-60" aria-label={t("songRules.untilDate")} value={date} onChange={onDate} />
			)}
			{value === "length" && (
				<div className="w-full">
					<PeriodPicker label={t("songRules.howLong")} value={length} onChange={onLength} />
				</div>
			)}
		</div>
	)
}

function BanEditor({
	ban,
	draft,
	onEdit,
	onClose,
}: {
	ban: SongBan
	draft: Draft
	onEdit: (change: SongBanInput) => Promise<boolean>
	onClose: () => void
}) {
	const t = useT()
	const [value, setValue] = useDraft(draft, "value", ban.value)
	const [reason, setReason] = useDraft(draft, "reason", ban.reason ?? "")
	const [duration, setDuration] = useDraft<Duration>(draft, "duration", "keep")
	const [date, setDate] = useDraft(draft, "date", "")
	const [length, setLength] = useDraft(draft, "length", USUAL_LENGTH)

	return (
		<div className="space-y-2">
			<Input
				aria-label={ban.kind === "video" ? t("songRules.videoLink") : t("songRules.pattern")}
				value={value}
				onChange={event => setValue(event.target.value)}
			/>
			<DurationPicker value={duration} date={date} onChange={setDuration} length={length} onLength={setLength} onDate={setDate} withKeep />
			<Input
				aria-label={t("songRules.reason")}
				placeholder={t("songRules.reasonPlaceholder")}
				value={reason}
				onChange={event => setReason(event.target.value)}
			/>
			<div className="flex gap-2">
				<Button
					size="sm"
					onClick={async () => {
						const until = untilOf(duration, date, length)
						if (Number.isNaN(until)) return notify.warning(t("toast.check"), { description: t("songRules.pickDate"), icon: <CalendarClock /> })
						if (endIsPast(t, until)) return
						const change: SongBanInput = { value, reason }
						if (until !== undefined) change.until = until
						if (await onEdit(change)) onClose()
					}}
				>
					{t("songRules.save")}
				</Button>
				<Button size="sm" variant="outline" onClick={() => onClose()}>
					{t("common.cancel")}
				</Button>
			</div>
		</div>
	)
}

function BanTable({
	bans,
	added,
	onEdit,
	onRemove,
}: {
	bans: SongBan[]
	/** The one to show, just added */
	added?: string
	/** Without these two they are only shown */
	onEdit?: (ban: SongBan, change: SongBanInput) => Promise<boolean>
	onRemove?: (ban: SongBan) => void
}) {
	const t = useT()
	const forms = useRowForms()
	const nameOf = (ban: SongBan) => (ban.kind === "video" ? (ban.title ?? ban.value) : ban.value)
	const kindOf = (ban: SongBan) => <Pill plain>{ban.kind === "video" ? t("songRules.kindVideo") : t("songRules.kindName")}</Pill>
	const song = (ban: SongBan) => (
		<p className="font-medium text-zinc-100 [overflow-wrap:anywhere]">
			{ban.kind === "video" ? (
				<a
					href={`https://www.youtube.com/watch?v=${ban.value}`}
					target="_blank"
					rel="noreferrer"
					className="hover:underline"
				>
					{nameOf(ban)}
				</a>
			) : (
				<code className="rounded bg-ink/5 px-1">{nameOf(ban)}</code>
			)}
		</p>
	)
	const buttons = (ban: SongBan) => (
		<EditButtons
			edit={t("songRules.editN", { name: nameOf(ban) })}
			remove={t("songRules.liftN", { name: nameOf(ban) })}
			removeTitle={t("songRules.lift")}
			onEdit={() => forms.edit(ban.id)}
			onRemove={() => onRemove?.(ban)}
		/>
	)
	const columns: DataColumn<SongBan>[] = [
		{ id: "song", header: t("table.colSong"), className: "w-2/5", cell: ban => <LongText className="min-w-40">{song(ban)}</LongText>, text: ban => `${ban.title ?? ""} ${ban.value}`, sort: nameOf },
		{ id: "type", header: t("table.colType"), cell: kindOf },
		{
			id: "ends",
			header: t("table.colEnds"),
			className: "whitespace-nowrap",
			cell: ban => (ban.until === null ? t("songRules.permanent") : formatLogDate(ban.until, t.lang)),
			// For good comes after any date
			sort: ban => ban.until ?? Infinity,
		},
		{ id: "by", header: t("table.colSetBy"), cell: ban => <LongText>{setByName(t, ban)}</LongText> },
		{ id: "reason", header: t("songRules.reason"), className: "w-1/4", cell: ban => <LongText className="min-w-28">{ban.reason ?? "—"}</LongText> },
		...(onEdit ? [actionsColumn(t, buttons)] : []),
	]
	return (
		<DataTable
			rows={bans}
			columns={columns}
			rowKey={ban => ban.id}
			reveal={added}
			instead={ban => {
				const draft = forms.draftOf(ban.id)
				return (
					onEdit &&
					draft && <BanEditor ban={ban} draft={draft} onEdit={change => onEdit(ban, change)} onClose={() => forms.close(ban.id)} />
				)
			}}
			item={ban => (
				<div className="flex items-start gap-3">
					<div className="min-w-0 flex-1 space-y-1">
						{song(ban)}
						{kindOf(ban)}
						<p className="text-xs text-zinc-500">
							{endText(t, ban)} · {setByText(t, ban)}
							{ban.reason && <span className="block text-zinc-400">{ban.reason}</span>}
						</p>
					</div>
					{onEdit && buttons(ban)}
				</div>
			)}
		/>
	)
}

/** Edit and remove, at the end of a ban's or limit's row */
export function EditButtons({
	edit,
	remove,
	removeTitle,
	onEdit,
	onRemove,
}: {
	/** For screen readers, with the row's name in it */
	edit: string
	remove: string
	removeTitle: string
	onEdit: () => void
	onRemove: () => void
}) {
	const t = useT()
	return (
		<span className="flex shrink-0 gap-1">
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				title={t("songRules.edit")}
				aria-label={edit}
				onClick={onEdit}
				className="shrink-0 text-zinc-400"
			>
				<Pencil aria-hidden="true" />
			</Button>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				title={removeTitle}
				aria-label={remove}
				onClick={onRemove}
				className="shrink-0 text-zinc-400 hover:text-red-300"
			>
				<Trash2 aria-hidden="true" />
			</Button>
		</span>
	)
}

export function SongBansSection({ id }: { id: string }) {
	const t = useT()
	const { data, error, isLoading, mutate } = useSWR(["/api/servers/bans", id], () => getSongBans(id), {
		shouldRetryOnError: false,
	})
	const [kind, setKind] = useState<"name" | "video">("name")
	const [value, setValue] = useState("")
	const [reason, setReason] = useState("")
	const [duration, setDuration] = useState<Duration>("forever")
	const [date, setDate] = useState("")
	const [length, setLength] = useState(USUAL_LENGTH)
	const { added, showAdded } = useAdded(data?.bans.map(ban => ban.id) ?? [])

	const frame = { icon: <Ban aria-hidden />, title: t("songRules.bansTitle"), hint: id === "global" ? t("songRules.bansIntroAll") : t("songRules.bansIntro") }
	if (isLoading) return <RulesSkeleton {...frame} columns={["table.colSong", "table.colType", "table.colEnds", "table.colSetBy", "songRules.reason"]} />
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <Notice tone="critical">{t("songRules.bansFailed")}</Notice>

	const apply = async (done: Promise<{ view: SongBansView } | { error: string }>) => {
		const result = await done
		if ("error" in result) {
			toastError(t, result.error, "songRules.saveFailed", { full: t("songRules.full", { max: data.max }) })
			void mutate()
			return false
		}
		await mutate(result.view, { revalidate: false })
		return true
	}

	const add = async () => {
		const until = untilOf(duration, date, length)
		if (Number.isNaN(until)) return notify.warning(t("toast.check"), { description: t("songRules.pickDate"), icon: <CalendarClock /> })
		if (endIsPast(t, until)) return
		if (!value.trim()) return
		if (await apply(addSongBan(id, { kind, value, until: until ?? null, reason: reason || null }))) {
			showAdded()
			setValue("")
			setReason("")
		}
	}

	const lift = async (ban: SongBan) => {
		if (!(await apply(removeSongBan(id, ban.id)))) return
		notify.success(t("songRules.lifted"), {
			description: ban.title ?? ban.value,
			icon: <Ban />,
			action: undo(t, () => void apply(addSongBan(id, { kind: ban.kind, value: ban.value, until: ban.until, reason: ban.reason ?? null }))),
		})
	}

	return (
		<Card {...frame}>
			{data.canEdit && (
				<form
					className="mb-5 space-y-2 rounded-lg border border-ink/10 p-3"
					onSubmit={event => {
						event.preventDefault()
						void add()
					}}
				>
					<div className="flex flex-wrap gap-2">
						<Segmented
							aria-label={t("songRules.banBy")}
							value={kind}
							onChange={setKind}
							options={[
								{ value: "name", label: t("songRules.kindName") },
								{ value: "video", label: t("songRules.kindVideo") },
							]}
						/>
						<Input
							className="min-w-48 flex-1"
							aria-label={kind === "video" ? t("songRules.videoLink") : t("songRules.pattern")}
							placeholder={kind === "video" ? t("songRules.videoPlaceholder") : t("songRules.patternPlaceholder")}
							value={value}
							onChange={event => setValue(event.target.value)}
						/>
					</div>
					{kind === "name" && <p className="text-xs text-zinc-500">{t("songRules.patternHelp")}</p>}
					<DurationPicker value={duration} date={date} onChange={setDuration} length={length} onLength={setLength} onDate={setDate} />
					<div className="flex flex-wrap gap-2">
						<Input
							className="min-w-48 flex-1"
							aria-label={t("songRules.reason")}
							placeholder={t("songRules.reasonPlaceholder")}
							value={reason}
							onChange={event => setReason(event.target.value)}
						/>
						<Button type="submit" disabled={!value.trim()}>
							{t("songRules.addBan")}
						</Button>
					</div>
				</form>
			)}

			{data.bans.length === 0 ? (
				<Empty small icon={<Ban />} title={t("songRules.noBans")} />
			) : (
				<BanTable
					bans={data.bans}
					added={added}
					onEdit={data.canEdit ? (ban, change) => apply(editSongBan(id, ban.id, change)) : undefined}
					onRemove={ban => void lift(ban)}
				/>
			)}

			{data.global.length > 0 && (
				<div className="mt-5">
					<h4 className="mb-2 text-sm font-medium text-zinc-300">{t("songRules.globalBans")}</h4>
					<BanTable bans={data.global} />
				</div>
			)}
		</Card>
	)
}

function VerdictText({ verdict, rules }: { verdict: AiVerdict; rules: string[] }) {
	const t = useT()
	if (verdict.allow) return <Notice live tone="good">{t("songRules.testAllowed")}</Notice>
	const rule = verdict.rule ? rules[verdict.rule - 1] : undefined
	return (
		<Notice live tone="critical" title={t("songRules.testRefused")}>
			{rule && <span className="block text-zinc-400">{t("songRules.testRule", { n: verdict.rule ?? 0, rule })}</span>}
			{verdict.reason && <span className="block text-zinc-400">{verdict.reason}</span>}
		</Notice>
	)
}

const AHEAD_CONTROL = {
	kind: "slider",
	step: 1,
	text: (t: T, value: number) => (value === 0 ? t("settings.off") : String(value)),
} as const

/** How often the AI review card asks again, also after a failed try */
const AI_REFRESH_MS = 30_000

/** An older bot, or no right to see it: asking again won't help */
const isFinal = (error: unknown) => error instanceof FeatureUnsupported || error instanceof Forbidden

export function AiReviewSection({ id }: { id: string }) {
	const t = useT()
	const { data, error, isLoading, mutate } = useSWR(["/api/servers/ai-review", id], () => getAiReview(id), {
		// What the AI decided lately goes on while the page is open
		refreshInterval: AI_REFRESH_MS,
		// SWR stops that after an error, such as while the bot restarts, so it goes on from here
		shouldRetryOnError: error => !isFinal(error),
		onErrorRetry: (_error, _key, _config, revalidate, { retryCount }) => {
			setTimeout(() => void revalidate({ retryCount }), AI_REFRESH_MS)
		},
	})
	const [draft, setDraft] = useState<string | null>(null)
	const [testTitle, setTestTitle] = useState("")
	const [testChannel, setTestChannel] = useState("")
	const [testing, setTesting] = useState(false)
	const [tested, setTested] = useState<{ verdict: AiVerdict; rules: string[] } | null>(null)

	const { account } = useAccount()
	const frame = { icon: <Bot aria-hidden />, title: t("songRules.aiTitle"), hint: id === "global" ? t("songRules.aiIntroAll") : t("songRules.aiIntro") }
	// Not again each time a failed one is retried
	if (isLoading && !error) {
		// For every server, only those with this flag may see it
		const may = id !== "global" || (!!account && holdsAdminFlag(account, "aiReview"))
		return may ? <AiReviewSkeleton {...frame} server={id !== "global"} /> : null
	}
	// Older bots, and people who may not see it (403), get no card
	// A failed refresh keeps showing what was there
	if (!data || isFinal(error)) return null

	const apply = async (done: Promise<{ view: AiReviewView } | { error: string }>) => {
		const result = await done
		if ("error" in result) {
			toastError(t, result.error, "songRules.saveFailed", {
				full: t("songRules.overridesFull", { max: data.maxOverrides ?? 0 }),
			})
			void mutate()
			return false
		}
		await mutate(result.view, { revalidate: false })
		return true
	}

	const save = (change: Parameters<typeof saveAiReview>[1]) => apply(saveAiReview(id, change))

	const isServer = data.scope === "server"
	const editable = data.canAllow || (data.canEdit && data.effectiveAllowed)
	const rulesText = draft ?? data.rules.join("\n")
	const changed = draft !== null && draft !== data.rules.join("\n")

	const runTest = async () => {
		if (!testTitle.trim()) return
		setTesting(true)
		const result = await testAiReview(id, { title: testTitle, channel: testChannel || undefined })
		setTesting(false)
		if ("error" in result) {
			return toastError(t, result.error, "songRules.testFailed", {
				"no-rules": t("songRules.testNoRules"),
				"no-model": t("songRules.noModel"),
				"no-answer": t("songRules.testNoAnswer"),
			})
		}
		setTested(result.view)
	}

	return (
		<Card {...frame}>

			{!data.modelReady && (
				<Notice tone="warning" className="mb-4">
					{t("songRules.noModel")}
				</Notice>
			)}

			<div className="space-y-3">
				{/* Step 1: a web admin allows it */}
				<div className="rounded-lg border border-ink/10 p-3">
					<p className="text-sm font-medium text-zinc-100">{t("songRules.step1")}</p>
					{data.canAllow ? (
						isServer ? (
							<Segmented
								wrap
								className="mt-2"
								aria-label={t("songRules.step1")}
								value={data.allowed}
								muted={data.allowed === null}
								onChange={allowed => void save({ allowed })}
								options={[
									{
										value: null,
										label: t("songRules.followAll", {
											value: data.allowedForAll ? t("songRules.allowed") : t("songRules.notAllowed"),
										}),
									},
									{ value: true, label: t("songRules.allowed") },
									{ value: false, label: t("songRules.notAllowed") },
								]}
							/>
						) : (
							<Toggle label={t("songRules.allowAll")} checked={data.allowedForAll} onChange={allowed => void save({ allowed })} />
						)
					) : (
						<p className="mt-1 text-sm text-zinc-400">
							{data.effectiveAllowed ? t("songRules.allowedByAdmin") : t("songRules.waitForAdmin")}
						</p>
					)}
				</div>

				{/* Step 2: the server switches it on */}
				{isServer && (
					<div className={cn("rounded-lg border border-ink/10 px-3", !data.effectiveAllowed && "opacity-50")}>
						<Toggle
							label={t("songRules.step2")}
							description={t("songRules.step2Hint")}
							disabled={!editable || !data.effectiveAllowed}
							checked={data.enabled === true}
							onChange={enabled => void save({ enabled })}
						/>
					</div>
				)}

				{/* Step 3: the rules */}
				<div className="rounded-lg border border-ink/10 p-3">
					<p className="text-sm font-medium text-zinc-100">
						{isServer ? t("songRules.step3") : t("songRules.rulesAll")}
					</p>
					<p className="mb-2 text-xs text-zinc-500">{t("songRules.rulesHint")}</p>
					{isServer && data.globalRules.length > 0 && (
						<div className="mb-2 rounded-md bg-ink/[0.04] p-2 text-xs text-zinc-400">
							<p className="mb-1 font-medium text-zinc-300">{t("songRules.globalRules")}</p>
							<ol className="list-decimal space-y-0.5 pl-5">
								{data.globalRules.map((rule, i) => (
									<li key={i}>{rule}</li>
								))}
							</ol>
						</div>
					)}
					<Textarea
						resizable
						rows={5}
						aria-label={t("songRules.step3")}
						placeholder={t("songRules.rulesPlaceholder")}
						disabled={!editable}
						value={rulesText}
						onChange={event => setDraft(event.target.value)}
					/>
					{editable && (
						<div className="mt-2 flex gap-2">
							<Button
								size="sm"
								disabled={!changed}
								onClick={async () => {
									if (await save({ rules: rulesText.split("\n") })) setDraft(null)
								}}
							>
								{t("songRules.saveRules")}
							</Button>
							{changed && (
								<Button size="sm" variant="outline" onClick={() => setDraft(null)}>
									{t("common.cancel")}
								</Button>
							)}
						</div>
					)}
				</div>

				{/* How far into the queue it looks; not on bots from before this */}
				{isServer && data.maxAhead !== undefined && (
					<div className={cn("rounded-lg border border-ink/10 p-3", !data.effectiveAllowed && "opacity-50")}>
						<p className="text-sm font-medium text-zinc-100">{t("songRules.ahead")}</p>
						<p className="mb-2 text-xs text-zinc-500">{t("songRules.aheadHint")}</p>
						<SliderSetting
							label={t("songRules.ahead")}
							value={data.ahead ?? data.defaultAhead ?? 1}
							min={0}
							max={data.maxAhead}
							control={AHEAD_CONTROL}
							unset={data.ahead == null}
							none=""
							disabled={!editable || !data.effectiveAllowed}
							onSave={ahead => save({ ahead })}
						/>
					</div>
				)}

				{/* Try the rules on a song */}
				{editable && (
					<form
						className="space-y-2 rounded-lg border border-ink/10 p-3"
						onSubmit={event => {
							event.preventDefault()
							void runTest()
						}}
					>
						<p className="text-sm font-medium text-zinc-100">{t("songRules.testTitle")}</p>
						<div className="flex flex-wrap gap-2">
							<Input
								className="min-w-48 flex-1"
								aria-label={t("songRules.testSong")}
								placeholder={t("songRules.testSong")}
								value={testTitle}
								onChange={event => setTestTitle(event.target.value)}
							/>
							<Input
								className="w-48"
								aria-label={t("songRules.testChannel")}
								placeholder={t("songRules.testChannel")}
								value={testChannel}
								onChange={event => setTestChannel(event.target.value)}
							/>
							<Button type="submit" variant="secondary" loading={testing} disabled={!testTitle.trim()}>
								{t("songRules.testRun")}
							</Button>
						</div>
						{tested && <VerdictText verdict={tested.verdict} rules={tested.rules} />}
					</form>
				)}

				<AiOverrides
					data={data}
					editable={editable}
					onChoose={(video, allow) => apply(setAiOverride(id, video, allow))}
					onRemove={videoId => apply(removeAiOverride(id, videoId))}
				/>
			</div>
		</Card>
	)
}
