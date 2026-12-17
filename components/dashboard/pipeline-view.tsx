"use client"

import { useState } from "react"
import { ExternalLinkIcon, UpdateIcon } from "@radix-ui/react-icons"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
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
import { Card, Pill, type Tone, plural } from "./overview-parts"
import { Row, short } from "./overview-view"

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

const REPO_LABEL: Record<RepoPipeline["key"], string> = {
	bot: "Bot",
	dashboard: "Dashboard",
}

function commitUrl(repo: RepoPipeline | undefined, sha: string) {
	return repo ? `${repo.url}/commit/${sha}` : null
}

/** A short commit, linked to GitHub when the repository is known. */
function Sha({ sha, repo }: { sha: string | null | undefined; repo?: RepoPipeline }) {
	if (!sha) return <span className="text-zinc-500">unknown</span>
	const url = commitUrl(repo, sha)
	const code = <code>{short(sha)}</code>
	return url ? (
		<a href={url} target="_blank" rel="noreferrer" className="hover:underline">
			{code}
		</a>
	) : (
		code
	)
}

/** How far a version is behind the newest build, as a pill. */
function versionState(behind: number | null, latest: Release | null, sha: string | null): { tone: Tone; text: string } {
	if (!latest) return { tone: "neutral", text: "No releases yet" }
	if (!sha) return { tone: "neutral", text: "Version unknown" }
	if (behind === 0) return { tone: "good", text: "On the newest build" }
	if (behind === null) return { tone: "neutral", text: "Not a release build" }
	return { tone: "warning", text: `${plural(behind, "build")} behind` }
}

/** Where `sha` sits among the releases read, the same way the bot counts it. */
function behindOf(sha: string | null, releases: Release[]): number | null {
	if (!sha) return null
	const builds = releases.filter((r) => /^build-\d+$/.test(r.tag))
	const i = builds.findIndex((r) => r.sha === sha)
	return i === -1 ? null : i
}

const CHECK_TEXT: Record<LastCheck["outcome"], string> = {
	none: "no release published yet",
	running: "the newest is already running",
	staged: "the newest is already staged",
	failed: "the newest failed here before",
	built: "staged a new release",
	unreachable: "could not reach GitHub",
}

function BotCard({ pipeline, onChecked }: { pipeline: Pipeline; onChecked: (p: Pipeline) => void }) {
	const { deploy } = pipeline
	const repo = pipeline.repos.find((r) => r.key === "bot")
	const [checking, setChecking] = useState(false)
	const state = deploy.staging
		? ({ tone: "neutral", text: "Building a new version" } as const)
		: deploy.pending
			? ({ tone: "neutral", text: "Update staged" } as const)
			: versionState(deploy.behind, deploy.latest, deploy.running.sha)

	async function check() {
		setChecking(true)
		try {
			const result = await checkForRelease()
			if (result.ok) {
				onChecked(result.pipeline)
				toast("Asked the supervisor to look for a release now")
			} else {
				toast(
					result.reason === "not-supervised"
						? "The bot is not running under its supervisor, so nothing would check."
						: "The bot refused the request",
				)
			}
		} catch {
			toast("Could not reach the bot")
		} finally {
			setChecking(false)
		}
	}

	return (
		<Card title="Bot" action={<Pill tone={state.tone}>{state.text}</Pill>}>
			<dl>
				<Row label="Running">
					<Sha sha={deploy.running.sha} repo={repo} />
					{deploy.running.appliedAt && (
						<span className="text-zinc-500"> · since {formatScheduleDate(Date.parse(deploy.running.appliedAt))}</span>
					)}
				</Row>
				<Row label="Newest build">
					{deploy.latest ? (
						<>
							<a href={deploy.latest.url} target="_blank" rel="noreferrer" className="hover:underline">
								{deploy.latest.tag}
							</a>
							{deploy.latest.sha && (
								<span className="text-zinc-500">
									{" "}
									· <Sha sha={deploy.latest.sha} repo={repo} />
								</span>
							)}
						</>
					) : (
						<span className="text-zinc-500">{repo?.error ? "GitHub unreachable" : "none"}</span>
					)}
				</Row>
				{deploy.staging && (
					<Row label="Building">
						<Sha sha={deploy.staging.sha} repo={repo} />
						<span className="text-zinc-500"> · started {formatAgo(deploy.staging.startedAt)}</span>
					</Row>
				)}
				{deploy.pending && (
					<Row label="Staged">
						<Sha sha={deploy.pending.sha} repo={repo} />
						{deploy.pending.tag && <span className="text-zinc-500"> · {deploy.pending.tag}</span>}
					</Row>
				)}
				{deploy.nativeStaged && (
					<Row label="Voice engine staged">
						<Sha sha={deploy.nativeStaged.sha} repo={repo} />
					</Row>
				)}
				{deploy.running.nativeSha && (
					<Row label="Voice engine">
						<Sha sha={deploy.running.nativeSha} repo={repo} />
					</Row>
				)}
				<Row label="Last check">
					{deploy.lastCheck ? (
						<span title={deploy.lastCheck.error}>
							{formatAgo(deploy.lastCheck.at)}
							<span className="text-zinc-500"> · {CHECK_TEXT[deploy.lastCheck.outcome] ?? deploy.lastCheck.outcome}</span>
						</span>
					) : (
						<span className="text-zinc-500">{deploy.supervised ? "not recorded yet" : "no supervisor"}</span>
					)}
				</Row>
				<Row label="Automatic updates">
					{deploy.autoUpgrade ? "On" : deploy.supervised ? "Off in settings" : "Off (no supervisor)"}
				</Row>
			</dl>

			{deploy.failed && (
				<div className="mt-3">
					<Pill tone="critical">
						Build {short(deploy.failed.sha)} failed at {deploy.failed.step}
					</Pill>
				</div>
			)}
			{deploy.checkRequested?.stuck && (
				<p className="mt-3 text-xs text-amber-200">
					A check asked for {formatAgo(deploy.checkRequested.at)} was not picked up. The supervisor may be an older
					version; it updates itself with the next release.
				</p>
			)}

			<div className="mt-4 flex flex-wrap items-center gap-2">
				<Button size="sm" variant="outline" onClick={check} disabled={checking || !deploy.supervised}>
					<UpdateIcon className={cn(checking && "animate-spin")} />
					Check now
				</Button>
				<span className="text-xs text-zinc-500">
					{"Looks for new releases and builds them. The bot's update is applied from the Overview."}
				</span>
			</div>
		</Card>
	)
}

