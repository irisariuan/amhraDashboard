"use client"

import { createContext, useContext, useMemo, useState } from "react"
import { UpdateIcon } from "@radix-ui/react-icons"
import { ExternalLinkIcon } from "@/components/shared/icons"
import { PackageSearch } from "lucide-react"
import { notify, retry } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { PipelineSkeleton } from "./skeletons"
import { usePipeline } from "@/hooks/use-pipeline"
import {
	type CiRun,
	type DeployEvent,
	type DeployEventKind,
	type LastCheck,
	type Pipeline,
	PipelineUnsupported,
	type Release,
	type RepoPipeline,
	checkForRelease,
} from "@/lib/api/pipeline"
import { formatAgo, formatScheduleDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Card } from "@/components/ui/card"
import { DataTable, type DataColumn } from "@/components/ui/data-table"
import { Pill, type Tone } from "@/components/ui/pill"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { Row } from "./overview-view"
import { type Builds, knownBuilds, shortSha, versionText } from "@/lib/version"
import { Notice } from "@/components/ui/notice"

/**
 * The admin CI/CD page: what CI did lately in both repositories, which
 * release each part runs against the newest one, and what the deploy on the
 * bot's host did (staged, applied, rolled back). One call,
 * GET /api/admin/pipeline, refreshed every 30 seconds.
 *
 * Applying an update stays on the Overview's Update card; the only action
 * here, "Check now", just looks for a release, which never touches the bot.
 */

/** The commit this dashboard was built from (next.config.mjs). */
const DASHBOARD_SHA = process.env.NEXT_PUBLIC_BUILD_SHA || null

const REPO_LABEL: Record<RepoPipeline["key"], MessageKey> = {
	bot: "pipeline.bot",
	dashboard: "pipeline.dashboard",
}

/** The releases the page knows, so every version on it can show its build. */
const BuildsContext = createContext<Builds>({})

/** A version's text, for a sentence. */
function usePageVersionText() {
	const builds = useContext(BuildsContext)
	return (sha: string | null | undefined) => versionText(sha, builds)
}

/** A version, its build and commit linked to GitHub when the repository is known. */
function Version({ sha, repo, ...known }: { sha: string | null | undefined; repo?: RepoPipeline; tag?: string }) {
	const t = useT()
	const builds = useContext(BuildsContext)
	if (!sha) return <span className="text-zinc-500">{t("common.unknown")}</span>
	const tag = known.tag ?? builds[sha]
	if (!repo) return versionText(sha, builds)
	const commit = (
		<a href={`${repo.url}/commit/${sha}`} target="_blank" rel="noreferrer" className="hover:underline">
			{shortSha(sha)}
		</a>
	)
	if (!tag) return commit
	return (
		<>
			<a href={`${repo.url}/releases/tag/${tag}`} target="_blank" rel="noreferrer" className="hover:underline">
				{tag}
			</a>{" "}
			({commit})
		</>
	)
}

/** A release as a version. One GitHub gives no commit for shows its tag. */
function ReleaseVersion({ release, repo }: { release: Release; repo?: RepoPipeline }) {
	if (release.sha) return <Version sha={release.sha} tag={release.tag} repo={repo} />
	return (
		<a href={release.url} target="_blank" rel="noreferrer" className="hover:underline">
			{release.tag}
		</a>
	)
}

/** How far a version is behind the newest build, as a pill. */
function versionState(t: T, behind: number | null, latest: Release | null, sha: string | null): { tone: Tone; text: string } {
	if (!latest) return { tone: "neutral", text: t("pipeline.noReleases") }
	if (!sha) return { tone: "neutral", text: t("pipeline.versionUnknown") }
	if (behind === 0) return { tone: "good", text: t("pipeline.newest") }
	if (behind === null) return { tone: "neutral", text: t("pipeline.notRelease") }
	return { tone: "warning", text: t.plural("pipeline.behind", behind) }
}

