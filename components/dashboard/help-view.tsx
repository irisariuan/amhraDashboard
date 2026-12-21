"use client"
import { ArrowLeftIcon, PlusIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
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

type Screen = { kind: "list" } | { kind: "new" } | { kind: "ticket"; id: string }
type Scope = "mine" | "all"
type Filter = TicketStatus | "any"

const STATUS_STYLE: Record<TicketStatus, string> = {
	open: "bg-amber-500/15 text-amber-300",
	answered: "bg-emerald-500/15 text-emerald-300",
	closed: "bg-zinc-500/15 text-zinc-400",
}

const textareaClass =
	"w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"

function refusalText(t: T, refusal: TicketRefusal) {
	return t(`help.refused.${refusal}` as MessageKey)
}

function StatusBadge({ status, staff }: { status: TicketStatus; staff: boolean }) {
	const t = useT()
	// The same state reads differently from each side
	const key = status === "open" ? (staff ? "help.status.waitingTeam" : "help.status.open") : `help.status.${status}`
	return (
		<span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", STATUS_STYLE[status])}>
			{t(key as MessageKey)}
		</span>
	)
}

function CategoryBadge({ category }: { category: TicketCategory }) {
	const t = useT()
	return (
		<span className="shrink-0 rounded-full border border-white/10 px-2 py-0.5 text-xs text-zinc-400">
			{t(`help.category.${category}` as MessageKey)}
		</span>
	)
}

/**
 * Help tickets: questions, bug reports and privacy or data requests, answered
 * by the team here. Web admins with the Tickets flag also see everyone's.
 */
export function HelpView({ accountId }: { accountId: string }) {
	const t = useT()
	const [screen, setScreen] = useState<Screen>({ kind: "list" })
	const [scope, setScope] = useState<Scope>("mine")
	const [filter, setFilter] = useState<Filter>("open")
	const mine = useSWR("/api/tickets", getMyTickets, { refreshInterval: 30_000 })
	const staff = !!mine.data?.staff
	const all = useSWR(staff && scope === "all" ? ["/api/admin/tickets", filter] : null, () =>
		getAllTickets(filter === "any" ? null : filter),
		{ refreshInterval: 30_000 },
	)

	const refresh = () => {
		mine.mutate()
		if (staff) all.mutate()
	}

	if (screen.kind === "new") {
		return (
			<NewTicket
				onBack={() => setScreen({ kind: "list" })}
				onOpened={(ticket) => {
					refresh()
					setScreen({ kind: "ticket", id: ticket.id })
				}}
			/>
		)
	}
	if (screen.kind === "ticket") {
		return <TicketThread id={screen.id} accountId={accountId} onBack={() => setScreen({ kind: "list" })} onChange={refresh} />
	}

	const waiting = all.data?.waiting ?? mine.data?.waiting ?? 0
	const list = scope === "all" ? all.data?.tickets : mine.data?.tickets
	const loading = scope === "all" ? all.isLoading : mine.isLoading
	const failed = scope === "all" ? all.data === null || !!all.error : mine.data === null || !!mine.error

	return (
		<div className="max-w-2xl">
			<div className="mb-2 flex flex-wrap items-center gap-3">
				<h2 className="text-2xl font-bold">{t("nav.help")}</h2>
				<Button className="ml-auto" onClick={() => setScreen({ kind: "new" })}>
					<PlusIcon className="mr-1" />
					{t("help.new")}
				</Button>
			</div>
			<p className="mb-5 text-sm text-zinc-500">{t("help.intro")}</p>

			{staff && (
				<div role="tablist" className="mb-4 inline-flex rounded-lg bg-white/5 p-1 text-sm">
					{(["mine", "all"] as const).map((s) => (
						<button
							key={s}
							type="button"
							role="tab"
							aria-selected={scope === s}
							onClick={() => setScope(s)}
							className={cn(
								"rounded-md px-3 py-1.5 text-zinc-400 transition-colors hover:text-white",
								scope === s && "bg-white/10 text-white",
							)}
						>
							{s === "mine" ? t("help.scope.mine") : t("help.scope.all")}
							{s === "all" && waiting > 0 && (
								<span className="ml-2 rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-black">{waiting}</span>
							)}
						</button>
					))}
				</div>
			)}

			{staff && scope === "all" && (
				<div className="mb-4 flex flex-wrap gap-2" aria-label={t("help.filterLabel")}>
					{(["open", "answered", "closed", "any"] as const).map((f) => (
						<button
							key={f}
							type="button"
							aria-pressed={filter === f}
							onClick={() => setFilter(f)}
							className={cn(
								"rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-400 hover:text-white",
								filter === f && "border-white/30 bg-white/10 text-white",
							)}
						>
							{t(`help.filter.${f}` as MessageKey)}
						</button>
					))}
				</div>
			)}

			{loading ? (
				<Skeleton className="h-40 w-full" />
			) : failed ? (
				<p className="text-zinc-400">{t("help.loadFailed")}</p>
			) : !list?.length ? (
				<div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-zinc-500">
					{scope === "all" ? t("help.emptyAll") : t("help.empty")}
				</div>
			) : (
				<ul className="flex flex-col gap-2">
					{list.map((ticket) => (
						<TicketRow
							key={ticket.id}
							ticket={ticket}
							staff={scope === "all"}
							onOpen={() => setScreen({ kind: "ticket", id: ticket.id })}
						/>
					))}
				</ul>
			)}
		</div>
	)
}

function TicketRow({ ticket, staff, onOpen }: { ticket: TicketSummary; staff: boolean; onOpen: () => void }) {
	const t = useT()
	const who = staff ? (ticket.discordName ?? ticket.displayName ?? t("help.someone")) : null
	// A new answer they have not acted on yet
	const fresh = !staff && ticket.status === "answered"
	return (
		<li>
			<button
				type="button"
				onClick={onOpen}
				className="flex w-full flex-col gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-left transition-colors hover:bg-white/5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white/40"
			>
				<div className="flex min-w-0 items-center gap-2">
					{fresh && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" aria-hidden />}
					<span className="min-w-0 flex-1 truncate font-medium">{ticket.subject}</span>
					<StatusBadge status={ticket.status} staff={staff} />
				</div>
				<p className="line-clamp-2 text-sm text-zinc-500">
					{ticket.lastFrom === "staff" ? `${t("help.team")}: ` : ""}
					{ticket.preview}
				</p>
				<div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
					<CategoryBadge category={ticket.category} />
					{who && <span>{who}</span>}
					<span>{formatAgo(ticket.updatedAt, t)}</span>
				</div>
			</button>
		</li>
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
		if (typeof made === "string") return toast(refusalText(t, made))
		toast(t("help.sent"))
		onOpened(made)
	}

	return (
		<div className="max-w-2xl">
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
					<div className="grid gap-2 sm:grid-cols-2">
						{TICKET_CATEGORIES.map((c) => (
							<label
								key={c}
								className={cn(
									"flex cursor-pointer gap-3 rounded-xl border border-white/10 p-3 transition-colors hover:bg-white/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-white/40",
									category === c && "border-indigo-400/60 bg-indigo-500/10",
								)}
							>
								<input
									type="radio"
									name="category"
									value={c}
									checked={category === c}
									onChange={() => setCategory(c)}
									className="mt-1 h-4 w-4 shrink-0 accent-indigo-500"
								/>
								<span>
									<span className="block text-sm font-medium">{t(`help.category.${c}` as MessageKey)}</span>
									<span className="block text-xs text-zinc-500">{t(`help.categoryDesc.${c}` as MessageKey)}</span>
								</span>
							</label>
						))}
					</div>
					{category === "privacy" && (
						<p className="mt-3 rounded-lg bg-indigo-500/10 p-3 text-sm text-indigo-200">{t("help.privacyHint")}</p>
					)}
				</fieldset>

				<label className="flex flex-col gap-2">
					<span className="text-sm font-medium">{t("help.subject")}</span>
					<Input
						value={subject}
						maxLength={SUBJECT_MAX}
						onChange={(e) => setSubject(e.target.value)}
						placeholder={t(`help.subjectPlaceholder.${category}` as MessageKey)}
					/>
				</label>

				<label className="flex flex-col gap-2">
					<span className="text-sm font-medium">{t("help.message")}</span>
					<textarea
						value={body}
						maxLength={BODY_MAX}
						rows={8}
						onChange={(e) => setBody(e.target.value)}
						placeholder={t(`help.messagePlaceholder.${category}` as MessageKey)}
						className={textareaClass}
					/>
					<span className="self-end text-xs text-zinc-500">
						{body.length} / {BODY_MAX}
					</span>
				</label>

				<p className="text-xs text-zinc-500">{t("help.keepNote")}</p>
				<Button type="submit" disabled={!ready || busy} className="h-11">
					{busy ? t("help.sending") : t("help.send")}
				</Button>
			</form>
		</div>
	)
}

function BackButton({ onBack }: { onBack: () => void }) {
	const t = useT()
	return (
		<button
			type="button"
			onClick={onBack}
			className="mb-3 -ml-1 flex items-center gap-1 rounded-md px-1 py-1 text-sm text-zinc-400 hover:text-white focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white/40"
		>
			<ArrowLeftIcon />
			{t("help.back")}
		</button>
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

	if (isLoading) return <Skeleton className="h-60 w-full max-w-2xl" />
	if (!data) {
		return (
			<div className="max-w-2xl">
				<BackButton onBack={onBack} />
				<p className="text-zinc-400">{t("help.ticketMissing")}</p>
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
			return toast(after === "too-many-open" ? t("help.refused.reopen") : refusalText(t, after))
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
			return toast(after === "too-many-open" ? t("help.refused.reopen") : t("common.saveFailed"))
		}
		mutate(after, { revalidate: false })
		toast(status === "closed" ? t("help.closedToast") : t("help.reopenedToast"))
		onChange()
	}

	return (
		<div className="max-w-2xl">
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
				<dl className="mb-5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-xl border border-white/10 p-3 text-sm">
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
								team ? "border-indigo-400/30 bg-indigo-500/10" : "border-white/10 bg-white/[0.02]",
							)}
						>
							<div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
								<span className={cn("font-semibold", team ? "text-indigo-200" : "text-zinc-300")}>{nameOf(m)}</span>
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
				<label className="text-sm font-medium" htmlFor="ticket-reply">
					{!mine ? t("help.answer") : t("help.addMessage")}
				</label>
				<textarea
					id="ticket-reply"
					value={reply}
					maxLength={BODY_MAX}
					rows={4}
					onChange={(e) => setReply(e.target.value)}
					className={textareaClass}
				/>
				{ticket.status === "closed" && <p className="text-xs text-zinc-500">{t("help.closedNote")}</p>}
				<div className="flex flex-wrap gap-2">
					<Button type="submit" disabled={!reply.trim() || busy}>
						{busy ? t("help.sending") : t("help.send")}
					</Button>
					{ticket.status === "closed" ? (
						<Button type="button" variant="secondary" disabled={busy} onClick={() => changeStatus("open")}>
							{t("help.reopen")}
						</Button>
					) : (
						<Button type="button" variant="secondary" disabled={busy} onClick={() => changeStatus("closed")}>
							{t("help.close")}
						</Button>
					)}
				</div>
			</form>
		</div>
	)
}