function DashboardCard({ pipeline, repo }: { pipeline: Pipeline; repo: RepoPipeline | undefined }) {
	const deploy = pipeline.dashboardDeploy
	const managed = deploy?.managed ?? false
	const latest = repo?.latest ?? null
	// The supervisor's record when it runs the dashboard; else what this page was built from.
	const sha = (managed && deploy?.running.sha) || DASHBOARD_SHA
	const state = deploy?.staging
		? ({ tone: "neutral", text: "Building a new version" } as const)
		: versionState(behindOf(sha, repo?.releases ?? []), latest, sha)
	return (
		<Card title="Dashboard" action={<Pill tone={state.tone}>{state.text}</Pill>}>
			<dl>
				<Row label="Running">
					<Sha sha={sha} repo={repo} />
					{managed && deploy?.running.appliedAt && (
						<span className="text-zinc-500"> · since {formatScheduleDate(Date.parse(deploy.running.appliedAt))}</span>
					)}
				</Row>
				<Row label="Newest build">
					{latest ? (
						<>
							<a href={latest.url} target="_blank" rel="noreferrer" className="hover:underline">
								{latest.tag}
							</a>
							{latest.sha && (
								<span className="text-zinc-500">
									{" "}
									· <Sha sha={latest.sha} repo={repo} />
								</span>
							)}
						</>
					) : (
						<span className="text-zinc-500">{repo?.error ? "GitHub unreachable" : "none"}</span>
					)}
				</Row>
				{deploy?.staging && (
					<Row label="Building">
						<Sha sha={deploy.staging.sha} repo={repo} />
						<span className="text-zinc-500"> · started {formatAgo(deploy.staging.startedAt)}</span>
					</Row>
				)}
				{managed && (
					<Row label="Last check">
						{deploy?.lastCheck ? (
							<span title={deploy.lastCheck.error}>
								{formatAgo(deploy.lastCheck.at)}
								<span className="text-zinc-500"> · {CHECK_TEXT[deploy.lastCheck.outcome] ?? deploy.lastCheck.outcome}</span>
							</span>
						) : (
							<span className="text-zinc-500">not recorded yet</span>
						)}
					</Row>
				)}
				{managed && deploy?.running.previous && (
					<Row label="Rollback to">
						<Sha sha={deploy.running.previous} repo={repo} />
					</Row>
				)}
				<Row label="Updates">{managed ? "Automatic" : "By hand"}</Row>
			</dl>
			{deploy?.failed && (
				<div className="mt-3">
					<Pill tone="critical">
						Build {short(deploy.failed.sha)} failed at {deploy.failed.step}
					</Pill>
				</div>
			)}
			<p className="mt-3 text-xs text-zinc-500">
				{managed
					? "The supervisor builds each new release and swaps it in straight away; the dashboard is down for a few seconds. Check now covers it too."
					: "The supervisor does not run the dashboard here, so new releases are installed by hand. Set AMHRA_DASHBOARD_DIR on the host to have it updated automatically."}
			</p>
		</Card>
	)
}