/** Where `sha` sits among the releases read, the same way the bot counts it. */
function behindOf(sha: string | null, releases: Release[]): number | null {
	if (!sha) return null
	const builds = releases.filter((r) => /^build-\d+$/.test(r.tag))
	const i = builds.findIndex((r) => r.sha === sha)
	return i === -1 ? null : i
}

const CHECK_TEXT: Record<LastCheck["outcome"], MessageKey> = {
	none: "pipeline.check.none",
	running: "pipeline.check.running",
	staged: "pipeline.check.staged",
	failed: "pipeline.check.failed",
	built: "pipeline.check.built",
	unreachable: "pipeline.check.unreachable",
}

function checkText(t: T, outcome: LastCheck["outcome"]) {
	return outcome in CHECK_TEXT ? t(CHECK_TEXT[outcome]) : outcome
}

function BotCard({ pipeline, onChecked }: { pipeline: Pipeline; onChecked: (p: Pipeline) => void }) {
	const t = useT()
	const version = usePageVersionText()
	const { deploy } = pipeline
	const repo = pipeline.repos.find((r) => r.key === "bot")
	const [checking, setChecking] = useState(false)
	const state = deploy.staging
		? ({ tone: "neutral", text: t("overview.stateBuilding") } as const)
		: deploy.pending
			? ({ tone: "neutral", text: t("pipeline.updateStaged") } as const)
			: versionState(t, deploy.behind, deploy.latest, deploy.running.sha)

	async function check() {
		setChecking(true)
		try {
			const result = await checkForRelease()
			if (result.ok) {
				onChecked(result.pipeline)
				notify.success(t("pipeline.asked"), { description: t("pipeline.askedHint"), icon: <PackageSearch /> })
			} else {
				notify.error(t("pipeline.checkFailed"), {
					description: t(result.reason === "not-supervised" ? "pipeline.noSupervisorCheck" : "toast.refused"),
				})
			}
		} catch {
			notify.error(t("pipeline.checkFailed"), { description: t("pipeline.unreachable"), action: retry(t, () => void check()) })
		} finally {
			setChecking(false)
		}
	}

	return (
		<Card title={t("pipeline.bot")} action={<Pill tone={state.tone}>{state.text}</Pill>}>
			<dl>
				<Row label={t("overview.running")}>
					<Version sha={deploy.running.sha} repo={repo} />
					{deploy.running.appliedAt && (
						<span className="text-zinc-500"> · {t("overview.since", { when: formatScheduleDate(Date.parse(deploy.running.appliedAt), t.lang) })}</span>
					)}
				</Row>
				<Row label={t("pipeline.newestBuild")}>
					{deploy.latest ? (
						<ReleaseVersion release={deploy.latest} repo={repo} />
					) : (
						<span className="text-zinc-500">{repo?.error ? t("pipeline.githubUnreachable") : t("common.none")}</span>
					)}
				</Row>
				{deploy.staging && (
					<Row label={t("overview.building")}>
						<Version sha={deploy.staging.sha} repo={repo} />
						<span className="text-zinc-500"> · {t("overview.started", { when: formatAgo(deploy.staging.startedAt, t) })}</span>
					</Row>
				)}
				{deploy.pending && (
					<Row label={t("overview.staged")}>
						<Version sha={deploy.pending.sha} repo={repo} />
					</Row>
				)}
				{deploy.nativeStaged && (
					<Row label={t("overview.voiceStaged")}>
						<Version sha={deploy.nativeStaged.sha} repo={repo} />
					</Row>
				)}
				{deploy.running.nativeSha && (
					<Row label={t("overview.voiceEngine")}>
						<Version sha={deploy.running.nativeSha} repo={repo} />
					</Row>
				)}
				<Row label={t("pipeline.lastCheck")}>
					{deploy.lastCheck ? (
						<span title={deploy.lastCheck.error}>
							{formatAgo(deploy.lastCheck.at, t)}
							<span className="text-zinc-500">
								{" "}
								·{" "}
								{deploy.lastCheck.outcome === "running" && deploy.running.handPulled && deploy.behind !== 0
									? t("pipeline.check.inSource")
									: checkText(t, deploy.lastCheck.outcome)}
							</span>
						</span>
					) : (
						<span className="text-zinc-500">{deploy.supervised ? t("pipeline.notRecorded") : t("pipeline.noSupervisor")}</span>
					)}
				</Row>
				<Row label={t("overview.autoUpdates")}>
					{deploy.autoUpgrade ? t("common.on") : deploy.supervised ? t("overview.offInSettings") : t("overview.offNoSupervisor")}
				</Row>
			</dl>

			{deploy.failed && (
				<div className="mt-3">
					<Pill tone="critical" className="max-w-full shrink whitespace-normal [&>svg]:shrink-0">
						{t("overview.buildFailed", { sha: version(deploy.failed.sha), step: deploy.failed.step })}
					</Pill>
				</div>
			)}
			{deploy.running.handPulled && (
				<p className="mt-3 text-xs text-amber-200">
					{t("overview.handPulledNote", {
						sha: version(deploy.running.handPulled.sha),
						built: deploy.running.handPulled.builtFrom
							? version(deploy.running.handPulled.builtFrom)
							: t("overview.unknownCommit"),
					})}
				</p>
			)}
			{deploy.checkRequested?.stuck && (
				<p className="mt-3 text-xs text-amber-200">
					{t("pipeline.checkStuck", { when: formatAgo(deploy.checkRequested.at, t) })}
				</p>
			)}

			<div className="mt-4 flex flex-wrap items-center gap-2">
				<Button size="sm" variant="outline" onClick={check} disabled={!deploy.supervised} loading={checking} icon={<UpdateIcon />}>
					{t("pipeline.checkNow")}
				</Button>
				<span className="text-xs text-zinc-500">
					{t("pipeline.checkHint")}
				</span>
			</div>
		</Card>
	)
}

