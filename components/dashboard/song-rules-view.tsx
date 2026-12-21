"use client"

import { useState } from "react"
import useSWR from "swr"
import { Ban, Bot, Pencil, Trash2 } from "lucide-react"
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
	addSongBan,
	editSongBan,
	FeatureUnsupported,
	getAiReview,
	getSongBans,
	removeSongBan,
	saveAiReview,
	testAiReview,
	type AiVerdict,
	type SongBan,
	type SongBanInput,
	type SongBansView,
} from "@/lib/api/songRules"
import { useT } from "@/components/i18n/i18n-provider"
import { formatLogDate } from "@/lib/format"
import type { MessageKey, T } from "@/lib/i18n/translate"

/**
 * Two cards under a server's settings (or "All servers"):
 *
 * - Song bans: songs that will not play here, by YouTube link or by a name
 *   pattern (`*` for anything), for a while or for good. Added, edited and
 *   lifted here; every-server bans show read-only on a server's page.
 * - AI song review: a web admin with the AI review flag allows it, the
 *   server switches it on and writes its rules, and the bot's own model
 *   checks each song as it plays. A test box tries the rules on a title.
 */

const CARD = "rounded-xl border border-white/10 bg-white/[0.03] p-5"
const HOUR = 60 * 60 * 1000

export type Duration = "1h" | "1d" | "7d" | "30d" | "forever" | "date" | "keep"

const DURATIONS: Record<Exclude<Duration, "date" | "keep" | "forever">, number> = {
	"1h": HOUR,
	"1d": 24 * HOUR,
	"7d": 7 * 24 * HOUR,
	"30d": 30 * 24 * HOUR,
}

const DURATION_LABELS: Record<Duration, MessageKey> = {
	"1h": "songRules.for1h",
	"1d": "songRules.for1d",
	"7d": "songRules.for7d",
	"30d": "songRules.for30d",
	forever: "songRules.forever",
	date: "songRules.untilDate",
	keep: "songRules.keepEnd",
}

/** The `until` a duration choice means; undefined to leave it as it is, NaN for a bad date */
export function untilOf(duration: Duration, date: string): number | null | undefined {
	if (duration === "keep") return undefined
	if (duration === "forever") return null
	if (duration === "date") return date ? new Date(date).getTime() : Number.NaN
	return Date.now() + DURATIONS[duration]
}

function endText(t: T, ban: SongBan) {
	if (ban.until === null) return t("songRules.permanent")
	return t("songRules.endsAt", { time: formatLogDate(ban.until, t.lang) })
}

/** Who set a ban or limit; every-server ones shown on a server's page don't say */
export function setByText(t: T, entry: { by?: string; editedBy?: string }) {
	return t("songRules.byName", { name: entry.editedBy ?? entry.by ?? t("songRules.botAdmin") })
}

/** The bot's error codes for these cards, as said in the dashboard's language */
const ERROR_KEYS: Record<string, MessageKey> = {
	"403": "songRules.errorForbidden",
	"404": "songRules.errorGone",
	"not-allowed": "songRules.errorForbidden",
	"needs-ai-review-flag": "songRules.errorNeedsFlag",
	"too-soon": "songRules.testTooSoon",
}

/**
 * Toast a refused change: a known code in words, else `fallback` with the
 * bot's own text as the detail. `known` adds codes for one card.
 */
export function toastError(
	t: T,
	error: string,
	fallback: MessageKey = "songRules.saveFailed",
	known: Record<string, string> = {},
) {
	if (error in known) return toast(known[error])
	if (error in ERROR_KEYS) return toast(t(ERROR_KEYS[error]))
	return toast(t(fallback), { description: error })
}

/** Toast and false when a chosen end time has already passed */
function endIsPast(t: T, until: number | null | undefined) {
	if (typeof until !== "number" || until > Date.now()) return false
	toast(t("songRules.dateInPast"))
	return true
}

