"use client"
import useSWR from "swr"
import { getPipeline } from "@/lib/api/pipeline"

/**
 * The CI/CD page, refreshed every 30 seconds while open. The bot keeps
 * GitHub's answers for a while itself, so this mostly re-reads its deploy
 * state.
 */
export function usePipeline() {
	return useSWR("/api/admin/pipeline", getPipeline, {
		refreshInterval: 30_000,
		shouldRetryOnError: true,
	})
}
