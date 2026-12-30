"use client"
import { ChevronDown, Music } from "lucide-react"
import { type ComponentProps, type RefObject, useEffect, useLayoutEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { useT } from "@/components/i18n/i18n-provider"
import type { SongReply } from "@/lib/api/types"
import { cn } from "@/lib/utils"
import { glide } from "@/hooks/use-glide"
import { usePlayer } from "@/hooks/use-player"
import { openEditor, useLookEditor } from "@/lib/look-draft"
import { useBarHeight } from "@/lib/page-bars"
import { NowPlaying } from "./now-playing"
import { LookEditor } from "./look-editor"
import { Panels } from "./panels"
import { PlayerSkeleton } from "./skeletons"
import { ScheduleBanner } from "./schedule"
import { HelpersPlaying } from "./helpers-playing"

/** Where the page of a phone was scrolled into the lists, it stays with them as the song's part above gets higher or lower. Else they glide to their new place below it */
function useSamePlace(song: RefObject<HTMLDivElement | null>, lists: RefObject<HTMLDivElement | null>, moving: boolean) {
	const height = useRef(0)
	const scrolled = useRef(0)
	const move = useRef<Animation>(undefined)
	useLayoutEffect(() => {
		const sizes = new ResizeObserver(() => (height.current = song.current?.offsetHeight ?? 0))
		sizes.observe(song.current!)
		const scroll = () => (scrolled.current = window.scrollY)
		scroll()
		window.addEventListener("scroll", scroll, { passive: true })
		return () => {
			sizes.disconnect()
			window.removeEventListener("scroll", scroll)
		}
	}, [song])
	useLayoutEffect(() => {
		// None yet as it opens
		const at = scrolled.current
		const by = height.current && (song.current?.offsetHeight ?? 0) - height.current
		// From where it was before: asked now, it may have snapped to the top already
		if (by && (at > 0 || lists.current?.contains(document.activeElement))) window.scrollTo({ top: at + by, behavior: "instant" })
		else if (by && lists.current) move.current = glide(lists.current, -by, move.current)
	}, [song, lists, moving])
}

/**
 * The view of one player: now-playing hero on the left, queue/history/
 * suggestions panels on the right. The persistent playback bar is rendered by
 * the shell so it stays fixed to the bottom.
 */
export function SongDashboard({
	playerId,
	moving,
	coverRef,
	openable,
	onOpen,
	away,
}: {
	playerId: string
	/** The song's moving cover fills the page behind this */
	moving: boolean
	/** The small cover, for the moving one to grow out of */
	coverRef: RefObject<HTMLDivElement | null>
	/** The ids of the players they may open */
	openable: ReadonlySet<string>
	onOpen: (playerId: string) => void
	/** The lists are out of view (hooks/use-lists-away.ts) */
	away: boolean
}) {
	const t = useT()
	const { data, isLoading } = usePlayer(playerId)

	if (isLoading) return <PlayerSkeleton />
	if (!data) {
		return <Empty icon={<Music />} title={t("player.notInitialized")} className="h-full justify-center" />
	}

	return <Player data={data} playerId={playerId} moving={moving} coverRef={coverRef} openable={openable} onOpen={onOpen} away={away} />
}

function Player({ data, playerId, moving, coverRef, openable, onOpen, away }: ComponentProps<typeof SongDashboard> & { data: SongReply }) {
	const t = useT()
	const above = useRef<HTMLDivElement>(null)
	const song = useRef<HTMLDivElement>(null)
	const lists = useRef<HTMLDivElement>(null)
	useBarHeight(above, "--above-player")
	useSamePlace(song, lists, moving)
	const { open: editing } = useLookEditor()
	useEffect(() => () => openEditor(false), [])

	return (
		// On a phone the page scrolls as one; side by side, each column fits the screen
		<div className="isolate flex flex-col lg:h-full">
			<div ref={above} className="flow-root shrink-0">
				<ScheduleBanner
					playerId={playerId}
					schedules={data.schedules ?? []}
					isPlaying={data.isPlaying}
				/>
				<HelpersPlaying helpers={data.helpers ?? []} openable={openable} onOpen={onOpen} />
			</div>
			<div data-player-stops={moving || undefined} className={cn("relative grid gap-4 lg:min-h-0 lg:flex-1 lg:transition-[grid-template-columns,gap] lg:duration-500 lg:ease-out motion-reduce:transition-none", away && !moving ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,0fr)] lg:gap-0" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8")}>
				{/* The top of the page, whatever stands there */}
				<span aria-hidden data-stop className="pointer-events-none absolute -top-(--above-player) h-px w-px" />
				<div ref={song} className={cn("relative flex min-w-0 justify-center", moving ? "items-stretch max-sm:min-h-[calc(100svh-var(--page-top,0px)-var(--playback-bar,0px)-var(--above-player,0px)-0.75rem)] max-sm:pb-4" : "items-center")}>
					<NowPlaying data={data} playerId={playerId} moving={moving} coverRef={coverRef} />
					{/* At the side where the artist is not: an artist's logo is at the right (now-playing.tsx) */}
					{moving && (
						<Button variant="ghost" size="icon" aria-label={t("player.toLists")} title={t("player.toLists")} onClick={() => lists.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })} className="absolute bottom-2.5 left-[calc(100%-2.5rem)] bg-page/50 backdrop-blur-sm [transition:left_500ms_ease-out,background-color_150ms,color_150ms] peer-data-apart:left-0 motion-reduce:transition-none sm:hidden">
							<ChevronDown aria-hidden />
						</Button>
					)}
				</div>
				<div ref={lists} data-song-lists data-stop inert={away} className={cn("relative min-w-0 transition-[opacity,translate] duration-300 motion-reduce:transition-none lg:min-h-0", away && "opacity-0 duration-500 ease-out", away && (moving ? "translate-x-[calc(100%+2rem)]" : "overflow-clip"), moving && "max-sm:min-h-[calc(100lvh-var(--page-top,0px)-var(--playback-bar,0px)-1.5rem)]")}>
					{/* More and more of the page's own colour over the cover, from above the lists on down: it scrolls along with them */}
					<div aria-hidden className={cn("pointer-events-none absolute -inset-x-3 -bottom-3 -top-24 -z-10 bg-linear-to-b from-transparent via-veil/50 via-[8rem] to-veil/80 to-[22rem] in-[.light]:via-veil/15 in-[.light]:to-veil/40 transition-opacity duration-500 motion-reduce:transition-none sm:-inset-x-5 sm:-bottom-5 lg:hidden", !moving && "opacity-0")} />
					{editing ? <LookEditor data={data} /> : <Panels data={data} playerId={playerId} />}
				</div>
			</div>
		</div>
	)
}
