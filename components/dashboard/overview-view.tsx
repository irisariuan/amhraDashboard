"use client"

import { useMemo, useState } from "react"
import { CalendarClock, CalendarX2, CircleArrowUp, RefreshCw, RotateCw, Server } from "lucide-react"
import { notify, retry, undo } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useStatus } from "@/hooks/use-status"
import { usePipeline } from "@/hooks/use-pipeline"
import { useVersionText } from "@/hooks/use-version-text"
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
import { ProxiesCard } from "./proxies-card"
import { CacheCard } from "./cache-card"
import { OverviewSkeleton } from "./skeletons"
import { Card, Stat } from "@/components/ui/card"
import { Dial } from "@/components/ui/dial"
import { ConfirmButton } from "@/components/ui/confirm"
import { Pill, type Tone } from "@/components/ui/pill"
import { SongLink } from "@/components/dashboard/song/song-link"
import { useT } from "@/components/i18n/i18n-provider"
import { LANG_TAGS } from "@/lib/i18n/config"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { Avatar } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { Notice } from "@/components/ui/notice"
import { NumberDisplay } from "@/components/ui/number-display"
import { Empty } from "@/components/ui/empty"
import { DataTable, type DataColumn } from "@/components/ui/data-table"

/**
 * The admin landing page: is the bot healthy, who is using it, and what is
 * about to change (a staged update, a maintenance window). Everything comes
 * from one call, GET /api/admin/status, kept up live.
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

/** A label and its value, as rows in a definition list. */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-3 border-b border-ink/5 py-2 last:border-0">
			<dt className="shrink-0 text-sm text-zinc-400">{label}</dt>
			<dd className="min-w-0 break-words text-right text-balance text-sm text-zinc-100">{children}</dd>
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
	const version = useVersionText(status)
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

	// Only what changed is swapped, and the music plays on: nobody to warn about
	const live = upgrade.withoutRestart === true

	async function act(action: "applyUpdate" | "restart", promisedLive = false) {
		const result = await updateAction(action, promisedLive)
		if (result === "applied") {
			notify.success(t("overview.updated"), {
				description: t("overview.updatedLive"),
				icon: <CircleArrowUp />,
			})
		} else if (result === "needs-restart") {
			notify.error(t("overview.refused"), { description: t("overview.needsRestart") })
		} else if (result === "ok") {
			notify.success(t(action === "applyUpdate" ? "overview.updating" : "overview.restarting"), {
				description: t("overview.backSoon"),
				icon: action === "applyUpdate" ? <CircleArrowUp /> : <RotateCw />,
			})
		} else if (result === "failed" || result === "unanswered") {
			notify.error(t("overview.refused"), {
				description: t("toast.refused"),
				action: result === "failed" ? retry(t, () => void act(action, promisedLive)) : undefined,
			})
		} else {
			notify.error(t("overview.refused"), {
				description: t(result === "nothing-staged" ? "overview.nothingStaged" : "overview.notSupervised"),
			})
		}
		onChanged()
	}

	return (
		<Card title={t("overview.update")} action={<Pill tone={state.tone}>{state.text}</Pill>}>
			<dl>
				<Row label={t("overview.running")}>
					{version(bot.version.sha)}
					{bot.version.appliedAt && (
						<span className="text-zinc-500"> · {t("overview.since", { when: formatScheduleDate(Date.parse(bot.version.appliedAt), t.lang) })}</span>
					)}
				</Row>
				{!pending && behind > 0 && latest && (
					<Row label={t("pipeline.newestBuild")}>
						{latest.sha ? version(latest.sha) : latest.tag}
					</Row>
				)}
				{pending && (
					<Row label={t("overview.staged")}>
						{version(pending.sha)}
					</Row>
				)}
				{upgrade.staging && (
					<Row label={t("overview.building")}>
						{version(upgrade.staging.sha)}
						<span className="text-zinc-500"> · {t("overview.started", { when: formatScheduleDate(Date.parse(upgrade.staging.startedAt), t.lang) })}</span>
					</Row>
				)}
				{upgrade.nativeStaged && (
					<Row label={t("overview.voiceStaged")}>
						{version(upgrade.nativeStaged.sha)}
					</Row>
				)}
				{upgrade.serversOnOldVoiceBuild > 0 && (
					<Row label={t("overview.movingVoice")}>
						{t("overview.serversLeft", { servers: t.plural("common.servers", upgrade.serversOnOldVoiceBuild) })}
					</Row>
				)}
				{bot.version.previous && (
					<Row label={t("overview.rollbackTo")}>
						{version(bot.version.previous)}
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
						sha: version(handPulled.sha),
						built: handPulled.builtFrom ? version(handPulled.builtFrom) : t("overview.unknownCommit"),
					})}
				</p>
			)}
			{!pending && !upgrade.staging && behind > 0 && !handPulled && bot.supervised && upgrade.failed?.sha !== latest?.sha ? (
				<p className="mt-3 text-xs text-zinc-500">{t("overview.behindNotStaged")}</p>
			) : null}
			{upgrade.failed && (
				<div className="mt-3">
					<Pill tone="critical" className="max-w-full shrink whitespace-normal [&>svg]:shrink-0">
						{t("overview.buildFailed", { sha: version(upgrade.failed.sha), step: upgrade.failed.step })}
					</Pill>
				</div>
			)}

			<div className="mt-4 flex flex-wrap gap-2">
				<ConfirmButton
					label={t("overview.applyNow")}
					disabled={!pending || !bot.supervised}
					title={t("overview.applyTitle", { sha: version(pending?.sha) })}
					body={live ? t("overview.applyLiveBody") : `${t("overview.applyBody")} ${cutsOff}`}
					onConfirm={() => act("applyUpdate", live)}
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

