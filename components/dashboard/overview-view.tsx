"use client"

import { useMemo, useState } from "react"
import {
	CheckCircledIcon,
	ClockIcon,
	CrossCircledIcon,
	ExclamationTriangleIcon,
	UpdateIcon,
} from "@radix-ui/react-icons"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { useStatus } from "@/hooks/use-status"
import {
	type BotStatus,
	type HoldReason,
	type ServerStatus,
	StatusUnsupported,
	cancelMaintenance,
	scheduleMaintenance,
	updateAction,
} from "@/lib/api/status"
import {
	formatBytes,
	formatCountdown,
	formatScheduleDate,
	formatUptime,
} from "@/lib/format"
import { cn } from "@/lib/utils"
import { HelpersCard } from "./helpers-card"

/**
 * The admin landing page: is the bot healthy, who is using it, and what is
 * about to change (a staged update, a maintenance window). Everything comes
 * from one call, GET /api/admin/status, refreshed every 10 seconds.
 *
 * Laid out as a single column on phones and widens to a grid from `md` up.
 */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const HOLD_LABEL: Record<HoldReason, string> = {
	playing: "playing",
	listening: "with listeners",
	scheduled: "with a scheduled song",
}

export function short(sha: string | null | undefined) {
	return sha ? sha.slice(0, 7) : "unknown"
}

export function plural(n: number, word: string) {
	return `${n} ${word}${n === 1 ? "" : "s"}`
}

/** A card with a title row; the shared frame of every section here. */
export function Card({
	title,
	action,
	children,
	className,
}: {
	title: string
	action?: React.ReactNode
	children: React.ReactNode
	className?: string
}) {
	return (
		<section
			className={cn(
				"min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:p-5",
				className,
			)}
		>
			<div className="mb-4 flex flex-wrap items-center justify-between gap-2">
				<h3 className="text-base font-semibold text-zinc-100">{title}</h3>
				{action}
			</div>
			{children}
		</section>
	)
}

/** One headline number. Text stays in text colours; no colour carries meaning here. */
function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
	return (
		<div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
			<p className="truncate text-xs font-medium text-zinc-400">{label}</p>
			<p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-100 sm:text-3xl">
				{value}
			</p>
			{sub && <p className="mt-0.5 truncate text-xs text-zinc-500">{sub}</p>}
		</div>
	)
}

export type Tone = "good" | "warning" | "critical" | "neutral"
const TONE: Record<Tone, string> = {
	good: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
	warning: "border-amber-400/30 bg-amber-400/10 text-amber-200",
	critical: "border-red-400/30 bg-red-400/10 text-red-200",
	neutral: "border-white/10 bg-white/5 text-zinc-300",
}
const TONE_ICON: Record<Tone, React.ReactNode> = {
	good: <CheckCircledIcon />,
	warning: <ExclamationTriangleIcon />,
	critical: <CrossCircledIcon />,
	neutral: <ClockIcon />,
}

/** A state, always with an icon and a word so colour is never the only signal. */
export function Pill({
	tone,
	plain,
	children,
}: {
	tone: Tone
	/** A fact rather than a state: no icon. */
	plain?: boolean
	children: React.ReactNode
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
				TONE[tone],
			)}
		>
			{!plain && TONE_ICON[tone]}
			{children}
		</span>
	)
}

/** A label and its value, as rows in a definition list. */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-3 border-b border-white/5 py-2 last:border-0">
			<dt className="shrink-0 text-sm text-zinc-400">{label}</dt>
			<dd className="min-w-0 truncate text-right text-sm text-zinc-100">{children}</dd>
		</div>
	)
}

/** How full something is, as a thin bar with the numbers written beside it. */
function Meter({ used, max, label }: { used: number; max: number; label: string }) {
	const share = Math.min(1, used / max)
	return (
		<div>
			<div className="flex justify-between text-sm">
				<span className="text-zinc-400">{label}</span>
				<span className="tabular-nums text-zinc-100">
					{formatBytes(used)} of {formatBytes(max)}
				</span>
			</div>
			<div
				className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"
				role="meter"
				aria-label={label}
				aria-valuemin={0}
				aria-valuemax={max}
				aria-valuenow={used}
			>
				<div
					className="h-full rounded-full bg-violet-400"
					style={{ width: `${share * 100}%` }}
				/>
			</div>
		</div>
	)
}

