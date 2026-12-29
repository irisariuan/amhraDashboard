"use client"
import { PlusIcon } from "@/components/shared/icons"
import { Button } from "@/components/ui/button"
import { addToQueue } from "./song-toasts"
import { VideoCardFromUrl } from "./video-card"
import { useT } from "@/components/i18n/i18n-provider"

/** A previously played (or suggested) track with a one-click enqueue button. */
export function TrackRow({ url, playerId }: { url: string; playerId: string }) {
	const t = useT()
	const add = () => void addToQueue(t, playerId, url)

	return (
		<VideoCardFromUrl
			url={url}
			actions={[{ label: t("player.addToQueue"), icon: <PlusIcon />, run: add }]}
			trailing={
				<Button
					variant="ghost"
					size="icon"
					className="h-9 w-9 shrink-0 text-zinc-400 hover:text-sky-300 active:text-sky-300 can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100"
					onClick={add}
					aria-label={t("player.addToQueue")}
					title={t("player.addToQueue")}
				>
					<PlusIcon />
				</Button>
			}
		/>
	)
}
