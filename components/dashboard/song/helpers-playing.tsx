"use client"
import type { HelperPlaying } from "@/lib/api/types"

/**
 * The helper bots playing in other channels of this server. This page
 * controls the main bot; helpers are driven from Discord in their own
 * channel, so they are listed here, not controlled.
 */
export function HelpersPlaying({ helpers }: { helpers: HelperPlaying[] }) {
	if (!helpers.length) return null
	return (
		<div className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
			<p className="mb-2 text-xs font-medium text-zinc-400">Also playing in this server</p>
			<ul className="space-y-1.5">
				{helpers.map((helper) => (
					<li key={helper.botId} className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
						<span className="font-medium text-zinc-100">{helper.name ?? "Helper bot"}</span>
						<span className="text-zinc-500">in #{helper.channelName ?? helper.channelId}</span>
						<span className="min-w-0 truncate text-zinc-300">
							{helper.nowPlaying ?? "nothing playing"}
							{helper.queueLength > 0 && (
								<span className="text-zinc-500"> · {helper.queueLength} queued</span>
							)}
						</span>
					</li>
				))}
			</ul>
		</div>
	)
}
