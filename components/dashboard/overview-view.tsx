"use client"

import { useMemo, useState } from "react"
import { UpdateIcon } from "@radix-ui/react-icons"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { useStatus } from "@/hooks/use-status"
import { usePipeline } from "@/hooks/use-pipeline"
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
import { HelpersCard } from "./helpers-card"
import { Card, ConfirmButton, Pill, type Tone } from "./overview-parts"
import { useT } from "@/components/i18n/i18n-provider"
import { LANG_TAGS } from "@/lib/i18n/config"
import type { MessageKey, T } from "@/lib/i18n/translate"

/**
 * The admin landing page: is the bot healthy, who is using it, and what is
 * about to change (a staged update, a maintenance window). Everything comes
 * from one call, GET /api/admin/status, refreshed every 10 seconds.
 *
 * Laid out as a single column on phones and widens to a grid from `md` up.
 */

const HOLD_LABEL: Record<HoldReason, MessageKey> = {
	playing: "overview.hold.playing",
	listening: "overview.hold.listening",
	scheduled: "overview.hold.scheduled",
}

/** A weekday's short name (0 is Sunday) in the shown language. */
function weekday(day: number, t: T) {
	// 2023-01-01 was a Sunday
	return new Intl.DateTimeFormat(LANG_TAGS[t.lang], { weekday: "short", timeZone: "UTC" }).format(
		new Date(Date.UTC(2023, 0, 1 + day)),
	)
}

export function short(sha: string | null | undefined) {
	return sha ? sha.slice(0, 7) : "—"
}

/** One headline number. Text stays in text colours; no colour carries meaning here. */
function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
	return (
		<div className="min-w-0 rounded-xl border border-ink/10 bg-panel p-3 sm:p-4">
			<p className="truncate text-xs font-medium text-zinc-400">{label}</p>
			<p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-100 sm:text-3xl">
				{value}
			</p>
			{sub && <p className="mt-0.5 truncate text-xs text-zinc-500">{sub}</p>}
		</div>
	)
}

/** A label and its value, as rows in a definition list. */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-3 border-b border-ink/5 py-2 last:border-0">
			<dt className="shrink-0 text-sm text-zinc-400">{label}</dt>
			<dd className="min-w-0 truncate text-right text-sm text-zinc-100">{children}</dd>
		</div>
	)
}