function DashboardCard({ pipeline, repo }: { pipeline: Pipeline; repo: RepoPipeline | undefined }) {
	const t = useT()
	const version = usePageVersionText()
	const deploy = pipeline.dashboardDeploy
	const managed = deploy?.managed ?? false
	const latest = repo?.latest ?? null
	// The supervisor's record when it runs the dashboard; else what this page was built from.
	const sha = (managed && deploy?.running.sha) || DASHBOARD_SHA
	const state = deploy?.staging
		? ({ tone: "neutral", text: t("overview.stateBuilding") } as const)
		: versionState(t, behindOf(sha, repo?.releases ?? []), latest, sha)
	return (
		<Card title={t("pipeline.dashboard")} action={<Pill tone={state.tone}>{state.text}</Pill>}>
			<dl>
				<Row label={t("overview.running")}>
					<Version sha={sha} repo={repo} />
					{managed && deploy?.running.appliedAt && (
						<span className="text-zinc-500"> · {t("overview.since", { when: formatScheduleDate(Date.parse(deploy.running.appliedAt), t.lang) })}</span>
					)}
				</Row>
				<Row label={t("pipeline.newestBuild")}>
					{latest ? (
						<ReleaseVersion release={latest} repo={repo} />
					) : (
						<span className="text-zinc-500">{repo?.error ? t("pipeline.githubUnreachable") : t("common.none")}</span>
					)}
				</Row>
				{deploy?.staging && (
					<Row label={t("overview.building")}>
						<Version sha={deploy.staging.sha} repo={repo} />
						<span className="text-zinc-500"> · {t("overview.started", { when: formatAgo(deploy.staging.startedAt, t) })}</span>
					</Row>
				)}
				{managed && (
					<Row label={t("pipeline.lastCheck")}>
						{deploy?.lastCheck ? (
							<span title={deploy.lastCheck.error}>
								{formatAgo(deploy.lastCheck.at, t)}
								<span className="text-zinc-500"> · {checkText(t, deploy.lastCheck.outcome)}</span>
							</span>
						) : (
							<span className="text-zinc-500">{t("pipeline.notRecorded")}</span>
						)}
					</Row>
				)}
				{managed && deploy?.running.previous && (
					<Row label={t("overview.rollbackTo")}>
						<Version sha={deploy.running.previous} repo={repo} />
					</Row>
				)}
				<Row label={t("pipeline.updates")}>{managed ? t("pipeline.automatic") : t("pipeline.byHand")}</Row>
			</dl>
			{deploy?.failed && (
				<div className="mt-3">
					<Pill tone="critical" className="max-w-full shrink whitespace-normal [&>svg]:shrink-0">
						{t("overview.buildFailed", { sha: version(deploy.failed.sha), step: deploy.failed.step })}
					</Pill>
				</div>
			)}
			<p className="mt-3 text-xs text-zinc-500">
				{managed
					? t("pipeline.dashManaged")
					: t("pipeline.dashManual")}
			</p>
		</Card>
	)
}

