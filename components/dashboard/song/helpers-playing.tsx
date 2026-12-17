"use client"
import type { HelperPlaying } from "@/lib/api/types"
import { useT } from "@/components/i18n/i18n-provider"

/**
 * The helper bots playing in other channels of this server. This page
 * controls the main bot; helpers are driven from Discord in their own
 * channel, so they are listed here, not controlled.
 */
export function HelpersPlaying({ helpers }: { helpers: HelperPlaying[] }) {
	const t = useT()
	if (!helpers.length) return null
	return (
		<div className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
			<p className="mb-2 text-xs font-medium text-zinc-400">{t("player.alsoPlaying")}</p>
			<ul className="space-y-1.5">
				{helpers.map((helper) => (
					<li key={helper.botId} className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
						<span className="font-medium text-zinc-100">{helper.name ?? t("helpers.helperBot")}</span>
						<span className="text-zinc-500">{t("player.inChannel", { channel: helper.channelName ?? helper.channelId })}</span>
						<span className="min-w-0 truncate text-zinc-300">
							{helper.nowPlaying ?? t("player.helperIdle")}
							{helper.queueLength > 0 && (
								<span className="text-zinc-500"> · {t("player.queuedCount", { count: helper.queueLength })}</span>
							)}
						</span>
					</li>
				))}
			</ul>
		</div>
	)
}