// The bot's bounds, in minutes: a week ahead, and four hours long
const MOST_AHEAD = 10_080
const LONGEST = 240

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
	const [inMinutes, setInMinutes] = useState(30)
	const [minutes, setMinutes] = useState(15)
	const [reason, setReason] = useState("")
	const [busy, setBusy] = useState(false)

	async function schedule() {
		// Nothing was planned that this one takes the place of, so it can be taken back
		const first = !maintenance.oneOff
		setBusy(true)
		const result = await scheduleMaintenance({
			inMinutes,
			minutes,
			reason: reason.trim() || undefined,
		})
		setBusy(false)
		if (result === "ok") {
			notify.success(t("overview.mxScheduled"), {
				description: t("overview.mxScheduledHint"),
				icon: <CalendarClock />,
				action: first ? undo(t, () => void cancel()) : undefined,
			})
		} else if (result === "not-supervised") {
			notify.error(t("overview.mxFailed"), { description: t("overview.mxNeedsSupervisor") })
		} else {
			notify.error(t("overview.mxFailed"), { description: t("toast.refused"), action: retry(t, () => void schedule()) })
		}
		if (result === "ok") setReason("")
		onChanged()
	}

	async function cancel() {
		if (await cancelMaintenance()) {
			notify.success(t("overview.mxCancelled"), { description: t("overview.mxCancelledHint"), icon: <CalendarX2 /> })
		} else notify.info(t("overview.mxNothing"), { description: t("overview.mxNothingHint") })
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

			<form
				onSubmit={event => {
					event.preventDefault()
					void schedule()
				}}
				className="mt-4 grid grid-cols-2 gap-3 border-t border-ink/10 pt-4"
			>
				{/* One under the other where the card is too narrow for both */}
				<div className="col-span-2 flex flex-wrap justify-around gap-3">
					<Dial
						size={148}
						label={t("overview.startIn")}
						// Once round is an hour
						turn={60}
						min={0}
						max={MOST_AHEAD}
						value={inMinutes}
						onChange={setInMinutes}
						format={n => formatUptime(n * 60_000, t)}
					/>
					<Dial
						size={148}
						label={t("overview.offlineFor")}
						turn={60}
						min={1}
						max={LONGEST}
						value={minutes}
						onChange={setMinutes}
						format={n => formatUptime(n * 60_000, t)}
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
					<Button type="submit" size="sm" disabled={busy || !maintenance.available}>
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
	const version = useVersionText(status)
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
					{voice.problem ? (
						<span className="text-amber-300">
							{t(voice.problem === "missing" ? "overview.voiceMissing" : "overview.voiceFailing")}
						</span>
					) : (
						t(voice.sidecarRunning ? "overview.voiceRunning" : "overview.voiceStopped")
					)}
				</Row>
				<Row label={t("overview.voiceSessions")}>{voice.voiceSessions}</Row>
				{bot.version.nativeSha && (
					<Row label={t("overview.voiceBuild")}>{version(bot.version.nativeSha)}</Row>
				)}
			</dl>
			{cache.bytes !== null && (
				<div className="mt-4">
					{cache.maxBytes ? (
						<Progress
							meter
							value={cache.bytes}
							max={cache.maxBytes}
							label={t("overview.songCache")}
							detail={t("overview.usedOf", { used: formatBytes(cache.bytes), max: formatBytes(cache.maxBytes) })}
						/>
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
	const columns = useMemo(() => serverColumns(t), [t])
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
				<Empty small icon={<Server />} title={t("overview.noServers")} />
			) : (
				<DataTable
					rows={shown}
					columns={columns}
					item={s => <ServerItem server={s} />}
					rowKey={s => s.id}
					searchLabel={t("overview.searchServers")}
					searchPlaceholder={t("overview.searchServers")}
					emptyMessage={t("overview.noServerFound")}
				/>
			)}
		</Card>
	)
}

/** A server where the table has no room for its columns */
function ServerItem({ server: s }: { server: ServerStatus }) {
	const t = useT()
	const state = serverState(t, s)
	return (
		<>
			<div className="flex items-center gap-3">
				<Avatar src={s.iconUrl} name={s.name} square />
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
					{s.nowPlaying ? <SongLink url={s.nowPlayingUrl}>{s.nowPlaying}</SongLink> : t("overview.nothingPlayingShort")}
					{s.queued > 0 && ` · ${t("player.queuedCount", { count: s.queued })}`}
				</p>
			)}
			<ServerFlags server={s} />
		</>
	)
}