/** A CI run's state, as a pill with a word: never colour alone. */
function runState(t: T, run: CiRun): { tone: Tone; text: string } {
	if (run.status !== "completed") {
		return { tone: "neutral", text: run.status === "queued" ? t("pipeline.run.queued") : t("pipeline.run.running") }
	}
	switch (run.conclusion) {
		case "success":
			return { tone: "good", text: t("pipeline.run.passed") }
		case "failure":
		case "timed_out":
		case "startup_failure":
			return { tone: "critical", text: t("pipeline.run.failed") }
		case "cancelled":
			return { tone: "neutral", text: t("pipeline.run.cancelled") }
		case "skipped":
			return { tone: "neutral", text: t("pipeline.run.skipped") }
		default:
			return { tone: "warning", text: run.conclusion ?? t("common.unknown") }
	}
}

interface RunRow {
	run: CiRun
	repo: RepoPipeline
}

function runBranch(t: T, run: CiRun) {
	if (run.branch === "main") return "main"
	return run.event === "pull_request" ? t("pipeline.pullRequest") : (run.branch ?? run.event)
}

function RunLink({ run }: { run: CiRun }) {
	return (
		<a href={run.url} target="_blank" rel="noreferrer" className="text-zinc-100 [overflow-wrap:anywhere] hover:underline">
			{run.title || run.workflow}
		</a>
	)
}

/** Which of the two repositories a row is about */
function Part({ children }: { children: string }) {
	return <span className="whitespace-nowrap rounded bg-ink/5 px-1.5 py-0.5 text-xs text-zinc-300">{children}</span>
}

function Ago({ at }: { at: string }) {
	const t = useT()
	return (
		<span className="whitespace-nowrap text-xs tabular-nums text-zinc-500" title={formatScheduleDate(Date.parse(at), t.lang)}>
			{formatAgo(at, t)}
		</span>
	)
}

/** The values found in the rows, as the choices of a column's filter */
function choicesOf<Row>(label: string, rows: Row[], value: (row: Row) => string) {
	const options = [...new Set(rows.map(value))].map((found) => ({ value: found, label: found }))
	return options.length > 1 ? { label, value, options } : undefined
}

