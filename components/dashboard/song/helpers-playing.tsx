"use client"
import type { HelperPlaying } from "@/lib/api/types"
import { useT } from "@/components/i18n/i18n-provider"
import { Avatar } from "@/components/ui/avatar"
import { Card } from "@/components/ui/card"
import { SongLink } from "./song-link"

/**
 * The helper bots playing in other channels of this server. This page
 * controls the main bot; helpers are driven from Discord in their own
 * channel, so they are listed here, not controlled.
 */
export function HelpersPlaying({ helpers }: { helpers: HelperPlaying[] }) {
	const t = useT()
	if (!helpers.length) return null
	return (
		<Card title={t("player.alsoPlaying")} className="mb-4">
			<ul className="space-y-1.5">
				{helpers.map((helper) => (
					<li key={helper.botId} className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
						<Avatar src={helper.avatarUrl} name={helper.name ?? t("helpers.helperBot")} size="xs" />
						<span className="font-medium text-zinc-100">{helper.name ?? t("helpers.helperBot")}</span>
						<span className="text-zinc-500">{t("player.inChannel", { channel: helper.channelName ?? helper.channelId })}</span>
						<span className="min-w-0 truncate text-zinc-300">
							{helper.nowPlaying ? <SongLink url={helper.nowPlayingUrl}>{helper.nowPlaying}</SongLink> : t("player.helperIdle")}
							{helper.queueLength > 0 && (
								<span className="text-zinc-500"> · {t("player.queuedCount", { count: helper.queueLength })}</span>
							)}
						</span>
					</li>
				))}
			</ul>
		</Card>
	)
}
