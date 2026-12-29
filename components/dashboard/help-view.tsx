"use client"
import { useState } from "react"
import useSWR from "swr"
import { notify, undo } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { RadioGroup, RadioItem } from "@/components/ui/radio-group"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { TicketSkeleton, TicketsSkeleton } from "./skeletons"
import { useT } from "@/components/i18n/i18n-provider"
import { formatAgo, formatLogDate } from "@/lib/format"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { cn } from "@/lib/utils"
import {
	BODY_MAX,
	SUBJECT_MAX,
	TICKET_CATEGORIES,
	getAllTickets,
	getMyTickets,
	getTicket,
	openTicket,
	replyToTicket,
	setTicketStatus,
	type Ticket,
	type TicketCategory,
	type TicketRefusal,
	type TicketStatus,
	type TicketSummary,
} from "@/lib/api/tickets"
import { Empty } from "@/components/ui/empty"
import { Avatar } from "@/components/ui/avatar"
import { PageHeader } from "@/components/ui/card"
import { Notice } from "@/components/ui/notice"
import { Pill, type Tone } from "@/components/ui/pill"
import { DataTable, type DataColumn } from "@/components/ui/data-table"
import { Segmented } from "@/components/ui/segmented"
import { ArrowLeft, Inbox, LifeBuoy, Plus, Send } from "lucide-react"
import { Label } from "@/components/ui/label"

type Screen = { kind: "list" } | { kind: "new" } | { kind: "ticket"; id: string }
type Scope = "mine" | "all"
type Filter = TicketStatus | "any"

const STATUS_TONE: Record<TicketStatus, Tone> = { open: "warning", answered: "good", closed: "neutral" }

function refusalText(t: T, refusal: TicketRefusal) {
	return t(`help.refused.${refusal}` as MessageKey)
}

// The same state reads differently from each side
const statusText = (t: T, status: TicketStatus, staff: boolean) =>
	t((status === "open" ? (staff ? "help.status.waitingTeam" : "help.status.open") : `help.status.${status}`) as MessageKey)
const categoryText = (t: T, category: TicketCategory) => t(`help.category.${category}` as MessageKey)

function StatusBadge({ status, staff }: { status: TicketStatus; staff: boolean }) {
	const t = useT()
	return (
		<Pill plain tone={STATUS_TONE[status]}>
			{statusText(t, status, staff)}
		</Pill>
	)
}

function CategoryBadge({ category }: { category: TicketCategory }) {
	const t = useT()
	return (
		<Pill plain>{categoryText(t, category)}</Pill>
	)
}

/**
 * Help tickets: questions, bug reports and privacy or data requests, answered
 * by the team here. Web admins with the Tickets flag also see everyone's.
 */
export function HelpView({ accountId, onTeam }: { accountId: string; /** Holds the Tickets flag, for before the bot has said so itself */ onTeam: boolean }) {
	const t = useT()
	const [screen, setScreen] = useState<Screen>({ kind: "list" })
	const [scope, setScope] = useState<Scope>("mine")
	const [filter, setFilter] = useState<Filter>("open")
	const mine = useSWR("/api/tickets", getMyTickets, { refreshInterval: 30_000 })
	const staff = mine.data ? !!mine.data.staff : onTeam && mine.isLoading && !mine.error
	const all = useSWR(staff && scope === "all" ? ["/api/admin/tickets", filter] : null, () =>
		getAllTickets(filter === "any" ? null : filter),
		{ refreshInterval: 30_000 },
	)

	const refresh = () => {
		mine.mutate()
		if (staff) all.mutate()
	}

	const waiting = all.data?.waiting ?? mine.data?.waiting ?? 0
	const list = scope === "all" ? all.data?.tickets : mine.data?.tickets
	const loading = scope === "all" ? all.isLoading : mine.isLoading
	const failed = scope === "all" ? all.data === null || !!all.error : mine.data === null || !!mine.error
	const open = (ticket: TicketSummary) => setScreen({ kind: "ticket", id: ticket.id })

	return (
		<>
			{screen.kind === "new" && (
				<NewTicket
					onBack={() => setScreen({ kind: "list" })}
					onOpened={(ticket) => {
						refresh()
						setScreen({ kind: "ticket", id: ticket.id })
					}}
				/>
			)}
			{screen.kind === "ticket" && (
				<TicketThread id={screen.id} accountId={accountId} onBack={() => setScreen({ kind: "list" })} onChange={refresh} />
			)}
			{/* Kept while a ticket is open, to come back to the same page of it */}
			<div hidden={screen.kind !== "list"} className="mx-auto max-w-4xl">
				<PageHeader
					title={t("nav.help")}
					action={
						<Button onClick={() => setScreen({ kind: "new" })}>
							<Plus aria-hidden className="h-4 w-4" />
							{t("help.new")}
						</Button>
					}
				>
					{t("help.intro")}
				</PageHeader>

				{staff && (
					<div className="mb-4 flex flex-wrap items-center gap-2">
						<Segmented
							aria-label={t("nav.help")}
							value={scope}
							onChange={setScope}
							options={[
								{ value: "mine", label: t("help.scope.mine") },
								{
									value: "all",
									label: (
										<>
											{t("help.scope.all")}
											{waiting > 0 && (
												<Pill plain tone="warning" className="px-1.5 py-0 tabular-nums">{waiting}</Pill>
											)}
										</>
									),
								},
							]}
						/>
						{scope === "all" && (
							<Segmented
								small
								wrap
								aria-label={t("help.filterLabel")}
								value={filter}
								onChange={setFilter}
								options={(["open", "answered", "closed", "any"] as const).map((f) => ({
									value: f,
									label: t(`help.filter.${f}` as MessageKey),
								}))}
							/>
						)}
					</div>
				)}

				{loading ? (
					<TicketsSkeleton />
				) : failed ? (
					<Notice tone="critical">{t("help.loadFailed")}</Notice>
				) : !list?.length ? (
					<Empty icon={<Inbox />} title={scope === "all" ? t("help.emptyAll") : t("help.empty")} />
				) : (
					<DataTable
						// Another list starts at its first page
						key={`${scope}-${filter}`}
						rows={list}
						columns={ticketColumns(t, scope === "all", open)}
						item={(ticket) => <TicketItem ticket={ticket} staff={scope === "all"} onOpen={open} />}
						rowKey={(ticket) => ticket.id}
						onOpen={open}
					/>
				)}
			</div>
		</>
	)
}