function runColumns(t: T, runs: RunRow[]): DataColumn<RunRow>[] {
	const result = (row: RunRow) => runState(t, row.run).text
	const part = (row: RunRow) => t(REPO_LABEL[row.repo.key])
	return [
		{
			id: "result",
			header: t("table.colResult"),
			choices: choicesOf(t("table.colResult"), runs, result),
			cell: ({ run }) => {
				const state = runState(t, run)
				return <Pill tone={state.tone}>{state.text}</Pill>
			},
		},
		{ id: "change", header: t("table.colChange"), className: "w-full", cell: ({ run }) => <RunLink run={run} />, text: ({ run }) => run.title || run.workflow },
		{
			id: "part",
			header: t("table.colPart"),
			choices: choicesOf(t("table.colPart"), runs, part),
			cell: (row) => <Part>{part(row)}</Part>,
		},
		{
			id: "branch",
			header: t("table.colBranch"),
			cell: ({ run }) => (
				<span className="block max-w-40 truncate text-xs text-zinc-400" title={run.branch ?? undefined}>
					{runBranch(t, run)}
				</span>
			),
			sort: ({ run }) => runBranch(t, run),
		},
		{ id: "started", header: t("table.colStarted"), cell: ({ run }) => <Ago at={run.startedAt} />, sort: ({ run }) => Date.parse(run.startedAt) },
	]
}

function RunItem({ run, repo }: RunRow) {
	const t = useT()
	const state = runState(t, run)
	return (
		<div className="space-y-1.5">
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
				<Pill tone={state.tone}>{state.text}</Pill>
				<Part>{t(REPO_LABEL[repo.key])}</Part>
				<span className="max-w-32 truncate" title={run.branch ?? undefined}>{runBranch(t, run)}</span>
				<span className="ml-auto"><Ago at={run.startedAt} /></span>
			</div>
			<p><RunLink run={run} /></p>
		</div>
	)
}

function RunsCard({ repos }: { repos: RepoPipeline[] }) {
	const t = useT()
	const runs = useMemo(
		() =>
			repos
				.flatMap((repo) => repo.runs.map((run) => ({ run, repo })))
				.sort((a, b) => Date.parse(b.run.startedAt) - Date.parse(a.run.startedAt)),
		[repos],
	)
	const columns = useMemo(() => runColumns(t, runs), [t, runs])
	return (
		<Card title={t("pipeline.recentRuns")} className="md:col-span-2">
			{repos.map(
				(repo) =>
					repo.error && (
						<p key={repo.key} className="mb-3 text-sm text-amber-200">
							{t(REPO_LABEL[repo.key])}: {repo.error}
						</p>
					),
			)}
			{runs.length === 0 ? (
				<p className="text-sm text-zinc-500">{t("pipeline.noRuns")}</p>
			) : (
				<DataTable
					rows={runs}
					columns={columns}
					item={(row) => <RunItem {...row} />}
					rowKey={(row) => `${row.repo.key}-${row.run.id}`}
				/>
			)}
		</Card>
	)
}

function ReleasesCard({ repo, runningSha }: { repo: RepoPipeline; runningSha: string | null }) {
	const t = useT()
	const builds = repo.releases
	const columns: DataColumn<Release>[] = [
		{
			id: "build",
			header: t("table.colBuild"),
			className: "w-full",
			cell: (release) => (
				<span className="flex flex-wrap items-center gap-2 text-zinc-100">
					<span>
						<ReleaseVersion release={release} repo={repo} />
					</span>
					{release.sha && release.sha === runningSha && <Pill tone="good">{t("overview.running")}</Pill>}
				</span>
			),
			text: (release) =>
				[release.tag, release.sha && `(${shortSha(release.sha)})`, release.sha && release.sha === runningSha && t("overview.running")].filter(Boolean).join(" "),
		},
		{
			id: "published",
			header: t("table.colPublished"),
			cell: (release) => (release.publishedAt ? <Ago at={release.publishedAt} /> : "—"),
			sort: (release) => release.publishedAt && Date.parse(release.publishedAt),
		},
	]
	return (
		<Card
			title={t("pipeline.releases", { repo: t(REPO_LABEL[repo.key]) })}
			action={
				<a
					href={`${repo.url}/releases`}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-ink"
				>
					{t("pipeline.all")} <ExternalLinkIcon />
				</a>
			}
		>
			{builds.length === 0 ? (
				<p className="text-sm text-zinc-500">{repo.error ? t("pipeline.githubUnreachable") : t("pipeline.noReleases")}</p>
			) : (
				<DataTable rows={builds} columns={columns} rowKey={(release) => release.tag} pageSizes={[5, 10, 25]} />
			)}
		</Card>
	)
}

