"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { ShieldAlert, ScrollText, Trash2, UserX } from "lucide-react"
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
	addBlock,
	getBlocks,
	getModLog,
	removeBlock,
	searchMembers,
	type BlocksView,
	type LogEntry,
	type LogKind,
	type MemberBlock,
	type MemberHit,
} from "@/lib/api/moderation"
import { FeatureUnsupported } from "@/lib/api/songRules"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { DurationPicker, untilOf, type Duration } from "./song-rules-view"

/**
 * Two cards under a server's settings:
 *
 * - Blocked members: people kept from using the bot here (or, on "All
 *   servers", anywhere), for a while or for good. Found by name or pasted ID.
 * - Moderation log: what was banned, blocked, refused, skipped or capped
 *   here in the last 30 days, newest first, with a filter by kind.
 */

const CARD = "rounded-xl border border-white/10 bg-white/[0.03] p-5"
const SNOWFLAKE = /^\d{5,25}$/

const KIND_LABELS: Record<LogKind, MessageKey> = {
	ban_added: "moderation.kind.ban_added",
	ban_changed: "moderation.kind.ban_changed",
	ban_lifted: "moderation.kind.ban_lifted",
	song_banned: "moderation.kind.song_banned",
	ai_refused: "moderation.kind.ai_refused",
	play_limited: "moderation.kind.play_limited",
	too_long: "moderation.kind.too_long",
	age_restricted: "moderation.kind.age_restricted",
	queue_limited: "moderation.kind.queue_limited",
	blocked: "moderation.kind.blocked",
	unblocked: "moderation.kind.unblocked",
	block_refused: "moderation.kind.block_refused",
	skipped: "moderation.kind.skipped",
	vote_skipped: "moderation.kind.vote_skipped",
	stopped: "moderation.kind.stopped",
	volume_capped: "moderation.kind.volume_capped",
}

/** Kinds shown in one color, so a glance tells refusals from people's actions */
const KIND_TONE: Partial<Record<LogKind, string>> = {
	blocked: "bg-red-500/15 text-red-300",
	block_refused: "bg-red-500/15 text-red-300",
	song_banned: "bg-amber-500/15 text-amber-300",
	ai_refused: "bg-amber-500/15 text-amber-300",
	play_limited: "bg-amber-500/15 text-amber-300",
	too_long: "bg-amber-500/15 text-amber-300",
	age_restricted: "bg-amber-500/15 text-amber-300",
	queue_limited: "bg-amber-500/15 text-amber-300",
	volume_capped: "bg-amber-500/15 text-amber-300",
}

/** Discord's <t:seconds:style> time marks, as a local date and time */
const readableDetail = (detail: string) =>
	detail.replace(/<t:(\d+)(?::\w)?>/g, (_, seconds: string) => new Date(Number(seconds) * 1000).toLocaleString())

const kindLabel = (t: T, kind: string) => (kind in KIND_LABELS ? t(KIND_LABELS[kind as LogKind]) : kind)

const BLOCK_ERRORS: Record<string, MessageKey> = {
	"bad-user": "moderation.errBadUser",
	past: "moderation.errPast",
	"too-long": "moderation.errTooLong",
	admin: "moderation.errAdmin",
	"bad-until": "moderation.errBadUntil",
	"bad-reason": "moderation.errBadReason",
}

/** What an entry says besides its kind, song and member, in the reader's language */
function entryDetails(t: T, entry: LogEntry): string[] {
	return [
		entry.by ? t("songRules.byName", { name: entry.by }) : entry.account ? t("moderation.byAccount", { id: entry.account }) : "",
		entry.scope ? t(entry.scope === "global" ? "moderation.scope.global" : "moderation.scope.server") : "",
		entry.until === undefined
			? ""
			: entry.until === null
				? t("songRules.permanent")
				: t("songRules.endsAt", { time: new Date(entry.until).toLocaleString() }),
		entry.detail ? readableDetail(entry.detail) : "",
	].filter(Boolean)
}

function endText(t: T, block: MemberBlock) {
	if (block.until === null) return t("songRules.permanent")
	return t("songRules.endsAt", { time: new Date(block.until).toLocaleString() })
}

function BlockRow({ block, onRemove }: { block: MemberBlock; onRemove?: () => void }) {
	const t = useT()
	const name = block.name ?? block.userId
	return (
		<li className="flex items-start gap-3 rounded-lg border border-white/10 p-3">
			<UserX className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
			<div className="min-w-0 flex-1 space-y-0.5">
				<p className="break-words text-sm font-medium text-zinc-100">
					{name} <span className="text-xs font-normal text-zinc-500">{block.userId}</span>
				</p>
				<p className="text-xs text-zinc-500">
					{endText(t, block)} · {t("songRules.byName", { name: block.by })}
					{block.reason && <span className="block text-zinc-400">{block.reason}</span>}
				</p>
			</div>
			{onRemove && (
				<button
					type="button"
					title={t("moderation.unblock")}
					aria-label={t("moderation.unblockN", { name })}
					onClick={onRemove}
					className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-zinc-500 outline-none hover:bg-white/10 hover:text-red-300 focus-visible:ring-2 focus-visible:ring-violet-400"
				>
					<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
				</button>
			)}
		</li>
	)
}