/** A CI run's state, as a pill with a word: never colour alone. */
function runState(run: CiRun): { tone: Tone; text: string } {
	if (run.status !== "completed") {
		return { tone: "neutral", text: run.status === "queued" ? "Queued" : "Running" }
	}
	switch (run.conclusion) {
		case "success":
			return { tone: "good", text: "Passed" }
		case "failure":
		case "timed_out":
		case "startup_failure":
			return { tone: "critical", text: "Failed" }
		case "cancelled":
			return { tone: "neutral", text: "Cancelled" }
		case "skipped":
			return { tone: "neutral", text: "Skipped" }
		default:
			return { tone: "warning", text: run.conclusion ?? "Unknown" }
	}
}

function RunsCard({ repos }: { repos: RepoPipeline[] }) {
	const runs = repos
		.flatMap((repo) => repo.runs.map((run) => ({ run, repo })))
		.sort((a, b) => Date.parse(b.run.startedAt) - Date.parse(a.run.startedAt))
		.slice(0, 15)
	return (
		<Card title="Recent CI runs" className="md:col-span-2">
			{repos.map(
				(repo) =>
					repo.error && (
						<p key={repo.key} className="mb-3 text-sm text-amber-200">
							{REPO_LABEL[repo.key]}: {repo.error}
						</p>
					),
			)}
			{runs.length === 0 ? (
				<p className="text-sm text-zinc-500">No runs to show.</p>
			) : (
				<ul className="divide-y divide-white/5">
					{runs.map(({ run, repo }) => {
						const state = runState(run)
						return (
							<li key={`${repo.key}-${run.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
								<span className="w-24 shrink-0">
									<Pill tone={state.tone}>{state.text}</Pill>
								</span>
								<a
									href={run.url}
									target="_blank"
									rel="noreferrer"
									className="min-w-0 flex-1 basis-48 truncate text-sm text-zinc-100 hover:underline"
								>
									{run.title || run.workflow}
								</a>
								<span className="flex shrink-0 items-center gap-2 text-xs text-zinc-500">
									<span className="rounded bg-white/5 px-1.5 py-0.5 text-zinc-300">{REPO_LABEL[repo.key]}</span>
									<span className="max-w-40 truncate" title={run.branch ?? undefined}>
										{run.branch === "main" ? "main" : run.event === "pull_request" ? "pull request" : (run.branch ?? run.event)}
									</span>
									<span className="tabular-nums">{formatAgo(run.startedAt)}</span>
								</span>
							</li>
						)
					})}
				</ul>
			)}
		</Card>
	)
}

function ReleasesCard({ repo, runningSha }: { repo: RepoPipeline; runningSha: string | null }) {
	const builds = repo.releases.slice(0, 6)
	return (
		<Card
			title={`${REPO_LABEL[repo.key]} releases`}
			action={
				<a
					href={`${repo.url}/releases`}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
				>
					All <ExternalLinkIcon />
				</a>
			}
		>
			{builds.length === 0 ? (
				<p className="text-sm text-zinc-500">{repo.error ? "GitHub unreachable." : "No releases yet."}</p>
			) : (
				<ul className="divide-y divide-white/5">
					{builds.map((release) => (
						<li key={release.tag} className="flex items-center justify-between gap-3 py-2 text-sm">
							<span className="min-w-0 truncate">
								<a href={release.url} target="_blank" rel="noreferrer" className="text-zinc-100 hover:underline">
									{release.tag}
								</a>
								{release.sha && (
									<span className="text-zinc-500">
										{" "}
										· <Sha sha={release.sha} repo={repo} />
									</span>
								)}
							</span>
							<span className="flex shrink-0 items-center gap-2">
								{release.sha && release.sha === runningSha && <Pill tone="good">Running</Pill>}
								{release.publishedAt && (
									<span className="text-xs tabular-nums text-zinc-500">{formatAgo(release.publishedAt)}</span>
								)}
							</span>
						</li>
					))}
				</ul>
			)}
		</Card>
	)
}

const EVENT: Record<DeployEventKind, { tone: Tone; text: string }> = {
	staged: { tone: "neutral", text: "Staged" },
	"stage-failed": { tone: "critical", text: "Build failed" },
	applied: { tone: "good", text: "Applied" },
	"apply-failed": { tone: "critical", text: "Apply failed" },
	"rolled-back": { tone: "warning", text: "Rolled back" },
	"rollback-failed": { tone: "critical", text: "Rollback failed" },
	restarted: { tone: "neutral", text: "Restarted" },
	"native-switched": { tone: "good", text: "Voice engine updated" },
	"native-reverted": { tone: "warning", text: "Voice engine reverted" },
	"native-refused": { tone: "warning", text: "Voice engine refused" },
}

function describe(event: DeployEvent, repo: RepoPipeline | undefined) {
	const sha = <Sha sha={event.sha} repo={repo} />
	const from = event.from ? <Sha sha={event.from} repo={repo} /> : null
	switch (event.kind) {
		case "applied":
		case "native-switched":
			return from ? <>{from} → {sha}</> : sha
		case "rolled-back":
		case "native-reverted":
			return from ? <>{from} → back to {sha}</> : sha
		default:
			return sha
	}
}

function HistoryCard({ pipeline }: { pipeline: Pipeline }) {
	const botRepo = pipeline.repos.find((r) => r.key === "bot")
	const dashRepo = pipeline.repos.find((r) => r.key === "dashboard")
	const history = pipeline.deploy.history
	return (
		<Card title="Deploy history" className="md:col-span-2">
			{history.length === 0 ? (
				<p className="text-sm text-zinc-500">
					{pipeline.deploy.supervised
						? "Nothing recorded yet. Staging, applying and rolling back show up here from now on."
						: "The bot is not running under its supervisor, so nothing deploys here."}
				</p>
			) : (
				<ol className="divide-y divide-white/5">
					{history.map((event, i) => {
						const look = EVENT[event.kind] ?? { tone: "neutral" as Tone, text: event.kind }
						const dash = event.part === "dashboard"
						return (
							<li key={`${event.at}-${i}`} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5">
								<span className="flex w-60 shrink-0 items-center gap-2">
									<span className="w-14 shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-center text-xs text-zinc-300">
										{dash ? "Dash" : "Bot"}
									</span>
									<Pill tone={look.tone}>{look.text}</Pill>
								</span>
								<div className="min-w-0 flex-1 basis-48 text-sm">
									<p className="text-zinc-100">
										{describe(event, dash ? dashRepo : botRepo)}
										{event.tag && <span className="text-zinc-500"> · {event.tag}</span>}
										{event.step && <span className="text-zinc-500"> · at {event.step}</span>}
									</p>
									{(event.subject || event.detail) && (
										<p className="truncate text-xs text-zinc-500" title={event.detail ?? event.subject}>
											{event.subject}
											{event.subject && event.detail && " · "}
											{event.detail}
										</p>
									)}
								</div>
								<span className="shrink-0 text-xs tabular-nums text-zinc-500" title={formatScheduleDate(Date.parse(event.at))}>
									{formatAgo(event.at)}
								</span>
							</li>
						)
					})}
				</ol>
			)}
		</Card>
	)
}

export function PipelineView() {
	const { data, error, isLoading, mutate } = usePipeline()

	if (error instanceof PipelineUnsupported) {
		return (
			<div className="mx-auto max-w-3xl rounded-xl border border-white/10 bg-white/[0.03] p-5 text-sm text-zinc-400">
				This bot is running a version without <code>/api/admin/pipeline</code>. Update it to see CI/CD here.
			</div>
		)
	}
	if (isLoading || !data) {
		return (
			<div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-2">
				{error ? (
					<p className="rounded-xl border border-red-400/30 bg-red-400/10 p-5 text-sm text-red-200 md:col-span-2">
						Could not reach the bot.
					</p>
				) : (
					[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-48 rounded-xl" />)
				)}
			</div>
		)
	}

	const bot = data.repos.find((r) => r.key === "bot")
	const dashboard = data.repos.find((r) => r.key === "dashboard")
	return (
		<div className="mx-auto max-w-7xl space-y-4 pb-8 sm:space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4 sm:pb-6">
				<div className="min-w-0">
					<p className="text-sm font-medium text-violet-300">Administrator only</p>
					<h2 className="text-2xl font-bold tracking-tight sm:text-3xl">CI/CD</h2>
				</div>
				<p className="text-xs text-zinc-500">
					GitHub read {bot?.fetchedAt ? formatAgo(bot.fetchedAt) : "never"}
					{!data.githubToken && " · no GitHub token, so it refreshes every 2 minutes"}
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
	)
}
