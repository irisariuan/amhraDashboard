import { apiFetch } from "./client"
import type { HandPulled, PendingRelease } from "./status"

/**
 * The CI/CD page, as GET /api/admin/pipeline serves it (amhra lib/pipeline.ts):
 * recent CI runs and releases of both repositories, and the bot host's deploy
 * state and history.
 */

export interface CiRun {
	id: number
	workflow: string
	title: string
	branch: string | null
	sha: string
	event: string
	status: string
	conclusion: string | null
	runNumber: number
	url: string
	startedAt: string
	updatedAt: string
}

export interface Release {
	tag: string
	sha: string | null
	title: string
	url: string
	publishedAt: string | null
}

export interface RepoPipeline {
	key: "bot" | "dashboard"
	repo: string
	url: string
	runs: CiRun[]
	releases: Release[]
	latest: Release | null
	fetchedAt: string | null
	error: string | null
}

export type DeployEventKind =
	| "staged"
	| "stage-failed"
	| "applied"
	| "apply-failed"
	| "rolled-back"
	| "rollback-failed"
	| "restarted"
	| "native-switched"
	| "native-reverted"
	| "native-refused"

export interface DeployEvent {
	at: string
	kind: DeployEventKind
	/** Which part it is about: the bot when absent. */
	part?: "dashboard"
	sha?: string
	from?: string
	tag?: string
	subject?: string
	step?: string
	detail?: string
}

export interface LastCheck {
	at: string
	outcome: "none" | "running" | "staged" | "failed" | "built" | "unreachable"
	sha?: string
	error?: string
}

export interface Pipeline {
	generatedAt: string
	githubToken: boolean
	repos: RepoPipeline[]
	/** The release (`build-N`) of each commit named here (newer bots only). */
	builds?: Record<string, string>
	deploy: {
		supervised: boolean
		autoUpgrade: boolean
		running: {
			sha: string | null
			appliedAt: string | null
			previous: string | null
			nativeSha: string | null
			/** Set when the source was pulled by hand past `sha` (newer bots only). */
			handPulled?: HandPulled | null
		}
		latest: Release | null
		/** Builds newer than what runs; null when what runs is not among them. */
		behind: number | null
		pending: PendingRelease | null
		staging: { sha: string; startedAt: string } | null
		failed: { sha: string; failedAt: string; step: string } | null
		nativeStaged: { sha: string } | null
		lastCheck: LastCheck | null
		checkRequested: { at: string; stuck: boolean } | null
		history: DeployEvent[]
	}
	/** The dashboard's own deploy (newer bots only). */
	dashboardDeploy?: {
		/** The supervisor runs and updates it (AMHRA_DASHBOARD_DIR). */
		managed: boolean
		running: { sha: string | null; appliedAt: string | null; previous: string | null }
		latest: Release | null
		behind: number | null
		staging: { sha: string; startedAt: string } | null
		failed: { sha: string; failedAt: string; step: string } | null
		lastCheck: LastCheck | null
	}
}

/** Thrown when the bot predates /api/admin/pipeline. */
export class PipelineUnsupported extends Error {}

export async function getPipeline(): Promise<Pipeline> {
	const res = await apiFetch("/api/admin/pipeline")
	if (res.status === 404) throw new PipelineUnsupported("not supported")
	if (!res.ok) throw new Error(`pipeline ${res.status}`)
	return res.json()
}

export type CheckResult =
	| { ok: true; pipeline: Pipeline }
	| { ok: false; reason: "not-supervised" | "failed" }

/** Asks the supervisor to look for a release now; answers with a fresh read. */
export async function checkForRelease(): Promise<CheckResult> {
	const res = await apiFetch("/api/admin/pipeline/check", { method: "POST" })
	if (res.ok) return { ok: true, pipeline: await res.json() }
	if (res.status === 409) return { ok: false, reason: "not-supervised" }
	return { ok: false, reason: "failed" }
}