const EVENT: Record<DeployEventKind, { tone: Tone; text: MessageKey }> = {
	staged: { tone: "neutral", text: "overview.staged" },
	"stage-failed": { tone: "critical", text: "pipeline.event.stageFailed" },
	applied: { tone: "good", text: "pipeline.event.applied" },
	"apply-failed": { tone: "critical", text: "pipeline.event.applyFailed" },
	"rolled-back": { tone: "warning", text: "pipeline.event.rolledBack" },
	"rollback-failed": { tone: "critical", text: "pipeline.event.rollbackFailed" },
	restarted: { tone: "neutral", text: "pipeline.event.restarted" },
	"native-switched": { tone: "good", text: "pipeline.event.nativeSwitched" },
	"native-reverted": { tone: "warning", text: "pipeline.event.nativeReverted" },
	"native-refused": { tone: "warning", text: "pipeline.event.nativeRefused" },
}

function describe(t: T, event: DeployEvent, repo: RepoPipeline | undefined) {
	const sha = <Version sha={event.sha} repo={repo} />
	const from = event.from ? <Version sha={event.from} repo={repo} /> : null
	switch (event.kind) {
		case "applied":
		case "native-switched":
			return from ? <>{from} → {sha}</> : sha
		case "rolled-back":
		case "native-reverted":
			return from ? <>{from} → {t("pipeline.backTo")} {sha}</> : sha
		default:
			return sha
	}
}

/** A deploy event, with what its cells show worked out */
interface EventRow {
	event: DeployEvent
	id: string
	look: { tone: Tone; text: string }
	part: string
	repo: RepoPipeline | undefined
}

function EventVersion({ event, repo }: EventRow) {
	const t = useT()
	return (
		<span className="text-zinc-100">
			{describe(t, event, repo)}
			{event.step && <span className="text-zinc-500"> · {t("pipeline.atStep", { step: event.step })}</span>}
		</span>
	)
}

/** What `EventVersion` says, to search in */
const eventWords = (t: T, { from, sha, step }: DeployEvent, builds: Builds) =>
	[from && versionText(from, builds), sha ? versionText(sha, builds) : t("common.unknown"), step && t("pipeline.atStep", { step })].filter(Boolean).join(" ")

function eventDetails(event: DeployEvent) {
	return [event.subject, event.detail].filter(Boolean).join(" · ")
}

function eventColumns(t: T, rows: EventRow[], builds: Builds): DataColumn<EventRow>[] {
	return [
		{ id: "time", header: t("logs.colTime"), cell: (row) => <Ago at={row.event.at} />, sort: (row) => Date.parse(row.event.at) },
		{
			id: "part",
			header: t("table.colPart"),
			choices: choicesOf(t("table.colPart"), rows, (row) => row.part),
			cell: (row) => <Part>{row.part}</Part>,
		},
		{
			id: "event",
			header: t("table.colEvent"),
			choices: choicesOf(t("table.colEvent"), rows, (row) => row.look.text),
			cell: (row) => <Pill tone={row.look.tone}>{row.look.text}</Pill>,
		},
		{ id: "version", header: t("table.colVersion"), className: "@5xl:whitespace-nowrap", cell: (row) => <div className="min-w-44"><EventVersion {...row} /></div>, text: (row) => eventWords(t, row.event, builds) },
		{
			id: "details",
			header: t("table.colDetails"),
			className: "w-full",
			cell: (row) => (
				<p className="line-clamp-2 min-w-40 text-xs text-zinc-500 [overflow-wrap:anywhere]" title={eventDetails(row.event)}>
					{eventDetails(row.event) || "—"}
				</p>
			),
		},
	]
}

