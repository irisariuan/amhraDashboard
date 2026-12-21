"use client"
import { PlusIcon } from "@radix-ui/react-icons"
import { toast } from "sonner"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { editSong, failureText, songKey } from "@/lib/api/songs"
import { SongEditType } from "@/lib/api/types"
import { VideoLink } from "./video-link"
import { useT } from "@/components/i18n/i18n-provider"

/** A previously played (or suggested) track with a one-click enqueue button. */
export function TrackRow({ url, guildId }: { url: string; guildId: string }) {
	const t = useT()
	async function addToQueue() {
		if (await editSong(guildId, SongEditType.AddSong, { url })) {
			toast(t("player.addedToQueue"))
		} else {
			toast(failureText(t, "player.addToQueueFailed"))
		}
		mutate(songKey(guildId))
	}

	return (
		<div className="group flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5 active:bg-white/5">
			<div className="flex-1 min-w-0 overflow-hidden">
				<VideoLink url={url} />
			</div>
			<Button
				variant="ghost"
				size="icon"
				className="text-zinc-400 hover:text-indigo-300 active:bg-accent active:text-indigo-300 can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100"
				onClick={addToQueue}
				aria-label={t("player.addToQueue")}
				title={t("player.addToQueue")}
			>
				<PlusIcon />
			</Button>
		</div>
	)
}
