"use client"

import { useEffect, useMemo, useState } from "react"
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
import { useAdded } from "@/hooks/use-added"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { DurationPicker, untilOf, USUAL_LENGTH, type Duration } from "./song-rules-view"
import { Avatar } from "@/components/ui/avatar"
import { Combobox } from "@/components/ui/combobox"
import { Notice } from "@/components/ui/notice"
import { Card } from "@/components/ui/card"
import { useConfirm } from "@/components/ui/confirm"
import { Segmented } from "@/components/ui/segmented"
import { CommandPicker, offText } from "./commands-view"
import type { CommandGroup } from "@/lib/api/commands"
import { actionsColumn, DataTable, LongText, type DataColumn } from "@/components/ui/data-table"
import { RulesSkeleton } from "./skeletons"
import { Empty } from "@/components/ui/empty"
import { Pill, type Tone } from "@/components/ui/pill"

/**
 * Two cards under a server's settings:
 *
 * - Blocked members: people kept from using the bot here (or, on "All
 *   servers", anywhere), all of it or some commands, for a while or for good.
 *   Found by name or pasted ID.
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
	commands_off: "moderation.kind.commands_off",
	commands_on: "moderation.kind.commands_on",
	skipped: "moderation.kind.skipped",
	vote_skipped: "moderation.kind.vote_skipped",
	stopped: "moderation.kind.stopped",
	volume_capped: "moderation.kind.volume_capped",
}

/** Kinds shown in one color, so a glance tells refusals from people's actions */
const KIND_TONE: Partial<Record<LogKind, Tone>> = {
	blocked: "critical",
	block_refused: "critical",
	commands_off: "warning",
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
	exempt: "commands.errExempt",
	"whole-bot": "moderation.errWholeBot",
	"bad-commands": "moderation.pickCommand",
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

/** What a block keeps someone from */
const fromText = (t: T, block: MemberBlock, groups: CommandGroup[] = []) =>
	block.commands ? offText(t, groups, block.commands) : t("moderation.wholeBot")

function BlockTable({
	blocks,
	groups,
	added,
	onRemove,
	mayRemove = () => true,
}: {
	blocks: MemberBlock[]
	/** The commands there are; none from a bot that only blocks from all of it */
	groups?: CommandGroup[]
	/** The one to show, just added */
	added?: string
	onRemove?: (block: MemberBlock) => void
	mayRemove?: (block: MemberBlock) => boolean
}) {
	const t = useT()
	const from = (block: MemberBlock) => fromText(t, block, groups)
	const who = (block: MemberBlock) => (
		<div className="flex items-center gap-3">
			<Avatar name={block.name ?? block.userId} size="sm" />
			<p className="min-w-0 font-medium text-zinc-100 [overflow-wrap:anywhere]">
				{block.name ?? block.userId} <span className="text-xs font-normal text-zinc-500">{block.userId}</span>
			</p>
		</div>
	)
	const button = (block: MemberBlock) => mayRemove(block) && (
		<Button
			type="button"
			variant="ghost"
			size="icon-sm"
			title={t("moderation.unblock")}
			aria-label={t("moderation.unblockN", { name: block.name ?? block.userId })}
			onClick={() => onRemove?.(block)}
			className="shrink-0 text-zinc-400 hover:text-red-300"
		>
			<Trash2 aria-hidden="true" />
		</Button>
	)
	const columns: DataColumn<MemberBlock>[] = [
		{ id: "member", header: t("moderation.member"), className: "w-1/2", cell: block => <div className="min-w-48">{who(block)}</div> },
		...(groups ? [{ id: "from", header: t("moderation.colFrom"), cell: (block: MemberBlock) => <LongText className="min-w-28">{from(block)}</LongText> }] : []),
		{
			id: "ends",
			header: t("table.colEnds"),
			className: "whitespace-nowrap",
			cell: block => (block.until === null ? t("songRules.permanent") : new Date(block.until).toLocaleString()),
			// For good comes after any date
			sort: block => block.until ?? Infinity,
		},
		{ id: "by", header: t("table.colSetBy"), cell: block => <LongText>{block.by}</LongText> },
		{ id: "reason", header: t("songRules.reason"), cell: block => <LongText className="min-w-28">{block.reason ?? "—"}</LongText> },
		...(onRemove ? [actionsColumn(t, button)] : []),
	]
	return (
		<DataTable
			rows={blocks}
			columns={columns}
			rowKey={block => block.id}
			reveal={added}
			item={block => (
				<div className="flex items-start gap-3">
					<div className="min-w-0 flex-1 space-y-1">
						{who(block)}
						{groups && <p className="text-xs text-zinc-300">{t("moderation.blockedFrom", { what: from(block) })}</p>}
						<p className="text-xs text-zinc-500">
							{endText(t, block)} · {t("songRules.byName", { name: block.by })}
							{block.reason && <span className="block text-zinc-400">{block.reason}</span>}
						</p>
					</div>
					{onRemove && button(block)}
				</div>
			)}
		/>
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
	const [length, setLength] = useState(USUAL_LENGTH)
	const [some, setSome] = useState(false)
	const [commands, setCommands] = useState<string[]>([])
	const { ask, box } = useConfirm()
	const { added, showAdded } = useAdded(data?.blocks.map(entry => entry.id) ?? [])

	const frame = { icon: <ShieldAlert aria-hidden />, title: t("moderation.blocksTitle"), hint: id === "global" ? t("moderation.blocksIntroAll") : t("moderation.blocksIntro") }
	if (isLoading) return <RulesSkeleton quiet {...frame} columns={["moderation.member", "table.colEnds", "table.colSetBy", "songRules.reason"]} />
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
			action: undo(t, () => void apply(addBlock(id, { userId: entry.userId, until: entry.until, reason: entry.reason ?? null, commands: entry.commands }))),
		})
	}

	// Blocking from the whole bot takes more than blocking from some commands
	const mayAll = data.canBlockAll !== false
	const onlySome = !!data.groups && (some || !mayAll)

	// One block each: a new one takes its place
	const old = data.blocks.find(entry => entry.userId === picked?.id)

	const block = async () => {
		if (!picked) return notify.warning(t("toast.check"), { description: t("moderation.pickMember") })
		if (onlySome && !commands.length) return notify.warning(t("toast.check"), { description: t("moderation.pickCommand") })
		const until = untilOf(duration, date, length)
		if (Number.isNaN(until)) return notify.warning(t("toast.check"), { description: t("songRules.pickDate"), icon: <CalendarClock /> })
		const go = () => void place(picked, until)
		if (!old || old.commands || !onlySome || !mayAll) return go()
		ask({
			title: t("moderation.loosenTitle"),
			body: t("moderation.loosenAsk", { name: picked.name, what: offText(t, data.groups ?? [], commands) }),
			label: t("moderation.loosen"),
			yes: go,
		})
	}

	const place = async (picked: MemberHit, until: number | null | undefined) => {
		if (await apply(addBlock(id, { userId: picked.id, until: until ?? null, reason: reason || null, commands: onlySome ? commands : undefined }))) {
			showAdded()
			setPicked(null)
			setReason("")
			setCommands([])
		}
	}

	return (
		<Card {...frame}>
			{box}
			{data.canEdit && (
				<div className="mb-4 space-y-2 rounded-lg border border-ink/10 p-3">
					<MemberPicker id={id} picked={picked} onPick={setPicked} />
					{old && data.groups && (
						<Notice>{t("moderation.replaces", { what: fromText(t, old, data.groups) })}</Notice>
					)}
					{data.groups && mayAll && (
						<Segmented
							aria-label={t("moderation.colFrom")}
							value={onlySome}
							onChange={setSome}
							options={[
								{ value: false, label: t("moderation.wholeBot") },
								{ value: true, label: t("moderation.someCommands") },
							]}
						/>
					)}
					{onlySome && data.groups && (
						<div className="space-y-3 py-2">
							<p className="text-xs text-zinc-400">{t("moderation.someHint")}</p>
							<CommandPicker groups={data.groups} off={commands} lit="off" onChange={setCommands} />
						</div>
					)}
					<DurationPicker value={duration} date={date} onChange={setDuration} length={length} onLength={setLength} onDate={setDate} />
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
				<BlockTable
					blocks={data.blocks}
					groups={data.groups}
					added={added}
					onRemove={data.canEdit ? block => void unblock(block) : undefined}
					mayRemove={block => mayAll || !!block.commands}
				/>
			)}

			{data.global.length > 0 && (
				<div className="mt-5">
					<h4 className="mb-2 text-sm font-medium text-zinc-300">{t("moderation.globalBlocks")}</h4>
					<BlockTable blocks={data.global} groups={data.groups} />
				</div>
			)}
		</Card>
	)
}