function EventItem(row: EventRow) {
	const details = eventDetails(row.event)
	return (
		<div className="space-y-1.5">
			<div className="flex flex-wrap items-center gap-2">
				<Part>{row.part}</Part>
				<Pill tone={row.look.tone}>{row.look.text}</Pill>
				<span className="ml-auto"><Ago at={row.event.at} /></span>
			</div>
			<p><EventVersion {...row} /></p>
			{details && <p className="truncate text-xs text-zinc-500" title={details}>{details}</p>}
		</div>
	)
}

function HistoryCard({ pipeline }: { pipeline: Pipeline }) {
	const t = useT()
	const { repos } = pipeline
	const { history } = pipeline.deploy
	const rows = useMemo(
		() =>
			history.map((event): EventRow => {
				const known = EVENT[event.kind]
				const part = event.part ?? "bot"
				return {
					event,
					id: `${event.at}-${part}-${event.kind}-${event.sha ?? ""}`,
					look: known ? { tone: known.tone, text: t(known.text) } : { tone: "neutral", text: event.kind },
					part: t(REPO_LABEL[part]),
					repo: repos.find((repo) => repo.key === part),
				}
			}),
		[history, repos, t],
	)
	const builds = useContext(BuildsContext)
	const columns = useMemo(() => eventColumns(t, rows, builds), [t, rows, builds])
	return (
		<Card title={t("pipeline.history")} className="md:col-span-2">
			{history.length === 0 ? (
				<p className="text-sm text-zinc-500">
					{pipeline.deploy.supervised
						? t("pipeline.historyEmpty")
						: t("pipeline.historyNoSupervisor")}
				</p>
			) : (
				<DataTable rows={rows} columns={columns} item={(row) => <EventItem {...row} />} rowKey={(row) => row.id} />
			)}
		</Card>
	)
}

export function PipelineView() {
	const t = useT()
	const { data, error, isLoading, mutate } = usePipeline()

	if (error instanceof PipelineUnsupported) {
		return (
			<Notice tone="warning" className="mx-auto max-w-3xl">
				{t("overview.tooOldBefore")}<code>/api/admin/pipeline</code>{t("pipeline.tooOldAfter")}
			</Notice>
		)
	}
	if (isLoading || !data) {
		if (!error) return <PipelineSkeleton />
		return (
			<Notice tone="critical" className="mx-auto max-w-7xl">
				{t("pipeline.unreachable")}
			</Notice>
		)
	}

	const bot = data.repos.find((r) => r.key === "bot")
	const dashboard = data.repos.find((r) => r.key === "dashboard")
	return (
		<BuildsContext.Provider value={knownBuilds(data)}>
			<div className="mx-auto max-w-7xl space-y-4 pb-8 sm:space-y-6">
				<div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink/10 pb-4 sm:pb-6">
					<div className="min-w-0">
						<p className="text-sm font-medium text-violet-300">{t("overview.adminOnly")}</p>
						<h2 className="text-2xl font-bold tracking-tight sm:text-3xl">CI/CD</h2>
					</div>
					<p className="text-xs text-zinc-500">
						{t("pipeline.githubRead", { when: bot?.fetchedAt ? formatAgo(bot.fetchedAt, t) : t("pipeline.never") })}
						{!data.githubToken && ` · ${t("pipeline.noToken")}`}
					</p>
				</div>
				<div className="grid gap-4 md:grid-cols-2">
					<BotCard pipeline={data} onChecked={(p) => mutate(p, { revalidate: false })} />
					<DashboardCard pipeline={data} repo={dashboard} />
					<RunsCard repos={data.repos} />
					{bot && <ReleasesCard repo={bot} runningSha={data.deploy.running.sha} />}
					{dashboard && (
						<ReleasesCard
							repo={dashboard}
							runningSha={(data.dashboardDeploy?.managed && data.dashboardDeploy.running.sha) || DASHBOARD_SHA}
						/>
					)}
					<HistoryCard pipeline={data} />
				</div>
			</div>
		</BuildsContext.Provider>
	)
}