/** How full something is, as a thin bar with the numbers written beside it. */
function Meter({ used, max, label }: { used: number; max: number; label: string }) {
	const t = useT()
	const share = Math.min(1, used / max)
	return (
		<div>
			<div className="flex justify-between text-sm">
				<span className="text-zinc-400">{label}</span>
				<span className="tabular-nums text-zinc-100">
					{t("overview.usedOf", { used: formatBytes(used), max: formatBytes(max) })}
				</span>
			</div>
			<div
				className="mt-2 h-2 overflow-hidden rounded-full bg-ink/10"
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
	const t = useT()
	const { upgrade, bot, activity } = status
	const pending = upgrade.pending
	// The status call knows only what the host staged; how far behind the
	// newest build it runs comes from the CI/CD call, so both pages agree.
	// An older bot without it (or GitHub unreachable) leaves this null.
	const { data: pipeline } = usePipeline()
	const behind = (pipeline?.deploy.running.sha === bot.version.sha && pipeline.deploy.behind) || 0
	const latest = pipeline?.deploy.latest ?? null
	const handPulled = bot.version.handPulled ?? null
	const holds = (Object.entries(upgrade.holds) as [HoldReason, number][])
		.filter(([, n]) => n > 0)
		.map(([reason, n]) => t(HOLD_LABEL[reason], { servers: t.plural("common.servers", n) }))
	const cutsOff = activity.playing
		? t("overview.cutsOff", { servers: t.plural("common.servers", activity.playing) })
		: t("overview.nothingPlaying")

	let state: { tone: Tone; text: string }
	if (upgrade.staging) state = { tone: "neutral", text: t("overview.stateBuilding") }
	else if (!pending && behind > 0) state = { tone: "warning", text: t.plural("pipeline.behind", behind) }
	else if (!pending) state = { tone: "good", text: t("overview.stateUpToDate") }
	else if (pending.manualReason) state = { tone: "warning", text: t("overview.stateNeedsAdmin") }
	else if (!upgrade.automatic) state = { tone: "warning", text: t("overview.stateWaitingYou") }
	else if (holds.length) state = { tone: "neutral", text: t("overview.stateWaitingServers") }
	else state = { tone: "neutral", text: t("overview.stateShortly") }

	async function act(action: "applyUpdate" | "restart") {
		const result = await updateAction(action)
		toast(
			result === "ok"
				? action === "applyUpdate"
					? t("overview.updating")
					: t("overview.restarting")
				: result === "nothing-staged"
					? t("overview.nothingStaged")
					: result === "not-supervised"
						? t("overview.notSupervised")
						: t("overview.refused"),
		)
		onChanged()
	}

	return (
		<Card title={t("overview.update")} action={<Pill tone={state.tone}>{state.text}</Pill>}>
			<dl>
				<Row label={t("overview.running")}>
					<code>{short(bot.version.sha)}</code>
					{bot.version.appliedAt && (
						<span className="text-zinc-500"> · {t("overview.since", { when: formatScheduleDate(Date.parse(bot.version.appliedAt), t.lang) })}</span>
					)}
				</Row>
				{!pending && behind > 0 && latest && (
					<Row label={t("pipeline.newestBuild")}>
						{latest.tag}
						{latest.sha && <span className="text-zinc-500"> · <code>{short(latest.sha)}</code></span>}
					</Row>
				)}
				{pending && (
					<Row label={t("overview.staged")}>
						<code>{short(pending.sha)}</code>
						{pending.tag && <span className="text-zinc-500"> · {pending.tag}</span>}
					</Row>
				)}
				{upgrade.staging && (
					<Row label={t("overview.building")}>
						<code>{short(upgrade.staging.sha)}</code>
						<span className="text-zinc-500"> · {t("overview.started", { when: formatScheduleDate(Date.parse(upgrade.staging.startedAt), t.lang) })}</span>
					</Row>
				)}
				{upgrade.nativeStaged && (
					<Row label={t("overview.voiceStaged")}>
						<code>{short(upgrade.nativeStaged.sha)}</code>
					</Row>
				)}
				{upgrade.serversOnOldVoiceBuild > 0 && (
					<Row label={t("overview.movingVoice")}>
						{t("overview.serversLeft", { servers: t.plural("common.servers", upgrade.serversOnOldVoiceBuild) })}
					</Row>
				)}
				{bot.version.previous && (
					<Row label={t("overview.rollbackTo")}>
						<code>{short(bot.version.previous)}</code>
					</Row>
				)}
				<Row label={t("overview.autoUpdates")}>
					{bot.autoUpgrade ? t("common.on") : bot.supervised ? t("overview.offInSettings") : t("overview.offNoSupervisor")}
				</Row>
			</dl>

			{pending && (
				<p className="mt-3 text-sm text-zinc-300">
					&ldquo;{pending.subject}&rdquo;
					<span className="block text-xs text-zinc-500">
						{pending.manualReason
							? t("overview.needsAdminReason", { reason: pending.manualReason })
							: upgrade.automatic
								? holds.length
									? t("overview.waitingOn", { holds: holds.join(t("common.listSeparator")) })
									: t("overview.allQuiet")
								: t("overview.applyBelow")}
					</span>
				</p>
			)}
			{handPulled && (
				<p className="mt-3 text-xs text-amber-200">
					{t("overview.handPulledNote", {
						sha: short(handPulled.sha),
						built: handPulled.builtFrom ? short(handPulled.builtFrom) : t("overview.unknownCommit"),
					})}
				</p>
			)}
			{!pending && !upgrade.staging && behind > 0 && !handPulled && bot.supervised && upgrade.failed?.sha !== latest?.sha ? (
				<p className="mt-3 text-xs text-zinc-500">{t("overview.behindNotStaged")}</p>
			) : null}
			{upgrade.failed && (
				<div className="mt-3">
					<Pill tone="critical">
						{t("overview.buildFailed", { sha: short(upgrade.failed.sha), step: upgrade.failed.step })}
					</Pill>
				</div>
			)}

			<div className="mt-4 flex flex-wrap gap-2">
				<ConfirmButton
					label={t("overview.applyNow")}
					disabled={!pending || !bot.supervised}
					title={t("overview.applyTitle", { sha: short(pending?.sha) })}
					body={`${t("overview.applyBody")} ${cutsOff}`}
					onConfirm={() => act("applyUpdate")}
				/>
				<ConfirmButton
					label={t("overview.restart")}
					variant="outline"
					disabled={!bot.supervised}
					title={t("overview.restartTitle")}
					body={`${t("overview.restartBody")} ${cutsOff}`}
					onConfirm={() => act("restart")}
				/>
			</div>
			{!bot.supervised && (
				<p className="mt-2 text-xs text-zinc-500">
					{t("overview.noSupervisor")}
				</p>
			)}
		</Card>
	)
}

export function describeRepeating(window: NonNullable<BotStatus["maintenance"]["repeating"]>, t: T) {
	const days = window.days?.length
		? window.days.map(d => weekday(d, t)).join(t("common.listSeparator"))
		: t("overview.everyDay")
	return t("overview.repeatingAt", {
		days,
		time: window.time,
		zone: window.timezone ?? "UTC",
		minutes: window.minutes,
	})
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
	const t = useT()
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
				? t("overview.mxScheduled")
				: result === "not-supervised"
					? t("overview.mxNeedsSupervisor")
					: t("overview.mxFailed"),
		)
		if (result === "ok") setReason("")
		onChanged()
	}

	async function cancel() {
		toast((await cancelMaintenance()) ? t("overview.mxCancelled") : t("overview.mxNothing"))
		onChanged()
	}

	let pill: { tone: Tone; text: string }
	if (maintenance.offlineUntil) pill = { tone: "warning", text: t("overview.mxInProgress") }
	else if (!next) pill = { tone: "neutral", text: t("overview.mxNone") }
	else if (next.willSkip) pill = { tone: "neutral", text: t("overview.mxWillSkip") }
	else if (next.underway || Date.parse(next.start) <= now) pill = { tone: "warning", text: t("overview.mxStarting") }
	else pill = { tone: "neutral", text: formatCountdown(Date.parse(next.start) - now, t) }

	return (
		<Card title={t("overview.maintenance")} action={<Pill tone={pill.tone}>{pill.text}</Pill>}>
			<dl>
				<Row label={t("overview.nextWindow")}>
					{next
						? `${formatScheduleDate(Date.parse(next.start), t.lang)} · ${t("overview.minutes", {
								n: Math.round((Date.parse(next.end) - Date.parse(next.start)) / 60_000),
							})}`
						: t("common.none")}
				</Row>
				{next && (
					<Row label={t("overview.kind")}>
						{next.kind === "once" ? t("overview.oneOff") : t("overview.repeating")}
						{next.willSkip && <span className="text-zinc-500"> · {t("overview.skippedNothingNew")}</span>}
					</Row>
				)}
				{next?.reason && <Row label={t("overview.reason")}>{next.reason}</Row>}
				<Row label={t("overview.repeatingSchedule")}>
					{maintenance.repeating ? describeRepeating(maintenance.repeating, t) : t("common.off")}
				</Row>
				{maintenance.offlineUntil && (
					<Row label={t("overview.offlineUntil")}>{formatScheduleDate(Date.parse(maintenance.offlineUntil), t.lang)}</Row>
				)}
			</dl>

			{maintenance.oneOff && (
				<Button variant="outline" size="sm" className="mt-3" onClick={cancel}>
					{t("overview.cancelOneOff")}
				</Button>
			)}

			<form onSubmit={schedule} className="mt-4 grid grid-cols-2 gap-3 border-t border-ink/10 pt-4">
				<div className="space-y-1.5">
					<Label htmlFor="mx-in">{t("overview.startIn")}</Label>
					<Input
						id="mx-in"
						type="number"
						numpad="calculator"
						inputMode="numeric"
						min={0}
						max={10080}
						value={inMinutes}
						onChange={e => setInMinutes(e.target.value)}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="mx-len">{t("overview.offlineFor")}</Label>
					<Input
						id="mx-len"
						type="number"
						numpad="calculator"
						inputMode="numeric"
						min={1}
						max={240}
						value={minutes}
						onChange={e => setMinutes(e.target.value)}
					/>
				</div>
				<div className="col-span-2 space-y-1.5">
					<Label htmlFor="mx-reason">{t("overview.reasonShown")}</Label>
					<Input
						id="mx-reason"
						maxLength={200}
						value={reason}
						onChange={e => setReason(e.target.value)}
					/>
				</div>
				<div className="col-span-2 flex flex-wrap items-center gap-3">
					<Button type="submit" size="sm" disabled={!valid || busy || !maintenance.available}>
						{maintenance.oneOff ? t("overview.replaceOneOff") : t("overview.scheduleMx")}
					</Button>
					{!maintenance.available && (
						<span className="text-xs text-zinc-500">{t("overview.needsSupervisor")}</span>
					)}
				</div>
			</form>
			<p className="mt-2 text-xs text-zinc-500">
				{t("overview.repeatingHint")}
			</p>
		</Card>
	)
}

