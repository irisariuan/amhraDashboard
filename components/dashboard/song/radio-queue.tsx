"use client"
import { AnimatePresence } from "framer-motion"
import { useRef } from "react"
import { ListPlus, RadioTower, Trash2 } from "lucide-react"
import { TrashIcon } from "@/components/shared/icons"
import { WipeAway } from "@/components/shared/wipe-out"
import { ActionMenu, type Action } from "@/components/ui/action-menu"
import { AddButton } from "./add-button"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { useGlide } from "@/hooks/use-glide"
import { useT } from "@/components/i18n/i18n-provider"
import type { RadioSong } from "@/lib/api/types"
import { addToQueue, removeFromRadio } from "./song-toasts"
import { CardTag, thumbnailFor, VideoCard } from "./video-card"

/**
 * The songs the radio picked, in a section of their own below the queue: they
 * play only once it is empty. `next` when it is, so the first one comes next.
 */
export function RadioQueue({ songs, next, playerId }: { songs: RadioSong[]; next: boolean; playerId: string }) {
	const t = useT()
	const section = useRef<HTMLElement>(null)
	useGlide(section)
	return (
		<section ref={section} aria-labelledby="radio-queue" className="mt-5 flex w-full min-w-0 flex-col gap-2">
			<div className="amhra-bare mx-1 w-fit pr-1">
				<h3 id="radio-queue" className="flex items-center gap-2 text-sm font-medium text-zinc-200">
					<RadioTower aria-hidden className="h-4 w-4 text-sky-300" />
					{t("player.radioPicks")}
				</h3>
				<p className="mt-0.5 text-xs text-zinc-500">{t("player.radioPicksHint")}</p>
			</div>
			{songs.length === 0 && <Empty small icon={<RadioTower />} title={t("player.radioPicksEmpty")} />}
			<ul className="relative flex w-full min-w-0 flex-col gap-1.5">
				<AnimatePresence initial={false}>
					{songs.map((song, index) => (
						<WipeAway key={song.url} as="li" tag={song.url} still inner="w-full">
							<RadioEntry song={song} next={next && index === 0} playerId={playerId} />
						</WipeAway>
					))}
				</AnimatePresence>
			</ul>
		</section>
	)
}

function RadioEntry({ song, next, playerId }: { song: RadioSong; next: boolean; playerId: string }) {
	const t = useT()
	const add = () => addToQueue(t, playerId, song.url, song.title)
	const remove = () => void removeFromRadio(t, playerId, song)
	const actions: Action[] = [
		{ label: t("player.addToQueue"), icon: <ListPlus />, run: () => void add() },
		{ label: t("player.removeFromRadio"), icon: <Trash2 />, danger: true, apart: true, run: remove },
	]
	const quiet = "h-9 w-9 shrink-0 text-zinc-400 can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100"
	return (
		<VideoCard
			href={song.url}
			title={song.title}
			subtitle={song.channel}
			thumbnail={thumbnailFor(song.url)}
			duration={song.durationMs ? song.durationMs / 1000 : undefined}
			details
			actions={actions}
			tags={
				<>
					{next && <CardTag tone="info">{t("player.upNext")}</CardTag>}
					{song.reason && <span className="block w-full truncate text-sky-300/70">{song.reason}</span>}
				</>
			}
			trailing={
				<>
					<Button
						variant="ghost"
						size="icon"
						className={`${quiet} pointer-coarse:hidden hover:text-red-400 active:text-red-400`}
						onClick={remove}
						aria-label={t("player.removeFromRadio")}
						title={t("player.removeFromRadio")}
					>
						<TrashIcon />
					</Button>
					<AddButton onAdd={add} label={t("player.addTitleToQueue", { title: song.title })} />
					<ActionMenu
						title={song.title}
						actions={actions}
						className={`${quiet} can-hover:data-[state=open]:opacity-100`}
					/>
				</>
			}
		/>
	)
}