/** A log entry, with what its cells show worked out */
interface LogRow {
	entry: LogEntry
	kind: string
	who: string | null
	details: string
}

function LogSong({ entry }: { entry: LogEntry }) {
	if (!entry.title) return null
	return entry.url ? (
		<a href={entry.url} target="_blank" rel="noreferrer" className="text-zinc-100 [overflow-wrap:anywhere] hover:underline">
			{entry.title}
		</a>
	) : (
		<span className="text-zinc-100 [overflow-wrap:anywhere]">{entry.title}</span>
	)
}

function LogTime({ at }: { at: number }) {
	return (
		<time className="whitespace-nowrap text-xs tabular-nums text-zinc-500" dateTime={new Date(at).toISOString()}>
			{new Date(at).toLocaleString()}
		</time>
	)
}

function logColumns(t: T, present: LogKind[]): DataColumn<LogRow>[] {
	return [
		{ id: "time", header: t("logs.colTime"), cell: row => <LogTime at={row.entry.at} />, sort: row => row.entry.at },
		{
			id: "event",
			header: t("table.colEvent"),
			choices: {
				label: t("table.colEvent"),
				value: row => row.entry.kind,
				options: present.map(kind => ({ value: kind, label: kindLabel(t, kind) })),
			},
			cell: row => (
				<Pill plain tone={KIND_TONE[row.entry.kind]}>
					{row.kind}
				</Pill>
			),
		},
		{
			id: "song",
			header: t("table.colSong"),
			className: "w-1/2",
			cell: row => <LongText className="min-w-36">{row.entry.title ? <LogSong entry={row.entry} /> : "—"}</LongText>,
			text: row => row.entry.title ?? "",
		},
		{ id: "member", header: t("moderation.member"), cell: row => <LongText className="text-zinc-300">{row.who ?? "—"}</LongText> },
		{
			id: "details",
			header: t("table.colDetails"),
			className: "w-1/2",
			cell: row => <LongText className="min-w-28 text-xs text-zinc-500">{row.details || "—"}</LongText>,
		},
	]
}