function SystemCard({ status }: { status: BotStatus }) {
	const t = useT()
	const { bot, voice, cache } = status
	return (
		<Card title={t("overview.system")}>
			<dl>
				<Row label={t("overview.startedAt")}>{formatScheduleDate(Date.parse(bot.startedAt), t.lang)}</Row>
				<Row label={t("overview.runtime")}>{bot.runtime}</Row>
				<Row label={t("overview.platform")}>{bot.platform}</Row>
				<Row label={t("overview.memory")}>{formatBytes(bot.memory.rssBytes)}</Row>
				<Row label={t("overview.latency")}>{bot.discordPingMs === null ? t("common.unknown") : `${bot.discordPingMs} ms`}</Row>
				<Row label={t("overview.voiceEngine")}>
					{voice.rust ? (voice.sidecarRunning ? t("overview.rustRunning") : t("overview.rustStopped")) : "JavaScript"}
				</Row>
				{voice.rust && <Row label={t("overview.voiceSessions")}>{voice.voiceSessions}</Row>}
				{bot.version.nativeSha && (
					<Row label={t("overview.voiceBuild")}><code>{short(bot.version.nativeSha)}</code></Row>
				)}
			</dl>
			{cache.bytes !== null && (
				<div className="mt-4">
					{cache.maxBytes ? (
						<Meter used={cache.bytes} max={cache.maxBytes} label={t("overview.songCache")} />
					) : (
						<Row label={t("overview.songCache")}>{formatBytes(cache.bytes)}</Row>
					)}
				</div>
			)}
		</Card>
	)
}