function UpdateCard({ status, onChanged }: { status: BotStatus; onChanged: () => void }) {
	const { upgrade, bot, activity } = status
	const pending = upgrade.pending
	const holds = (Object.entries(upgrade.holds) as [HoldReason, number][])
		.filter(([, n]) => n > 0)
		.map(([reason, n]) => `${plural(n, "server")} ${HOLD_LABEL[reason]}`)

	let state: { tone: Tone; text: string }
	if (upgrade.staging) state = { tone: "neutral", text: "Building a new version" }
	else if (!pending) state = { tone: "good", text: "Up to date" }
	else if (pending.manualReason) state = { tone: "warning", text: "Needs an admin" }
	else if (!upgrade.automatic) state = { tone: "warning", text: "Waiting for you" }
	else if (holds.length) state = { tone: "neutral", text: "Waiting for servers" }
	else state = { tone: "neutral", text: "Going in shortly" }

	async function act(action: "applyUpdate" | "restart") {
		const result = await updateAction(action)
		toast(
			result === "ok"
				? action === "applyUpdate"
					? "Updating; the bot will be back in a moment"
					: "Restarting; the bot will be back in a moment"
				: result === "nothing-staged"
					? "Nothing is staged any more"
					: result === "not-supervised"
						? "The bot refused. It needs its supervisor to restart itself."
						: "The bot refused the request",
		)
		onChanged()
	}

	return (
		<Card title="Update" action={<Pill tone={state.tone}>{state.text}</Pill>}>
			<dl>
				<Row label="Running">
					<code>{short(bot.version.sha)}</code>
					{bot.version.appliedAt && (
						<span className="text-zinc-500"> · since {formatScheduleDate(Date.parse(bot.version.appliedAt))}</span>
					)}
				</Row>
				{pending && (
					<Row label="Staged">
						<code>{short(pending.sha)}</code>
						{pending.tag && <span className="text-zinc-500"> · {pending.tag}</span>}
					</Row>
				)}
				{upgrade.staging && (
					<Row label="Building">
						<code>{short(upgrade.staging.sha)}</code>
						<span className="text-zinc-500"> · started {formatScheduleDate(Date.parse(upgrade.staging.startedAt))}</span>
					</Row>
				)}
				{upgrade.nativeStaged && (
					<Row label="Voice engine staged">
						<code>{short(upgrade.nativeStaged.sha)}</code>
					</Row>
				)}
				{upgrade.serversOnOldVoiceBuild > 0 && (
					<Row label="Moving to new voice engine">
						{plural(upgrade.serversOnOldVoiceBuild, "server")} left
					</Row>
				)}
				{bot.version.previous && (
					<Row label="Rollback to">
						<code>{short(bot.version.previous)}</code>
					</Row>
				)}
				<Row label="Automatic updates">
					{bot.autoUpgrade ? "On" : bot.supervised ? "Off in settings" : "Off (no supervisor)"}
				</Row>
			</dl>

			{pending && (
				<p className="mt-3 text-sm text-zinc-300">
					&ldquo;{pending.subject}&rdquo;
					<span className="block text-xs text-zinc-500">
						{pending.manualReason
							? `Needs an admin: ${pending.manualReason}. Apply it below or with /restart.`
							: upgrade.automatic
								? holds.length
									? `Goes in once no server is busy. Waiting on ${holds.join(", ")}.`
									: "Every server is quiet; it goes in within a minute."
								: "Apply it below, with /restart, or in a maintenance window."}
					</span>
				</p>
			)}
			{upgrade.failed && (
				<div className="mt-3">
					<Pill tone="critical">
						Build {short(upgrade.failed.sha)} failed at {upgrade.failed.step}
					</Pill>
				</div>
			)}

			<div className="mt-4 flex flex-wrap gap-2">
				<ConfirmButton
					label="Apply now"
					disabled={!pending || !bot.supervised}
					title={`Apply ${short(pending?.sha)} now?`}
					body={`The bot restarts into the new version. ${
						activity.playing
							? `This cuts off ${plural(activity.playing, "server")} playing right now.`
							: "Nothing is playing right now."
					}`}
					onConfirm={() => act("applyUpdate")}
				/>
				<ConfirmButton
					label="Restart"
					variant="outline"
					disabled={!bot.supervised}
					title="Restart on the same version?"
					body={`For getting out of a stuck state. ${
						activity.playing
							? `This cuts off ${plural(activity.playing, "server")} playing right now.`
							: "Nothing is playing right now."
					}`}
					onConfirm={() => act("restart")}
				/>
			</div>
			{!bot.supervised && (
				<p className="mt-2 text-xs text-zinc-500">
					The bot is not running under its supervisor, so it cannot restart itself.
				</p>
			)}
		</Card>
	)
}

