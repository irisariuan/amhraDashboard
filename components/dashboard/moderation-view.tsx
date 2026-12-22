"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { CalendarClock, ScrollText, ShieldAlert, Trash2 } from "lucide-react"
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
import { Avatar } from "@/components/ui/avatar"
import { Combobox } from "@/components/ui/combobox"
import { Notice } from "@/components/ui/notice"
import { Card } from "@/components/ui/card"
import { RulesSkeleton } from "./skeletons"
import { Empty } from "@/components/ui/empty"
import { Pill, type Tone } from "@/components/ui/pill"

/**
 * Two cards under a server's settings:
 *
 * - Blocked members: people kept from using the bot here (or, on "All
 *   servers", anywhere), for a while or for good. Found by name or pasted ID.
 * - Moderation log: what was banned, blocked, refused, skipped or capped
 *   here in the last 30 days, newest first, with a filter by kind.
 */

const SNOWFLAKE = /^\d{5,25}$/

const KIND_LABELS: Record<LogKind, MessageKey> = {
	ban_added: "moderation.kind.ban_added",
	ban_changed: "moderation.kind.ban_changed",
	ban_lifted: "moderation.kind.ban_lifted",
	song_banned: "moderation.kind.song_banned",
	ai_refused: "moderation.kind.ai_refused",
	review_allowed: "moderation.kind.review_allowed",
	review_blocked: "moderation.kind.review_blocked",
	review_cleared: "moderation.kind.review_cleared",
	review_stopped: "moderation.kind.review_stopped",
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
const KIND_TONE: Partial<Record<LogKind, Tone>> = {
	blocked: "critical",
	block_refused: "critical",
	song_banned: "warning",
	ai_refused: "warning",
	review_stopped: "warning",
	play_limited: "warning",
	too_long: "warning",
	age_restricted: "warning",
	queue_limited: "warning",
	volume_capped: "warning",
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
		<li className="flex items-start gap-3 rounded-lg border border-ink/10 p-3">
			<Avatar name={name} size="sm" className="mt-0.5" />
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
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					title={t("moderation.unblock")}
					aria-label={t("moderation.unblockN", { name })}
					onClick={onRemove}
					className="shrink-0 text-zinc-400 hover:text-red-300"
				>
					<Trash2 aria-hidden="true" />
				</Button>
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
	const isId = SNOWFLAKE.test(query)
	const searchable = !!query && !isId && id !== "global"
	// Only the answer for what is typed now is shown
	const answered = searchable && found.query === query
	useEffect(() => {
		if (!searchable) return
		let live = true
		const timer = setTimeout(() => {
			void searchMembers(id, query).then(members => live && setFound({ query, hits: members }))
		}, 250)
		return () => {
			live = false
			clearTimeout(timer)
		}
	}, [id, query, searchable])

	const hits: MemberHit[] = isId ? [{ id: query, name: query, username: "", avatar: "" }] : answered ? found.hits : []
	const options = (hits.length || query || !picked ? hits : [picked]).map(hit => ({
		value: hit.id,
		label: hit.name,
		hint: hit.username,
		icon: <Avatar src={hit.avatar} name={hit.name} size="sm" />,
	}))
	return (
		// Erased by hand, nobody is picked. onSearch cannot tell, as it also gets "" when the list closes
		<div
			onChange={event => {
				if (!(event.target as HTMLInputElement).value.trim()) onPick(null)
			}}
		>
			<Combobox
				clearable
				aria-label={t("moderation.member")}
				placeholder={id === "global" ? t("moderation.userIdPlaceholder") : t("moderation.memberPlaceholder")}
				options={options}
				value={picked?.id ?? ""}
				onSearch={text => {
					setQuery(text)
					// Someone else is being looked for; a whole ID needs no picking
					if (text) onPick(SNOWFLAKE.test(text) ? { id: text, name: text, username: "", avatar: "" } : null)
				}}
				loading={searchable && !answered}
				onValueChange={value => onPick(hits.find(hit => hit.id === value) ?? null)}
			/>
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

	const frame = { icon: <ShieldAlert aria-hidden />, title: t("moderation.blocksTitle"), hint: id === "global" ? t("moderation.blocksIntroAll") : t("moderation.blocksIntro") }
	if (isLoading) return <RulesSkeleton quiet {...frame} />
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <Notice tone="critical">{t("moderation.blocksFailed")}</Notice>

	const apply = async (done: Promise<{ view: BlocksView } | { error: string }>) => {
		const result = await done
		if ("error" in result) {
			const known = BLOCK_ERRORS[result.error]
			notify.error(t("common.saveFailed"), {
				description: result.error === "full" ? t("moderation.full", { max: data.max }) : known ? t(known) : result.error,
			})
			void mutate()
			return false
		}
		await mutate(result.view, { revalidate: false })
		return true
	}

	const unblock = async (entry: MemberBlock) => {
		if (!(await apply(removeBlock(id, entry.id)))) return
		notify.success(t("moderation.unblocked"), {
			description: entry.name ?? entry.userId,
			icon: <ShieldAlert />,
			action: undo(t, () => void apply(addBlock(id, { userId: entry.userId, until: entry.until, reason: entry.reason ?? null }))),
		})
	}

	const block = async () => {
		if (!picked) return notify.warning(t("toast.check"), { description: t("moderation.pickMember") })
		const until = untilOf(duration, date)
		if (Number.isNaN(until)) return notify.warning(t("toast.check"), { description: t("songRules.pickDate"), icon: <CalendarClock /> })
		if (await apply(addBlock(id, { userId: picked.id, until: until ?? null, reason: reason || null }))) {
			setPicked(null)
			setReason("")
		}
	}

	return (
		<Card {...frame}>

			{data.canEdit && (
				<div className="mb-4 space-y-2 rounded-lg border border-ink/10 p-3">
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
				<Empty small icon={<ShieldAlert />} title={t("moderation.noBlocks")} />
			) : (
				<ul className="space-y-2">
					{data.blocks.map(entry => (
						<BlockRow
							key={entry.id}
							block={entry}
							onRemove={data.canEdit ? () => void unblock(entry) : undefined}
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
		</Card>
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

	const frame = { icon: <ScrollText aria-hidden />, title: t("moderation.logTitle"), hint: t("moderation.logIntro") }
	if (isLoading) return <RulesSkeleton quiet {...frame} form={false} />
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <Notice tone="critical">{t("moderation.logFailed")}</Notice>

	const entries = kind === "all" ? data.entries : data.entries.filter(entry => entry.kind === kind)
	const present = data.kinds.filter(k => data.entries.some(entry => entry.kind === k))

	return (
		<Card
			{...frame}
			action={
				<div className="w-full sm:w-56">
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
			}
		>

			{entries.length === 0 ? (
				<Empty small icon={<ScrollText />} title={t("moderation.noLog")} />
			) : (
				<ol className="divide-y divide-ink/5">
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
										<Pill plain tone={KIND_TONE[entry.kind]}>
											{kindLabel(t, entry.kind)}
										</Pill>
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
				<Button variant="outline" size="sm" className="mt-3" onClick={() => setShown(n => n + PAGE)}>
					{t("moderation.showMore")}
				</Button>
			)}
		</Card>
	)
}