const serverColumns = (t: T): DataColumn<ServerStatus>[] => [
	{
		id: "server",
		header: t("overview.colServer"),
		text: s => s.name,
		cell: s => (
			<div className="flex items-center gap-3">
				<Avatar src={s.iconUrl} name={s.name} square />
				<div className="min-w-0">
					<p className="max-w-48 truncate font-medium">{s.name}</p>
					<p className="text-xs text-zinc-500">{t("overview.members", { count: s.members ?? "?" })}</p>
				</div>
			</div>
		),
	},
	{
		id: "voice",
		header: t("overview.colVoice"),
		text: s => s.voiceChannel ?? "",
		cell: s => <p className="max-w-40 truncate text-zinc-300">{s.voiceChannel ?? "—"}</p>,
	},
	{
		id: "listeners",
		header: t("overview.colListeners"),
		className: "text-right tabular-nums",
		cell: s => (s.listeners === null || s.listeners === undefined ? "—" : <NumberDisplay value={s.listeners} />),
		sort: s => s.listeners,
	},
	{
		id: "playing",
		header: t("overview.colNowPlaying"),
		text: s => s.nowPlaying ?? "",
		cell: s => <p className="max-w-64 truncate text-zinc-300">{s.nowPlaying ? <SongLink url={s.nowPlayingUrl}>{s.nowPlaying}</SongLink> : "—"}</p>,
	},
	{
		id: "queued",
		header: t("overview.colQueued"),
		className: "text-right tabular-nums",
		cell: s => <NumberDisplay value={s.queued} />,
		sort: s => s.queued,
	},
	{
		id: "state",
		header: t("overview.colState"),
		sort: s => serverState(t, s).text,
		cell: s => {
			const state = serverState(t, s)
			return (
				<div className="flex flex-wrap items-center gap-1.5">
					<Pill tone={state.tone}>{state.text}</Pill>
					<ServerFlags server={s} inline />
				</div>
			)
		},
	},
]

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
	const version = useVersionText(status)

	if (isLoading && !status && !error) return <OverviewSkeleton showHelpers={showHelpers} />

	if (error instanceof StatusUnsupported) {
		return (
			<Notice tone="warning" className="mx-auto max-w-3xl">
				{t("overview.tooOldBefore")}<code>/api/admin/status</code>{t("overview.tooOldAfter")}
			</Notice>
		)
	}

	if (!status) {
		return (
			<Notice tone="critical" className="mx-auto max-w-3xl">
				{t("overview.unreachableLong")}
			</Notice>
		)
	}

	// The status comes in every few seconds, so the time it was made is close enough to now
	const now = Date.parse(status.generatedAt)
	const { activity, bot, logs } = status
	const refresh = () => void mutate()

	return (
		<div className="mx-auto max-w-7xl space-y-4 pb-8 sm:space-y-6">
			{/* Who and how */}
			<div className="flex flex-wrap items-center gap-3 border-b border-ink/10 pb-4 sm:pb-6">
				<Avatar src={bot.avatarUrl} name={bot.tag ?? "Amhra"} size="lg" square />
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
					<Button variant="ghost" size="sm" className="amhra-icon-button" onClick={refresh} aria-label={t("common.refresh")}>
						<RefreshCw aria-hidden className="h-4 w-4" />
					</Button>
				</div>
			</div>

			{/* Headline numbers */}
			<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
				<Stat label={t("overview.statPlaying")} note={t("overview.statInVoice", { servers: t.plural("common.servers", activity.inVoice) })}>{activity.playing}</Stat>
				<Stat label={t("overview.colListeners")} note={t("overview.statListenersSub")}>{activity.listeners}</Stat>
				<Stat label={t("overview.statServers")} note={activity.scheduled ? t("overview.statScheduledSub", { count: activity.scheduled }) : t("overview.statServersSub")}>{activity.servers}</Stat>
				<Stat label={t("overview.statQueued")} note={t("overview.statQueuedSub")}>{activity.queued}</Stat>
				<Stat label={t("overview.statUptime")} note={t("overview.version", { sha: version(bot.version.sha) })}>{formatUptime(bot.uptimeMs, t)}</Stat>
				<Stat label={t("overview.statErrors")} note={t.plural("overview.warnings", logs.warnings24h)}>{logs.errors24h}</Stat>
			</div>

			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 sm:gap-6">
				<UpdateCard status={status} onChanged={refresh} />
				<MaintenanceCard status={status} now={now} onChanged={refresh} />
				<SystemCard status={status} />
			</div>

			<ServersCard servers={status.servers} />

			{/* The bot's helper, proxy and cache routes need the Operate flag */}
			{showHelpers && <HelpersCard />}
			{showHelpers && <ProxiesCard />}
			{showHelpers && <CacheCard />}
		</div>
	)
}