/** A name typed in, matched against the server's members; a pasted ID is taken as it is */
function MemberPicker({
	id,
	picked,
	onPick,
}: {
	id: string
	picked: MemberHit | null
	onPick: (member: MemberHit | null) => void
}) {
	const t = useT()
	const [query, setQuery] = useState("")
	const [found, setFound] = useState<{ query: string; hits: MemberHit[] }>({ query: "", hits: [] })
	const typed = query.trim()
	const searchable = !!typed && !SNOWFLAKE.test(typed) && id !== "global"
	// Only the answer for what is typed now is shown
	const hits = searchable && found.query === typed ? found.hits : []
	useEffect(() => {
		if (!searchable) return
		let live = true
		const timer = setTimeout(() => {
			void searchMembers(id, typed).then(members => live && setFound({ query: typed, hits: members }))
		}, 250)
		return () => {
			live = false
			clearTimeout(timer)
		}
	}, [id, typed, searchable])

	if (picked) {
		return (
			<div className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm">
				{/* eslint-disable-next-line @next/next/no-img-element */}
				{picked.avatar && <img src={picked.avatar} alt="" className="h-6 w-6 rounded-full" />}
				<span className="min-w-0 flex-1 truncate text-zinc-100">
					{picked.name} <span className="text-xs text-zinc-500">{picked.username || picked.id}</span>
				</span>
				<button
					type="button"
					onClick={() => onPick(null)}
					className="text-xs text-zinc-400 underline-offset-2 hover:text-zinc-200 hover:underline"
				>
					{t("moderation.change")}
				</button>
			</div>
		)
	}
	return (
		<div className="relative">
			<Input
				aria-label={t("moderation.member")}
				placeholder={id === "global" ? t("moderation.userIdPlaceholder") : t("moderation.memberPlaceholder")}
				value={query}
				onChange={event => setQuery(event.target.value)}
				onKeyDown={event => {
					if (event.key === "Enter" && SNOWFLAKE.test(typed)) {
						event.preventDefault()
						onPick({ id: typed, name: typed, username: "", avatar: "" })
					}
				}}
				onBlur={() => {
					if (SNOWFLAKE.test(typed)) onPick({ id: typed, name: typed, username: "", avatar: "" })
				}}
			/>
			{hits.length > 0 && (
				<ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-white/10 bg-zinc-900 shadow-lg">
					{hits.map(hit => (
						<li key={hit.id}>
							<button
								type="button"
								onMouseDown={event => event.preventDefault()}
								onClick={() => {
									onPick(hit)
									setQuery("")
								}}
								className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none"
							>
								{/* eslint-disable-next-line @next/next/no-img-element */}
								<img src={hit.avatar} alt="" className="h-6 w-6 rounded-full" />
								<span className="truncate text-zinc-100">{hit.name}</span>
								<span className="truncate text-xs text-zinc-500">{hit.username}</span>
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	)
}

export function BlocksSection({ id }: { id: string }) {
	const t = useT()
	const { data, error, isLoading, mutate } = useSWR(["/api/servers/blocks", id], () => getBlocks(id), {
		shouldRetryOnError: false,
	})
	const [picked, setPicked] = useState<MemberHit | null>(null)
	const [reason, setReason] = useState("")
	const [duration, setDuration] = useState<Duration>("1d")
	const [date, setDate] = useState("")

	if (isLoading) return null
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <p className="text-sm text-red-400">{t("moderation.blocksFailed")}</p>

	const apply = async (done: Promise<{ view: BlocksView } | { error: string }>) => {
		const result = await done
		if ("error" in result) {
			const known = BLOCK_ERRORS[result.error]
			toast(result.error === "full" ? t("moderation.full", { max: data.max }) : known ? t(known) : result.error)
			void mutate()
			return false
		}
		await mutate(result.view, { revalidate: false })
		return true
	}

	const block = async () => {
		if (!picked) return toast(t("moderation.pickMember"))
		const until = untilOf(duration, date)
		if (Number.isNaN(until)) return toast(t("songRules.pickDate"))
		if (await apply(addBlock(id, { userId: picked.id, until: until ?? null, reason: reason || null }))) {
			setPicked(null)
			setReason("")
		}
	}

	return (
		<section className={CARD}>
			<div className="mb-4 flex items-start gap-3">
				<ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-300" aria-hidden="true" />
				<div>
					<h3 className="text-base font-semibold text-zinc-100">{t("moderation.blocksTitle")}</h3>
					<p className="mt-1 text-sm text-zinc-400">
						{id === "global" ? t("moderation.blocksIntroAll") : t("moderation.blocksIntro")}
					</p>
				</div>
			</div>

			{data.canEdit && (
				<div className="mb-4 space-y-2 rounded-lg border border-white/10 p-3">
					<MemberPicker id={id} picked={picked} onPick={setPicked} />
					<DurationPicker value={duration} date={date} onChange={setDuration} onDate={setDate} />
					<div className="flex flex-wrap gap-2">
						<Input
							className="min-w-0 flex-1"
							aria-label={t("songRules.reason")}
							placeholder={t("songRules.reasonPlaceholder")}
							value={reason}
							maxLength={200}
							onChange={event => setReason(event.target.value)}
						/>
						<Button onClick={() => void block()} disabled={!picked}>
							{t("moderation.block")}
						</Button>
					</div>
				</div>
			)}

			{data.blocks.length === 0 ? (
				<p className="text-sm text-zinc-500">{t("moderation.noBlocks")}</p>
			) : (
				<ul className="space-y-2">
					{data.blocks.map(entry => (
						<BlockRow
							key={entry.id}
							block={entry}
							onRemove={data.canEdit ? () => void apply(removeBlock(id, entry.id)) : undefined}
						/>
					))}
				</ul>
			)}

			{data.global.length > 0 && (
				<div className="mt-5">
					<h4 className="mb-2 text-sm font-medium text-zinc-300">{t("moderation.globalBlocks")}</h4>
					<ul className="space-y-2">
						{data.global.map(entry => (
							<BlockRow key={entry.id} block={entry} />
						))}
					</ul>
				</div>
			)}
		</section>
	)
}

const PAGE = 50

export function ModLogSection({ id }: { id: string }) {
	const t = useT()
	const { data, error, isLoading } = useSWR(["/api/servers/modlog", id], () => getModLog(id), {
		shouldRetryOnError: false,
		refreshInterval: 30_000,
	})
	const [kind, setKind] = useState<string>("all")
	const [shown, setShown] = useState(PAGE)

	if (isLoading) return null
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <p className="text-sm text-red-400">{t("moderation.logFailed")}</p>

	const entries = kind === "all" ? data.entries : data.entries.filter(entry => entry.kind === kind)
	const present = data.kinds.filter(k => data.entries.some(entry => entry.kind === k))

	return (
		<section className={CARD}>
			<div className="mb-4 flex flex-wrap items-start justify-between gap-3">
				<div className="flex items-start gap-3">
					<ScrollText className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" aria-hidden="true" />
					<div>
						<h3 className="text-base font-semibold text-zinc-100">{t("moderation.logTitle")}</h3>
						<p className="mt-1 text-sm text-zinc-400">{t("moderation.logIntro")}</p>
					</div>
				</div>
				<div className="w-full max-w-[14rem]">
					<Select
						value={kind}
						onValueChange={value => {
							setKind(value)
							setShown(PAGE)
						}}
					>
						<SelectTrigger aria-label={t("moderation.filter")}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">{t("moderation.allKinds")}</SelectItem>
							{present.map(k => (
								<SelectItem key={k} value={k}>
									{kindLabel(t, k)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>

			{entries.length === 0 ? (
				<p className="text-sm text-zinc-500">{t("moderation.noLog")}</p>
			) : (
				<ol className="divide-y divide-white/5">
					{entries.slice(0, shown).map(entry => {
						const who = entry.userId ? (data.names[entry.userId] ?? entry.userId) : null
						const details = entryDetails(t, entry)
						return (
							<li key={entry.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-start sm:gap-3">
								<time
									className="shrink-0 text-xs tabular-nums text-zinc-500 sm:w-44 sm:pt-0.5"
									dateTime={new Date(entry.at).toISOString()}
								>
									{new Date(entry.at).toLocaleString()}
								</time>
								<div className="min-w-0 flex-1 space-y-0.5">
									<p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
										<span
											className={`rounded-full px-2 py-0.5 text-xs ${KIND_TONE[entry.kind] ?? "bg-white/5 text-zinc-300"}`}
										>
											{kindLabel(t, entry.kind)}
										</span>
										{entry.title &&
											(entry.url ? (
												<a
													href={entry.url}
													target="_blank"
													rel="noreferrer"
													className="break-words text-zinc-100 hover:underline"
												>
													{entry.title}
												</a>
											) : (
												<span className="break-words text-zinc-100">{entry.title}</span>
											))}
										{who && <span className="text-zinc-300">{who}</span>}
									</p>
									{details.length > 0 && (
										<p className="break-words text-xs text-zinc-500">{details.join(" · ")}</p>
									)}
								</div>
							</li>
						)
					})}
				</ol>
			)}
			{entries.length > shown && (
				<Button variant="secondary" size="sm" className="mt-3" onClick={() => setShown(n => n + PAGE)}>
					{t("moderation.showMore")}
				</Button>
			)}
		</section>
	)
}