export function DurationPicker({
	value,
	date,
	onChange,
	onDate,
	withKeep = false,
}: {
	value: Duration
	date: string
	onChange: (value: Duration) => void
	onDate: (date: string) => void
	withKeep?: boolean
}) {
	const t = useT()
	const options: Duration[] = [...(withKeep ? (["keep"] as const) : []), "1h", "1d", "7d", "30d", "forever", "date"]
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
				<Input
					type="datetime-local"
					className="w-56"
					aria-label={t("songRules.untilDate")}
					value={date}
					onChange={event => onDate(event.target.value)}
				/>
			)}
		</div>
	)
}

function BanRow({
	ban,
	editable,
	onEdit,
	onRemove,
}: {
	ban: SongBan
	editable: boolean
	onEdit: (change: SongBanInput) => Promise<boolean>
	onRemove: () => void
}) {
	const t = useT()
	const [editing, setEditing] = useState(false)
	const [value, setValue] = useState(ban.value)
	const [reason, setReason] = useState(ban.reason ?? "")
	const [duration, setDuration] = useState<Duration>("keep")
	const [date, setDate] = useState("")
	const name = ban.kind === "video" ? (ban.title ?? ban.value) : ban.value

	if (editing) {
		return (
			<li className="space-y-2 rounded-lg border border-violet-400/30 p-3">
				<Input
					aria-label={ban.kind === "video" ? t("songRules.videoLink") : t("songRules.pattern")}
					value={value}
					onChange={event => setValue(event.target.value)}
				/>
				<DurationPicker value={duration} date={date} onChange={setDuration} onDate={setDate} withKeep />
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
							const until = untilOf(duration, date)
							if (Number.isNaN(until)) return toast(t("songRules.pickDate"))
							if (endIsPast(t, until)) return
							const change: SongBanInput = { value, reason }
							if (until !== undefined) change.until = until
							if (await onEdit(change)) setEditing(false)
						}}
					>
						{t("songRules.save")}
					</Button>
					<Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
						{t("common.cancel")}
					</Button>
				</div>
			</li>
		)
	}

	return (
		<li className="flex items-start gap-3 rounded-lg border border-white/10 p-3">
			<span className="mt-0.5 shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-xs text-zinc-400">
				{ban.kind === "video" ? t("songRules.kindVideo") : t("songRules.kindName")}
			</span>
			<div className="min-w-0 flex-1 space-y-0.5">
				<p className="break-words text-sm font-medium text-zinc-100">
					{ban.kind === "video" ? (
						<a
							href={`https://www.youtube.com/watch?v=${ban.value}`}
							target="_blank"
							rel="noreferrer"
							className="hover:underline"
						>
							{name}
						</a>
					) : (
						<code className="rounded bg-white/5 px-1">{name}</code>
					)}
				</p>
				<p className="text-xs text-zinc-500">
					{endText(t, ban)} · {setByText(t, ban)}
					{ban.reason && <span className="block text-zinc-400">{ban.reason}</span>}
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
						title={t("songRules.lift")}
						aria-label={t("songRules.liftN", { name })}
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
	const [filter, setFilter] = useState("")

	if (isLoading) return null
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <p className="text-sm text-red-400">{t("songRules.bansFailed")}</p>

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
		const until = untilOf(duration, date)
		if (Number.isNaN(until)) return toast(t("songRules.pickDate"))
		if (endIsPast(t, until)) return
		if (!value.trim()) return
		if (await apply(addSongBan(id, { kind, value, until: until ?? null, reason: reason || null }))) {
			setValue("")
			setReason("")
		}
	}

	const shown = (bans: SongBan[]) => {
		const words = filter.trim().toLowerCase()
		if (!words) return bans
		return bans.filter(ban =>
			[ban.value, ban.title, ban.reason].some(text => text?.toLowerCase().includes(words)),
		)
	}

	return (
		<section className={CARD}>
			<div className="mb-5">
				<h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
					<Ban className="h-4 w-4 text-red-300" aria-hidden="true" />
					{t("songRules.bansTitle")}
				</h3>
				<p className="mt-1 text-sm text-zinc-400">
					{id === "global" ? t("songRules.bansIntroAll") : t("songRules.bansIntro")}
				</p>
			</div>

			{data.canEdit && (
				<form
					className="mb-5 space-y-2 rounded-lg border border-white/10 p-3"
					onSubmit={event => {
						event.preventDefault()
						void add()
					}}
				>
					<div className="flex flex-wrap gap-2">
						<div className="w-40">
							<Select value={kind} onValueChange={v => setKind(v as "name" | "video")}>
								<SelectTrigger aria-label={t("songRules.banBy")}>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="name">{t("songRules.kindName")}</SelectItem>
									<SelectItem value="video">{t("songRules.kindVideo")}</SelectItem>
								</SelectContent>
							</Select>
						</div>
						<Input
							className="min-w-48 flex-1"
							aria-label={kind === "video" ? t("songRules.videoLink") : t("songRules.pattern")}
							placeholder={kind === "video" ? t("songRules.videoPlaceholder") : t("songRules.patternPlaceholder")}
							value={value}
							onChange={event => setValue(event.target.value)}
						/>
					</div>
					{kind === "name" && <p className="text-xs text-zinc-500">{t("songRules.patternHelp")}</p>}
					<DurationPicker value={duration} date={date} onChange={setDuration} onDate={setDate} />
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

			{data.bans.length + data.global.length > 5 && (
				<Input
					className="mb-3 max-w-xs"
					aria-label={t("songRules.search")}
					placeholder={t("songRules.search")}
					value={filter}
					onChange={event => setFilter(event.target.value)}
				/>
			)}

			{data.bans.length === 0 ? (
				<p className="text-sm text-zinc-500">{t("songRules.noBans")}</p>
			) : (
				<ul className="space-y-2">
					{shown(data.bans).map(ban => (
						<BanRow
							key={ban.id}
							ban={ban}
							editable={data.canEdit}
							onEdit={change => apply(editSongBan(id, ban.id, change))}
							onRemove={() => void apply(removeSongBan(id, ban.id))}
						/>
					))}
				</ul>
			)}

			{data.global.length > 0 && (
				<div className="mt-5">
					<h4 className="mb-2 text-sm font-medium text-zinc-300">{t("songRules.globalBans")}</h4>
					<ul className="space-y-2 opacity-80">
						{shown(data.global).map(ban => (
							<BanRow key={ban.id} ban={ban} editable={false} onEdit={async () => false} onRemove={() => {}} />
						))}
					</ul>
				</div>
			)}
		</section>
	)
}

function VerdictText({ verdict, rules }: { verdict: AiVerdict; rules: string[] }) {
	const t = useT()
	if (verdict.allow) return <p className="text-sm text-emerald-300">{t("songRules.testAllowed")}</p>
	const rule = verdict.rule ? rules[verdict.rule - 1] : undefined
	return (
		<p className="text-sm text-red-300">
			{t("songRules.testRefused")}
			{rule && <span className="block text-zinc-400">{t("songRules.testRule", { n: verdict.rule ?? 0, rule })}</span>}
			{verdict.reason && <span className="block text-zinc-400">{verdict.reason}</span>}
		</p>
	)
}

export function AiReviewSection({ id }: { id: string }) {
	const t = useT()
	const { data, error, isLoading, mutate } = useSWR(["/api/servers/ai-review", id], () => getAiReview(id), {
		shouldRetryOnError: false,
	})
	const [draft, setDraft] = useState<string | null>(null)
	const [testTitle, setTestTitle] = useState("")
	const [testChannel, setTestChannel] = useState("")
	const [testing, setTesting] = useState(false)
	const [tested, setTested] = useState<{ verdict: AiVerdict; rules: string[] } | null>(null)

	if (isLoading) return null
	// Older bots, and people who may not see it (403), get no card
	if (error || !data) return null

	const save = async (change: Parameters<typeof saveAiReview>[1]) => {
		const result = await saveAiReview(id, change)
		if ("error" in result) {
			toastError(t, result.error)
			void mutate()
			return false
		}
		await mutate(result.view, { revalidate: false })
		return true
	}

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
		<section className={CARD}>
			<div className="mb-5">
				<h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
					<Bot className="h-4 w-4 text-violet-300" aria-hidden="true" />
					{t("songRules.aiTitle")}
				</h3>
				<p className="mt-1 text-sm text-zinc-400">
					{isServer ? t("songRules.aiIntro") : t("songRules.aiIntroAll")}
				</p>
			</div>

			{!data.modelReady && (
				<p className="mb-4 rounded-lg border border-amber-400/20 bg-amber-500/5 p-3 text-sm text-amber-300/90">
					{t("songRules.noModel")}
				</p>
			)}

			<div className="space-y-3">
				{/* Step 1: a web admin allows it */}
				<div className="rounded-lg border border-white/10 p-3">
					<p className="text-sm font-medium text-zinc-100">{t("songRules.step1")}</p>
					{data.canAllow ? (
						isServer ? (
							<div className="mt-2 w-72">
								<Select
									value={data.allowed === null ? "follow" : data.allowed ? "yes" : "no"}
									onValueChange={v => void save({ allowed: v === "follow" ? null : v === "yes" })}
								>
									<SelectTrigger aria-label={t("songRules.step1")}>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="follow">
											{t("songRules.followAll", {
												value: data.allowedForAll ? t("songRules.allowed") : t("songRules.notAllowed"),
											})}
										</SelectItem>
										<SelectItem value="yes">{t("songRules.allowed")}</SelectItem>
										<SelectItem value="no">{t("songRules.notAllowed")}</SelectItem>
									</SelectContent>
								</Select>
							</div>
						) : (
							<label className="mt-2 flex items-center gap-2 text-sm text-zinc-300">
								<input
									type="checkbox"
									className="h-4 w-4 accent-violet-500"
									checked={data.allowedForAll}
									onChange={event => void save({ allowed: event.target.checked })}
								/>
								{t("songRules.allowAll")}
							</label>
						)
					) : (
						<p className="mt-1 text-sm text-zinc-400">
							{data.effectiveAllowed ? t("songRules.allowedByAdmin") : t("songRules.waitForAdmin")}
						</p>
					)}
				</div>

				{/* Step 2: the server switches it on */}
				{isServer && (
					<label
						className={
							"flex items-start gap-3 rounded-lg border border-white/10 p-3 " +
							(data.effectiveAllowed ? "" : "opacity-50")
						}
					>
						<input
							type="checkbox"
							className="mt-1 h-4 w-4 accent-violet-500 disabled:cursor-not-allowed"
							disabled={!editable || !data.effectiveAllowed}
							checked={data.enabled === true}
							onChange={event => void save({ enabled: event.target.checked })}
						/>
						<span>
							<span className="block text-sm font-medium text-zinc-100">{t("songRules.step2")}</span>
							<span className="block text-xs text-zinc-500">{t("songRules.step2Hint")}</span>
						</span>
					</label>
				)}

				{/* Step 3: the rules */}
				<div className="rounded-lg border border-white/10 p-3">
					<p className="text-sm font-medium text-zinc-100">
						{isServer ? t("songRules.step3") : t("songRules.rulesAll")}
					</p>
					<p className="mb-2 text-xs text-zinc-500">{t("songRules.rulesHint")}</p>
					{isServer && data.globalRules.length > 0 && (
						<div className="mb-2 rounded-md bg-white/[0.03] p-2 text-xs text-zinc-400">
							<p className="mb-1 font-medium text-zinc-300">{t("songRules.globalRules")}</p>
							<ol className="list-decimal space-y-0.5 pl-5">
								{data.globalRules.map((rule, i) => (
									<li key={i}>{rule}</li>
								))}
							</ol>
						</div>
					)}
					<textarea
						rows={5}
						aria-label={t("songRules.step3")}
						placeholder={t("songRules.rulesPlaceholder")}
						disabled={!editable}
						value={rulesText}
						onChange={event => setDraft(event.target.value)}
						className="w-full rounded-md border border-white/10 bg-black/20 p-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60"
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
								<Button size="sm" variant="secondary" onClick={() => setDraft(null)}>
									{t("common.cancel")}
								</Button>
							)}
						</div>
					)}
				</div>

				{/* Try the rules on a song */}
				{editable && (
					<form
						className="space-y-2 rounded-lg border border-white/10 p-3"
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
							<Button type="submit" variant="secondary" disabled={testing || !testTitle.trim()}>
								{testing ? t("common.loading") : t("songRules.testRun")}
							</Button>
						</div>
						{tested && <VerdictText verdict={tested.verdict} rules={tested.rules} />}
					</form>
				)}
			</div>
		</section>
	)
}
