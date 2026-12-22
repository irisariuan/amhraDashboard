"use client"
import type { BotStatus } from "@/lib/api/status"
import { knownBuilds, versionText } from "@/lib/version"
import { usePipeline } from "./use-pipeline"

/** Writes a version of the bot, `build-290 (3d416d2)`, with every release the bot told of. */
export function useVersionText(status: BotStatus | undefined) {
	const { data: pipeline } = usePipeline()
	const builds = knownBuilds(pipeline, status)
	return (sha: string | null | undefined) => versionText(sha, builds)
}
