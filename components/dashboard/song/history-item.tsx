"use client"
import { PlusIcon } from "@/components/shared/icons"
import { AddButton } from "./add-button"
import { addToQueue } from "./song-toasts"
import { VideoCardFromUrl } from "./video-card"
import { useT } from "@/components/i18n/i18n-provider"

/** A previously played (or suggested) track with a one-click enqueue button. */
export function TrackRow({ url, playerId }: { url: string; playerId: string }) {
	const t = useT()
	const add = () => addToQueue(t, playerId, url)

	return (
		<VideoCardFromUrl
			url={url}
			actions={[{ label: t("player.addToQueue"), icon: <PlusIcon />, run: () => void add() }]}
			trailing={
				<AddButton onAdd={add} />
			}
		/>
	)
}