function LogItem({ row }: { row: LogRow }) {
	return (
		<div className="space-y-1">
			<LogTime at={row.entry.at} />
			<p className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<Pill plain tone={KIND_TONE[row.entry.kind]}>
					{row.kind}
				</Pill>
				<LogSong entry={row.entry} />
				{row.who && <span className="min-w-0 text-zinc-300 [overflow-wrap:anywhere]">{row.who}</span>}
			</p>
			{row.details && <p className="text-xs text-zinc-500 [overflow-wrap:anywhere]">{row.details}</p>}
		</div>
	)
}

export function ModLogSection({ id }: { id: string }) {
	const t = useT()
	const { data, error, isLoading } = useSWR(["/api/servers/modlog", id], () => getModLog(id), {
		shouldRetryOnError: false,
		refreshInterval: 30_000,
	})
	const rows = useMemo(
		() =>
			(data?.entries ?? []).map((entry): LogRow => ({
				entry,
				kind: kindLabel(t, entry.kind),
				who: entry.userId ? (data?.names[entry.userId] ?? entry.userId) : null,
				details: entryDetails(t, entry).join(" · "),
			})),
		[data, t],
	)
	const columns = useMemo(
		() => logColumns(t, (data?.kinds ?? []).filter(kind => data?.entries.some(entry => entry.kind === kind))),
		[data, t],
	)

	const frame = { icon: <ScrollText aria-hidden />, title: t("moderation.logTitle"), hint: t("moderation.logIntro") }
	if (isLoading) return <RulesSkeleton quiet {...frame} log columns={["logs.colTime", "table.colEvent", "table.colSong", "moderation.member", "table.colDetails"]} />
	if (error instanceof FeatureUnsupported) return null
	if (error || !data) return <Notice tone="critical">{t("moderation.logFailed")}</Notice>

	return (
		<Card {...frame}>
			{rows.length === 0 ? (
				<Empty small icon={<ScrollText />} title={t("moderation.noLog")} />
			) : (
				<DataTable rows={rows} columns={columns} item={row => <LogItem row={row} />} rowKey={row => row.entry.id} />
			)}
		</Card>
	)
}
