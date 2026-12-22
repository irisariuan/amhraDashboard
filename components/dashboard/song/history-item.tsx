"use client"
import { PlusIcon } from "@radix-ui/react-icons"
import { notify } from "@/components/ui/toast"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { editSong, failureText, songKey } from "@/lib/api/songs"
import { SongEditType } from "@/lib/api/types"
import { VideoCardFromUrl } from "./video-card"
import { useT } from "@/components/i18n/i18n-provider"

/** A previously played (or suggested) track with a one-click enqueue button. */
export function TrackRow({ url, guildId }: { url: string; guildId: string }) {
	const t = useT()
	async function addToQueue() {
		if (await editSong(guildId, SongEditType.AddSong, { url })) {
			notify.success(t("player.addedToQueue"))
		} else {
			notify.error(failureText(t, "player.addToQueueFailed"))
		}
		mutate(songKey(guildId))
	}

	return (
		<VideoCardFromUrl
			url={url}
			actions={[{ label: t("player.addToQueue"), icon: <PlusIcon />, run: () => void addToQueue() }]}
			trailing={
				<Button
					variant="ghost"
					size="icon"
					className="h-9 w-9 shrink-0 text-zinc-400 hover:text-sky-300 active:text-sky-300 can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100"
					onClick={addToQueue}
					aria-label={t("player.addToQueue")}
					title={t("player.addToQueue")}
				>
					<PlusIcon />
				</Button>
			}
		/>
	)
}