function serverState(t: T, s: ServerStatus): { tone: Tone; text: string } {
	if (s.playing && !s.paused) return { tone: "good", text: t("overview.sPlaying") }
	if (s.playing && s.paused) return { tone: "neutral", text: t("overview.sPaused") }
	if (s.voiceChannel) return { tone: "neutral", text: t("overview.sInVoice") }
	return { tone: "neutral", text: t("overview.sIdle") }
}

function ServerIcon({ server }: { server: ServerStatus }) {
	return server.iconUrl ? (
		// eslint-disable-next-line @next/next/no-img-element
		<img src={server.iconUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg" />
	) : (
		<div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink/10 text-xs font-semibold text-zinc-300">
			{server.name.slice(0, 2).toUpperCase()}
		</div>
	)
}

function ServersCard({ servers }: { servers: ServerStatus[] }) {
	const t = useT()
	const [showIdle, setShowIdle] = useState(false)
	const sorted = useMemo(
		() =>
			[...servers].sort(
				(a, b) =>
					Number(b.voiceChannel !== null) - Number(a.voiceChannel !== null) ||
					(b.listeners ?? 0) - (a.listeners ?? 0) ||
					a.name.localeCompare(b.name, LANG_TAGS[t.lang]),
			),
		[servers, t.lang],
	)
	const active = sorted.filter(s => s.voiceChannel || s.queues > 0 || s.scheduled)
	const shown = showIdle ? sorted : active

	return (
		<Card
			title={t("overview.serversTitle", { count: servers.length })}
			action={
				<Button variant="ghost" size="sm" onClick={() => setShowIdle(v => !v)}>
					{showIdle ? t("overview.onlyActive") : t("overview.showAll", { count: servers.length })}
				</Button>
			}
		>
			{shown.length === 0 ? (
				<p className="py-6 text-center text-sm text-zinc-500">
					{t("overview.noServers")}
				</p>
			) : (
				<>
					{/* Phones: one card per server */}
					<ul className="space-y-2 md:hidden">
						{shown.map(s => {
							const state = serverState(t, s)
							return (
								<li key={s.id} className="rounded-lg border border-ink/10 p-3">
									<div className="flex items-center gap-3">
										<ServerIcon server={s} />
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-medium">{s.name}</p>
											<p className="truncate text-xs text-zinc-500">
												{s.voiceChannel
													? `${s.voiceChannel} · ${t.plural("overview.listeners", s.listeners ?? 0)}`
													: t("overview.members", { count: s.members ?? "?" })}
											</p>
										</div>
										<Pill tone={state.tone}>{state.text}</Pill>
									</div>
									{(s.nowPlaying || s.queued > 0) && (
										<p className="mt-2 truncate text-xs text-zinc-400">
											{s.nowPlaying ?? t("overview.nothingPlayingShort")}
											{s.queued > 0 && ` · ${t("player.queuedCount", { count: s.queued })}`}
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
								<tr className="border-b border-ink/10">
									<th className="py-2 pr-3 font-medium">{t("overview.colServer")}</th>
									<th className="py-2 pr-3 font-medium">{t("overview.colVoice")}</th>
									<th className="py-2 pr-3 text-right font-medium">{t("overview.colListeners")}</th>
									<th className="py-2 pr-3 font-medium">{t("overview.colNowPlaying")}</th>
									<th className="py-2 pr-3 text-right font-medium">{t("overview.colQueued")}</th>
									<th className="py-2 font-medium">{t("overview.colState")}</th>
								</tr>
							</thead>
							<tbody>
								{shown.map(s => {
									const state = serverState(t, s)
									return (
										<tr key={s.id} className="border-b border-ink/5 last:border-0 hover:bg-ink/[0.02]">
											<td className="py-2 pr-3">
												<div className="flex items-center gap-2">
													<ServerIcon server={s} />
													<div className="min-w-0">
														<p className="max-w-48 truncate font-medium">{s.name}</p>
														<p className="text-xs text-zinc-500">{t("overview.members", { count: s.members ?? "?" })}</p>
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
	const t = useT()
	const flags: React.ReactNode[] = []
	if (server.scheduled) flags.push(<Pill key="s" tone="neutral" plain>{t("overview.flagScheduled")}</Pill>)
	if (server.onOldVoiceBuild) flags.push(<Pill key="o" tone="neutral" plain>{t("overview.flagOldBuild")}</Pill>)
	if (server.queues > 1) flags.push(<Pill key="q" tone="neutral" plain>{t("overview.flagQueues", { count: server.queues })}</Pill>)
	if (!flags.length) return null
	return inline ? <>{flags}</> : <div className="mt-2 flex flex-wrap gap-1.5">{flags}</div>
}

export function OverviewView({ showHelpers }: { showHelpers: boolean }) {
	const t = useT()
	const { data: status, error, isLoading, mutate } = useStatus()

	if (isLoading && !status) {
		return (
			<div className="mx-auto max-w-7xl space-y-4">
				<Skeleton className="h-20 w-full rounded-xl" />
				<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
					{Array.from({ length: 6 }, (_, i) => (
						<Skeleton key={i} aria-hidden className="h-24 rounded-xl" />
					))}
				</div>
				<Skeleton aria-hidden className="h-72 w-full rounded-xl" />
			</div>
		)
	}

	if (error instanceof StatusUnsupported) {
		return (
			<div className="mx-auto max-w-3xl rounded-xl border border-ink/10 bg-panel p-5 text-sm text-zinc-400">
				{t("overview.tooOldBefore")}<code>/api/admin/status</code>{t("overview.tooOldAfter")}
			</div>
		)
	}

	if (!status) {
		return (
			<div className="mx-auto max-w-3xl rounded-xl border border-red-400/30 bg-red-400/10 p-5 text-sm text-red-200">
				{t("overview.unreachableLong")}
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
			<div className="flex flex-wrap items-center gap-3 border-b border-ink/10 pb-4 sm:pb-6">
				{bot.avatarUrl && (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={bot.avatarUrl} alt="" className="h-12 w-12 rounded-xl" />
				)}
				<div className="min-w-0 flex-1">
					<p className="text-sm font-medium text-violet-300">{t("overview.adminOnly")}</p>
					<h2 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">
						{bot.tag ?? t("nav.overview")}
					</h2>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{error ? (
						<Pill tone="critical">{t("overview.unreachable")}</Pill>
					) : status.maintenance.offlineUntil ? (
						<Pill tone="warning">{t("overview.maintenance")}</Pill>
					) : (
						<Pill tone="good">{t("overview.online")}</Pill>
					)}
					<Button variant="ghost" size="sm" onClick={refresh} aria-label={t("common.refresh")}>
						<UpdateIcon />
					</Button>
				</div>
			</div>

			{/* Headline numbers */}
			<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
				<Stat label={t("overview.statPlaying")} value={activity.playing} sub={t("overview.statInVoice", { servers: t.plural("common.servers", activity.inVoice) })} />
				<Stat label={t("overview.colListeners")} value={activity.listeners} sub={t("overview.statListenersSub")} />
				<Stat label={t("overview.statServers")} value={activity.servers} sub={activity.scheduled ? t("overview.statScheduledSub", { count: activity.scheduled }) : t("overview.statServersSub")} />
				<Stat label={t("overview.statQueued")} value={activity.queued} sub={t("overview.statQueuedSub")} />
				<Stat label={t("overview.statUptime")} value={formatUptime(bot.uptimeMs, t)} sub={t("overview.version", { sha: short(bot.version.sha) })} />
				<Stat
					label={t("overview.statErrors")}
					value={logs.errors24h}
					sub={t.plural("overview.warnings", logs.warnings24h)}
				/>
			</div>

			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 sm:gap-6">
				<UpdateCard status={status} onChanged={refresh} />
				<MaintenanceCard status={status} now={now} onChanged={refresh} />
				<SystemCard status={status} />
			</div>

			<ServersCard servers={status.servers} />

			{/* The bot's helper routes need the Operate flag */}
			{showHelpers && <HelpersCard />}
		</div>
	)
}
