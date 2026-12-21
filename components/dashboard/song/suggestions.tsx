"use client"
import { PlusIcon } from "@radix-ui/react-icons"
import { toast } from "sonner"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/shared/spinner"
import { useSuggestions } from "@/hooks/use-suggestions"
import { editSong, failureText, songKey } from "@/lib/api/songs"
import { SongEditType } from "@/lib/api/types"
import { thumbnailFor, VideoCard } from "./video-card"
import { useT } from "@/components/i18n/i18n-provider"

/**
 * Songs picked from what this server and its listeners play, plus new
 * releases from liked artists: the same picks radio mode plays from. Each can
 * be queued with one click.
 */
export function Suggestions({ guildId }: { guildId: string }) {
	const t = useT()
	const { data, isLoading } = useSuggestions(guildId)

	async function add(url: string, title: string) {
		if (await editSong(guildId, SongEditType.AddSong, { url })) {
			toast(t("player.queuedTitle", { title }))
		} else {
			toast(failureText(t, "player.addSongFailed"))
		}
		mutate(songKey(guildId))
	}

	if (isLoading) {
		return (
			<div data-loading className="grid place-items-center py-8">
				<Spinner />
			</div>
		)
	}
	if (data.length === 0) {
		return (
			<p className="text-zinc-500 italic text-sm px-2 py-6 text-center">
				{t("player.suggestionsEmpty")}
			</p>
		)
	}

	return (
		<div className="flex flex-col gap-1.5">
			{data.map(s => (
				<VideoCard
					key={s.url}
					href={s.url}
					title={s.title}
					thumbnail={thumbnailFor(s.url)}
					duration={s.durationInSec}
					subtitle={s.channel}
					tags={s.reason ? <span className="block w-full truncate text-sky-300/70">{s.reason}</span> : undefined}
					trailing={
						<Button
							variant="ghost"
							size="icon"
							className="h-9 w-9 shrink-0 text-zinc-400 hover:text-sky-300 active:text-sky-300 can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100"
							onClick={() => add(s.url, s.title)}
							aria-label={t("player.addTitleToQueue", { title: s.title })}
							title={t("player.addToQueue")}
						>
							<PlusIcon />
						</Button>
					}
				/>
			))}
		</div>
	)
}
