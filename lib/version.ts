import type { Pipeline } from "./api/pipeline"
import type { BotStatus } from "./api/status"

/**
 * The one way a version is written, here and in the bot (amhra
 * lib/version.ts): the release and the commit it was built from,
 * `build-290 (3d416d2)`. A commit without a release is just `3d416d2`.
 */

/** Commits to their release's tag. */
export type Builds = Record<string, string>

export function shortSha(sha: string) {
	return sha.slice(0, 7)
}

export function versionText(sha: string | null | undefined, builds: Builds) {
	if (!sha) return "—"
	const tag = builds[sha]
	return tag ? `${tag} (${shortSha(sha)})` : shortSha(sha)
}

/** Every release the bot's answers name. An older bot sends no `builds`, so the rest is read too. */
export function knownBuilds(pipeline: Pipeline | undefined, status?: BotStatus): Builds {
	const builds: Builds = {}
	const note = (from?: { sha?: string | null; tag?: string } | null) => {
		if (from?.sha && from.tag) builds[from.sha] = from.tag
	}
	for (const event of pipeline?.deploy.history ?? []) note(event)
	for (const repo of pipeline?.repos ?? []) repo.releases.forEach(note)
	note(pipeline?.deploy.pending)
	note(status?.upgrade.pending)
	return { ...builds, ...pipeline?.builds, ...status?.bot.builds }
}
