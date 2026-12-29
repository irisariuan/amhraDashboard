"use client"
import type { HelperPlaying } from "@/lib/api/types"
import { useT } from "@/components/i18n/i18n-provider"
import { Avatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DataTable } from "@/components/ui/data-table"
import { SongLink } from "./song-link"

/**
 * The other bots in voice channels of this server, each with a button to its
 * own player for those who may open it.
 */
export function HelpersPlaying({
	helpers,
	openable,
	onOpen,
}: {
	helpers: HelperPlaying[]
	/** The ids of the players they may open */
	openable: ReadonlySet<string>
	onOpen: (playerId: string) => void
}) {
	const t = useT()
	if (!helpers.length) return null
	return (
		<Card title={t("player.alsoPlaying")} className="mb-4">
			<DataTable
				rows={helpers}
				rowKey={helper => helper.botId}
				sorts={[
					{ id: "name", label: t("table.colName"), value: helper => helper.name },
					{ id: "channel", label: t("overview.colVoice"), value: helper => helper.channelName },
					{ id: "queued", label: t("overview.colQueued"), value: helper => helper.queueLength },
				]}
				item={({ playerId, ...helper }) => (
					<div className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
						<Avatar src={helper.avatarUrl} name={helper.name ?? t("helpers.helperBot")} size="xs" />
						<span className="font-medium text-zinc-100">{helper.name ?? t("helpers.helperBot")}</span>
						<span className="text-zinc-500">{t("player.inChannel", { channel: helper.channelName ?? helper.channelId })}</span>
						<span className="min-w-0 truncate text-zinc-300">
							{helper.nowPlaying ? <SongLink url={helper.nowPlayingUrl}>{helper.nowPlaying}</SongLink> : t("player.helperIdle")}
							{helper.queueLength > 0 && (
								<span className="text-zinc-500"> · {t("player.queuedCount", { count: helper.queueLength })}</span>
							)}
						</span>
						{playerId && openable.has(playerId) && (
							<Button size="sm" variant="outline" className="ml-auto" onClick={() => onOpen(playerId)}>
								{t("player.openPlayer")}
							</Button>
						)}
					</div>
				)}
			/>
		</Card>
	)
}