export function ConfirmButton({
	label,
	title,
	body,
	disabled,
	variant = "default",
	onConfirm,
}: {
	label: string
	title: string
	body: string
	disabled?: boolean
	variant?: "default" | "outline" | "destructive"
	onConfirm: () => void
}) {
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button variant={variant} size="sm" disabled={disabled}>
					{label}
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{body}</DialogDescription>
				</DialogHeader>
				<DialogFooter className="gap-2">
					<DialogClose asChild>
						<Button variant="outline">Cancel</Button>
					</DialogClose>
					<DialogClose asChild>
						<Button variant={variant === "outline" ? "default" : variant} onClick={onConfirm}>
							{label}
						</Button>
					</DialogClose>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

function describeRepeating(window: NonNullable<BotStatus["maintenance"]["repeating"]>) {
	const days = window.days?.length ? window.days.map(d => DAYS[d]).join(", ") : "Every day"
	return `${days} at ${window.time} ${window.timezone ?? "UTC"}, ${window.minutes} min`
}

function MaintenanceCard({
	status,
	now,
	onChanged,
}: {
	status: BotStatus
	now: number
	onChanged: () => void
}) {
	const { maintenance } = status
	const next = maintenance.next
	const [inMinutes, setInMinutes] = useState("30")
	const [minutes, setMinutes] = useState("15")
	const [reason, setReason] = useState("")
	const [busy, setBusy] = useState(false)

	const inValue = Number(inMinutes)
	const durValue = Number(minutes)
	const valid =
		inMinutes.trim() !== "" && minutes.trim() !== "" &&
		Number.isInteger(inValue) && inValue >= 0 && inValue <= 10080 &&
		Number.isInteger(durValue) && durValue >= 1 && durValue <= 240

	async function schedule(event: React.FormEvent) {
		event.preventDefault()
		if (!valid) return
		setBusy(true)
		const result = await scheduleMaintenance({
			inMinutes: inValue,
			minutes: durValue,
			reason: reason.trim() || undefined,
		})
		setBusy(false)
		toast(
			result === "ok"
				? "Maintenance scheduled; servers are told 10 minutes before"
				: result === "not-supervised"
					? "Maintenance needs the bot's supervisor"
					: "Could not schedule maintenance",
		)
		if (result === "ok") setReason("")
		onChanged()
	}

	async function cancel() {
		toast((await cancelMaintenance()) ? "Maintenance cancelled" : "Nothing to cancel")
		onChanged()
	}

	let pill: { tone: Tone; text: string }
	if (maintenance.offlineUntil) pill = { tone: "warning", text: "In progress" }
	else if (!next) pill = { tone: "neutral", text: "None planned" }
	else if (next.willSkip) pill = { tone: "neutral", text: "Will be skipped" }
	else if (next.underway || Date.parse(next.start) <= now) pill = { tone: "warning", text: "Starting now" }
	else pill = { tone: "neutral", text: formatCountdown(Date.parse(next.start) - now) }

	return (
		<Card title="Maintenance" action={<Pill tone={pill.tone}>{pill.text}</Pill>}>
			<dl>
				<Row label="Next window">
					{next
						? `${formatScheduleDate(Date.parse(next.start))} · ${Math.round(
								(Date.parse(next.end) - Date.parse(next.start)) / 60_000,
							)} min`
						: "None"}
				</Row>
				{next && (
					<Row label="Kind">
						{next.kind === "once" ? "One-off" : "Repeating"}
						{next.willSkip && <span className="text-zinc-500"> · skipped, nothing new to put in</span>}
					</Row>
				)}
				{next?.reason && <Row label="Reason">{next.reason}</Row>}
				<Row label="Repeating schedule">
					{maintenance.repeating ? describeRepeating(maintenance.repeating) : "Off"}
				</Row>
				{maintenance.offlineUntil && (
					<Row label="Offline until">{formatScheduleDate(Date.parse(maintenance.offlineUntil))}</Row>
				)}
			</dl>

			{maintenance.oneOff && (
				<Button variant="outline" size="sm" className="mt-3" onClick={cancel}>
					Cancel the one-off window
				</Button>
			)}

			<form onSubmit={schedule} className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
				<div className="space-y-1.5">
					<Label htmlFor="mx-in">Start in (minutes)</Label>
					<Input
						id="mx-in"
						type="number"
						inputMode="numeric"
						min={0}
						max={10080}
						value={inMinutes}
						onChange={e => setInMinutes(e.target.value)}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="mx-len">Offline for (minutes)</Label>
					<Input
						id="mx-len"
						type="number"
						inputMode="numeric"
						min={1}
						max={240}
						value={minutes}
						onChange={e => setMinutes(e.target.value)}
					/>
				</div>
				<div className="col-span-2 space-y-1.5">
					<Label htmlFor="mx-reason">Reason shown to servers (optional)</Label>
					<Input
						id="mx-reason"
						maxLength={200}
						value={reason}
						onChange={e => setReason(e.target.value)}
					/>
				</div>
				<div className="col-span-2 flex flex-wrap items-center gap-3">
					<Button type="submit" size="sm" disabled={!valid || busy || !maintenance.available}>
						{maintenance.oneOff ? "Replace the one-off window" : "Schedule maintenance"}
					</Button>
					{!maintenance.available && (
						<span className="text-xs text-zinc-500">Needs the bot&apos;s supervisor.</span>
					)}
				</div>
			</form>
			<p className="mt-2 text-xs text-zinc-500">
				The repeating schedule is set in Administration, under Updates and maintenance.
			</p>
		</Card>
	)
}

function SystemCard({ status }: { status: BotStatus }) {
	const { bot, voice, cache } = status
	return (
		<Card title="System">
			<dl>
				<Row label="Started">{formatScheduleDate(Date.parse(bot.startedAt))}</Row>
				<Row label="Runtime">{bot.runtime}</Row>
				<Row label="Platform">{bot.platform}</Row>
				<Row label="Memory">{formatBytes(bot.memory.rssBytes)}</Row>
				<Row label="Discord latency">{bot.discordPingMs === null ? "Unknown" : `${bot.discordPingMs} ms`}</Row>
				<Row label="Voice engine">
					{voice.rust ? (voice.sidecarRunning ? "Rust, running" : "Rust, stopped") : "JavaScript"}
				</Row>
				{voice.rust && <Row label="Voice sessions">{voice.voiceSessions}</Row>}
				{bot.version.nativeSha && (
					<Row label="Voice engine build"><code>{short(bot.version.nativeSha)}</code></Row>
				)}
			</dl>
			{cache.bytes !== null && (
				<div className="mt-4">
					{cache.maxBytes ? (
						<Meter used={cache.bytes} max={cache.maxBytes} label="Song cache" />
					) : (
						<Row label="Song cache">{formatBytes(cache.bytes)}</Row>
					)}
				</div>
			)}
		</Card>
	)
}

function serverState(s: ServerStatus): { tone: Tone; text: string } {
	if (s.playing && !s.paused) return { tone: "good", text: "Playing" }
	if (s.playing && s.paused) return { tone: "neutral", text: "Paused" }
	if (s.voiceChannel) return { tone: "neutral", text: "In voice" }
	return { tone: "neutral", text: "Idle" }
}

function ServerIcon({ server }: { server: ServerStatus }) {
	return server.iconUrl ? (
		// eslint-disable-next-line @next/next/no-img-element
		<img src={server.iconUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg" />
	) : (
		<div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-xs font-semibold text-zinc-300">
			{server.name.slice(0, 2).toUpperCase()}
		</div>
	)
}

function ServersCard({ servers }: { servers: ServerStatus[] }) {
	const [showIdle, setShowIdle] = useState(false)
	const sorted = useMemo(
		() =>
			[...servers].sort(
				(a, b) =>
					Number(b.voiceChannel !== null) - Number(a.voiceChannel !== null) ||
					(b.listeners ?? 0) - (a.listeners ?? 0) ||
					a.name.localeCompare(b.name),
			),
		[servers],
	)
	const active = sorted.filter(s => s.voiceChannel || s.queues > 0 || s.scheduled)
	const shown = showIdle ? sorted : active

	return (
		<Card
			title={`Servers (${servers.length})`}
			action={
				<Button variant="ghost" size="sm" onClick={() => setShowIdle(v => !v)}>
					{showIdle ? "Only active" : `Show all ${servers.length}`}
				</Button>
			}
		>
			{shown.length === 0 ? (
				<p className="py-6 text-center text-sm text-zinc-500">
					No server is using the bot right now.
				</p>
			) : (
				<>
					{/* Phones: one card per server */}
					<ul className="space-y-2 md:hidden">
						{shown.map(s => {
							const state = serverState(s)
							return (
								<li key={s.id} className="rounded-lg border border-white/10 p-3">
									<div className="flex items-center gap-3">
										<ServerIcon server={s} />
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-medium">{s.name}</p>
											<p className="truncate text-xs text-zinc-500">
												{s.voiceChannel
													? `${s.voiceChannel} · ${plural(s.listeners ?? 0, "listener")}`
													: `${s.members ?? "?"} members`}
											</p>
										</div>
										<Pill tone={state.tone}>{state.text}</Pill>
									</div>
									{(s.nowPlaying || s.queued > 0) && (
										<p className="mt-2 truncate text-xs text-zinc-400">
											{s.nowPlaying ?? "Nothing playing"}
											{s.queued > 0 && ` · ${s.queued} queued`}
										</p>
									)}
									<ServerFlags server={s} />
								</li>
							)
						})}
					</ul>

					{/* Wider screens: a table */}
					<div className="hidden overflow-x-auto md:block">
						<table className="w-full text-left text-sm">
							<thead className="text-xs text-zinc-500">
								<tr className="border-b border-white/10">
									<th className="py-2 pr-3 font-medium">Server</th>
									<th className="py-2 pr-3 font-medium">Voice channel</th>
									<th className="py-2 pr-3 text-right font-medium">Listeners</th>
									<th className="py-2 pr-3 font-medium">Now playing</th>
									<th className="py-2 pr-3 text-right font-medium">Queued</th>
									<th className="py-2 font-medium">State</th>
								</tr>
							</thead>
							<tbody>
								{shown.map(s => {
									const state = serverState(s)
									return (
										<tr key={s.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
											<td className="py-2 pr-3">
												<div className="flex items-center gap-2">
													<ServerIcon server={s} />
													<div className="min-w-0">
														<p className="max-w-48 truncate font-medium">{s.name}</p>
														<p className="text-xs text-zinc-500">{s.members ?? "?"} members</p>
													</div>
												</div>
											</td>
											<td className="max-w-40 truncate py-2 pr-3 text-zinc-300">{s.voiceChannel ?? "—"}</td>
											<td className="py-2 pr-3 text-right tabular-nums">{s.listeners ?? "—"}</td>
											<td className="max-w-64 truncate py-2 pr-3 text-zinc-300">{s.nowPlaying ?? "—"}</td>
											<td className="py-2 pr-3 text-right tabular-nums">{s.queued}</td>
											<td className="py-2">
												<div className="flex flex-wrap items-center gap-1.5">
													<Pill tone={state.tone}>{state.text}</Pill>
													<ServerFlags server={s} inline />
												</div>
											</td>
										</tr>
									)
								})}
							</tbody>
						</table>
					</div>
				</>
			)}
		</Card>
	)
}

/** The extra states worth seeing: a scheduled song, an old voice build, holding an update. */
function ServerFlags({ server, inline }: { server: ServerStatus; inline?: boolean }) {
	const flags: React.ReactNode[] = []
	if (server.scheduled) flags.push(<Pill key="s" tone="neutral" plain>Song scheduled</Pill>)
	if (server.onOldVoiceBuild) flags.push(<Pill key="o" tone="neutral" plain>Old voice build</Pill>)
	if (server.queues > 1) flags.push(<Pill key="q" tone="neutral" plain>{server.queues} queues</Pill>)
	if (!flags.length) return null
	return inline ? <>{flags}</> : <div className="mt-2 flex flex-wrap gap-1.5">{flags}</div>
}

export function OverviewView() {
	const { data: status, error, isLoading, mutate } = useStatus()

	if (isLoading && !status) {
		return (
			<div className="mx-auto max-w-7xl space-y-4">
				<Skeleton className="h-20 w-full rounded-xl" />
				<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
					{Array.from({ length: 6 }, (_, i) => (
						<Skeleton key={i} className="h-24 rounded-xl" />
					))}
				</div>
				<Skeleton className="h-72 w-full rounded-xl" />
			</div>
		)
	}

	if (error instanceof StatusUnsupported) {
		return (
			<div className="mx-auto max-w-3xl rounded-xl border border-white/10 bg-white/[0.03] p-5 text-sm text-zinc-400">
				This bot is running a version without <code>/api/admin/status</code>. Update it to see the overview.
			</div>
		)
	}

	if (!status) {
		return (
			<div className="mx-auto max-w-3xl rounded-xl border border-red-400/30 bg-red-400/10 p-5 text-sm text-red-200">
				Cannot reach the bot. It may be offline for maintenance or restarting; this page keeps retrying.
			</div>
		)
	}

	// The page refreshes every 10 s, so the time it was made is close enough to now
	const now = Date.parse(status.generatedAt)
	const { activity, bot, logs } = status
	const refresh = () => void mutate()

	return (
		<div className="mx-auto max-w-7xl space-y-4 pb-8 sm:space-y-6">
			{/* Who and how */}
			<div className="flex flex-wrap items-center gap-3 border-b border-white/10 pb-4 sm:pb-6">
				{bot.avatarUrl && (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={bot.avatarUrl} alt="" className="h-12 w-12 rounded-xl" />
				)}
				<div className="min-w-0 flex-1">
					<p className="text-sm font-medium text-violet-300">Administrator only</p>
					<h2 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">
						{bot.tag ?? "Overview"}
					</h2>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{error ? (
						<Pill tone="critical">Unreachable</Pill>
					) : status.maintenance.offlineUntil ? (
						<Pill tone="warning">Maintenance</Pill>
					) : (
						<Pill tone="good">Online</Pill>
					)}
					<Button variant="ghost" size="sm" onClick={refresh} aria-label="Refresh">
						<UpdateIcon />
					</Button>
				</div>
			</div>

			{/* Headline numbers */}
			<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
				<Stat label="Playing now" value={activity.playing} sub={`${plural(activity.inVoice, "server")} in voice`} />
				<Stat label="Listeners" value={activity.listeners} sub="people in the bot's channels" />
				<Stat label="Servers" value={activity.servers} sub={activity.scheduled ? `${activity.scheduled} with scheduled songs` : "the bot is in"} />
				<Stat label="Queued songs" value={activity.queued} sub="across every server" />
				<Stat label="Uptime" value={formatUptime(bot.uptimeMs)} sub={`version ${short(bot.version.sha)}`} />
				<Stat
					label="Errors (24h)"
					value={logs.errors24h}
					sub={`${plural(logs.warnings24h, "warning")}`}
				/>
			</div>

			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 sm:gap-6">
				<UpdateCard status={status} onChanged={refresh} />
				<MaintenanceCard status={status} now={now} onChanged={refresh} />
				<SystemCard status={status} />
			</div>

			<ServersCard servers={status.servers} />

			<HelpersCard />
		</div>
	)
}
