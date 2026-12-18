"use client"
import useSWR from "swr"
import { getPipeline, PipelineUnsupported } from "@/lib/api/pipeline"

/**
 * The CI/CD page, refreshed every 30 seconds while open. The bot keeps
 * GitHub's answers for a while itself, so this mostly re-reads its deploy
 * state.
 */
export function usePipeline() {
	return useSWR("/api/admin/pipeline", getPipeline, {
		refreshInterval: 30_000,
		shouldRetryOnError: true,
		// An older bot has no pipeline route; retrying will not change that.
		onErrorRetry: (err, _key, config, revalidate, opts) => {
			if (err instanceof PipelineUnsupported) return
			// Otherwise SWR's own exponential backoff.
			const max = config.errorRetryCount
			if (max !== undefined && opts.retryCount > max) return
			const delay = ~~((Math.random() + 0.5) * (1 << Math.min(opts.retryCount, 8))) * config.errorRetryInterval
			setTimeout(revalidate, delay, opts)
		},
	})
}