/** What a ticket is about, and the last thing written in it */
function TicketSubject({ ticket, staff, onOpen }: { ticket: TicketSummary; staff: boolean; onOpen: (ticket: TicketSummary) => void }) {
	const t = useT()
	// A new answer they have not acted on yet
	const fresh = !staff && ticket.status === "answered"
	return (
		<div className="min-w-0 space-y-1">
			<div className="flex min-w-0 items-center gap-2">
				{fresh && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" aria-hidden />}
				<button
					type="button"
					onClick={() => onOpen(ticket)}
					className="line-clamp-2 rounded-sm text-left font-medium text-zinc-100 [overflow-wrap:anywhere] hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"
				>
					{ticket.subject}
				</button>
			</div>
			<p className="line-clamp-2 text-sm text-zinc-500 [overflow-wrap:anywhere]">
				{ticket.lastFrom === "staff" ? `${t("help.team")}: ` : ""}
				{ticket.preview}
			</p>
		</div>
	)
}

function ticketFrom(t: T, ticket: TicketSummary) {
	return ticket.discordName ?? ticket.displayName ?? t("help.someone")
}

function ticketColumns(t: T, staff: boolean, onOpen: (ticket: TicketSummary) => void): DataColumn<TicketSummary>[] {
	return [
		{
			id: "ticket",
			header: t("table.colTicket"),
			className: "w-full",
			cell: (ticket) => <TicketSubject ticket={ticket} staff={staff} onOpen={onOpen} />,
			text: (ticket) => `${ticket.subject} ${ticket.preview}`,
			sort: (ticket) => ticket.subject,
		},
		...(staff
			? [
					{
						id: "from",
						header: t("table.colFrom"),
						cell: (ticket: TicketSummary) => <span className="block max-w-32 truncate text-zinc-300">{ticketFrom(t, ticket)}</span>,
					},
				]
			: []),
		{ id: "type", header: t("table.colType"), cell: (ticket) => <CategoryBadge category={ticket.category} />, text: (ticket) => categoryText(t, ticket.category) },
		{
			id: "state",
			header: t("overview.colState"),
			cell: (ticket) => <StatusBadge status={ticket.status} staff={staff} />,
			text: (ticket) => statusText(t, ticket.status, staff),
		},
		{
			id: "updated",
			header: t("table.colUpdated"),
			cell: (ticket) => <span className="whitespace-nowrap text-xs text-zinc-500">{formatAgo(ticket.updatedAt, t)}</span>,
			sort: (ticket) => ticket.updatedAt,
		},
	]
}

function TicketItem({ ticket, staff, onOpen }: { ticket: TicketSummary; staff: boolean; onOpen: (ticket: TicketSummary) => void }) {
	const t = useT()
	return (
		<div className="space-y-1.5">
			<TicketSubject ticket={ticket} staff={staff} onOpen={onOpen} />
			<div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
				<StatusBadge status={ticket.status} staff={staff} />
				<CategoryBadge category={ticket.category} />
				{staff && <span>{ticketFrom(t, ticket)}</span>}
				<span>{formatAgo(ticket.updatedAt, t)}</span>
			</div>
		</div>
	)
}

function NewTicket({ onBack, onOpened }: { onBack: () => void; onOpened: (ticket: Ticket) => void }) {
	const t = useT()
	const [category, setCategory] = useState<TicketCategory>("help")
	const [subject, setSubject] = useState("")
	const [body, setBody] = useState("")
	const [busy, setBusy] = useState(false)
	const ready = subject.trim().length > 0 && body.trim().length > 0

	async function send() {
		setBusy(true)
		const made = await openTicket({ category, subject, body }).catch(() => "failed" as const)
		setBusy(false)
		if (typeof made === "string") return notify.error(t("help.sendFailed"), { description: refusalText(t, made) })
		notify.success(t("help.sent"), { description: t("help.sentHint"), icon: <Send /> })
		onOpened(made)
	}

	return (
		<div className="mx-auto max-w-2xl">
			<BackButton onBack={onBack} />
			<h2 className="mb-4 text-2xl font-bold">{t("help.new")}</h2>
			<form
				className="flex flex-col gap-5"
				onSubmit={(e) => {
					e.preventDefault()
					if (ready && !busy) send()
				}}
			>
				<fieldset>
					<legend className="mb-2 text-sm font-medium">{t("help.kindLabel")}</legend>
					<RadioGroup
						value={category}
						onValueChange={(c) => setCategory(c as TicketCategory)}
						className="sm:grid-cols-2"
					>
						{TICKET_CATEGORIES.map((c) => (
							<RadioItem key={c} value={c} description={t(`help.categoryDesc.${c}` as MessageKey)}>
								{t(`help.category.${c}` as MessageKey)}
							</RadioItem>
						))}
					</RadioGroup>
					{category === "privacy" && (
						<Notice live className="mt-3">
							{t("help.privacyHint")}
						</Notice>
					)}
				</fieldset>

				<div className="flex flex-col gap-2">
					<Label htmlFor="ticket-subject">{t("help.subject")}</Label>
					<Input
						id="ticket-subject"
						value={subject}
						maxLength={SUBJECT_MAX}
						onChange={(e) => setSubject(e.target.value)}
						placeholder={t(`help.subjectPlaceholder.${category}` as MessageKey)}
					/>
				</div>

				<div className="flex flex-col gap-2">
					<Label htmlFor="ticket-body">{t("help.message")}</Label>
					<Textarea
						resizable
						id="ticket-body"
						value={body}
						maxLength={BODY_MAX}
						rows={8}
						onChange={(e) => setBody(e.target.value)}
						placeholder={t(`help.messagePlaceholder.${category}` as MessageKey)}
					/>
					<span className="self-end text-xs text-zinc-500">
						{body.length} / {BODY_MAX}
					</span>
				</div>

				<p className="text-xs text-zinc-500">{t("help.keepNote")}</p>
				<Button type="submit" disabled={!ready} loading={busy} className="h-11">
					{busy ? t("help.sending") : t("help.send")}
				</Button>
			</form>
		</div>
	)
}

function BackButton({ onBack }: { onBack: () => void }) {
	const t = useT()
	return (
		<Button type="button" variant="ghost" size="sm" onClick={onBack} className="-ml-3 mb-3">
			<ArrowLeft aria-hidden className="h-4 w-4" />
			{t("help.back")}
		</Button>
	)
}

function TicketThread({
	id,
	accountId,
	onBack,
	onChange,
}: {
	id: string
	accountId: string
	onBack: () => void
	onChange: () => void
}) {
	const t = useT()
	const { data, isLoading, mutate } = useSWR(["/api/tickets", id], () => getTicket(id), { refreshInterval: 30_000 })
	const [reply, setReply] = useState("")
	const [busy, setBusy] = useState(false)

	if (isLoading) {
		return (
			<div className="mx-auto max-w-2xl">
				<BackButton onBack={onBack} />
				<TicketSkeleton />
			</div>
		)
	}
	if (!data) {
		return (
			<div className="mx-auto max-w-2xl">
				<BackButton onBack={onBack} />
				<Notice tone="critical">{t("help.ticketMissing")}</Notice>
			</div>
		)
	}
	const ticket = data
	const asStaff = ticket.view === "staff"
	// Their own ticket: staff opening one are its owner there, not the team
	const mine = ticket.accountId === accountId

	const nameOf = (m: Ticket["messages"][number]) => {
		if (m.from === "staff") return asStaff && m.authorName ? `${m.authorName} (${t("help.team")})` : t("help.team")
		if (mine) return t("help.you")
		return ticket.displayName ?? t("help.someone")
	}

	async function send() {
		setBusy(true)
		const after = await replyToTicket(id, reply).catch(() => "failed" as const)
		setBusy(false)
		if (typeof after === "string") {
			// In an existing ticket, "too many open" means writing would open this closed one again
			return notify.error(t("help.sendFailed"), {
				description: after === "too-many-open" ? t("help.refused.reopen") : refusalText(t, after),
			})
		}
		setReply("")
		mutate(after, { revalidate: false })
		onChange()
	}

	async function changeStatus(status: "open" | "closed") {
		setBusy(true)
		const after = await setTicketStatus(id, status).catch(() => "failed" as const)
		setBusy(false)
		if (typeof after === "string") {
			return notify.error(t("common.saveFailed"), {
				description: after === "too-many-open" ? t("help.refused.reopen") : t("toast.refused"),
			})
		}
		mutate(after, { revalidate: false })
		notify.success(t(status === "closed" ? "help.closedToast" : "help.reopenedToast"), {
			description: after.subject,
			icon: <LifeBuoy />,
			action: undo(t, () => void changeStatus(status === "closed" ? "open" : "closed")),
		})
		onChange()
	}

	return (
		<div className="mx-auto max-w-2xl">
			<BackButton onBack={onBack} />
			<div className="mb-1 flex flex-wrap items-start gap-2">
				<h2 className="min-w-0 flex-1 break-words text-2xl font-bold">{ticket.subject}</h2>
				<StatusBadge status={ticket.status} staff={!mine} />
			</div>
			<div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
				<CategoryBadge category={ticket.category} />
				<span>{t("help.openedAt", { date: formatLogDate(ticket.createdAt, t.lang) })}</span>
			</div>

			{asStaff && (
				<dl className="mb-5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-xl border border-ink/10 p-3 text-sm">
					<dt className="text-zinc-500">{t("help.from")}</dt>
					<dd className="min-w-0 break-words">{ticket.displayName ?? t("help.someone")}</dd>
					<dt className="text-zinc-500">{t("help.discord")}</dt>
					<dd className="min-w-0 break-words">
						{ticket.discordId ? (
							<>
								{ticket.discordName ?? ""} <code className="text-xs text-zinc-400">{ticket.discordId}</code>
							</>
						) : (
							<span className="text-zinc-500">{t("help.discordNone")}</span>
						)}
					</dd>
					<dt className="text-zinc-500">{t("help.account")}</dt>
					<dd className="min-w-0 break-all">
						<code className="text-xs text-zinc-400">{ticket.accountId}</code>
					</dd>
				</dl>
			)}

			<ol className="flex flex-col gap-3">
				{ticket.messages.map((m) => {
					const team = m.from === "staff"
					return (
						<li
							key={m.id}
							className={cn(
								"rounded-xl border p-3",
								team ? "border-sky-400/25 bg-sky-400/10" : "border-ink/10 bg-panel",
							)}
						>
							<div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
								<Avatar name={nameOf(m)} size="xs" />
								<span className={cn("font-semibold", team ? "text-sky-200" : "text-zinc-300")}>{nameOf(m)}</span>
								<span className="text-zinc-500">{formatLogDate(m.at, t.lang)}</span>
							</div>
							<p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
						</li>
					)
				})}
			</ol>

			<form
				className="mt-5 flex flex-col gap-2"
				onSubmit={(e) => {
					e.preventDefault()
					if (reply.trim() && !busy) send()
				}}
			>
				<Label htmlFor="ticket-reply">{!mine ? t("help.answer") : t("help.addMessage")}</Label>
				<Textarea
					resizable
					id="ticket-reply"
					value={reply}
					maxLength={BODY_MAX}
					rows={4}
					onChange={(e) => setReply(e.target.value)}
				/>
				{ticket.status === "closed" && <p className="text-xs text-zinc-500">{t("help.closedNote")}</p>}
				<div className="flex flex-wrap gap-2">
					<Button type="submit" disabled={!reply.trim()} loading={busy}>
						{busy ? t("help.sending") : t("help.send")}
					</Button>
					{ticket.status === "closed" ? (
						<Button type="button" variant="outline" disabled={busy} onClick={() => changeStatus("open")}>
							{t("help.reopen")}
						</Button>
					) : (
						<Button type="button" variant="outline" disabled={busy} onClick={() => changeStatus("closed")}>
							{t("help.close")}
						</Button>
					)}
				</div>
			</form>
		</div>
	)
}
