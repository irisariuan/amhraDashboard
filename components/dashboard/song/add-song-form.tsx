"use client"
import { PlusCircledIcon, useAdded } from "@/components/shared/icons"
import { useEffect, useRef, useState } from "react"
import { ListPlus } from "lucide-react"
import { notify } from "@/components/ui/toast"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { editSong, songKey } from "@/lib/api/songs"
import {
	isMusicLinkUrl,
	isYoutubePlaylistUrl,
	isYoutubeVideoUrl,
	SongEditType,
	type YoutubePlaylistData,
} from "@/lib/api/types"
import { getPlaylistDetails, searchYoutube } from "@/lib/api/videos"
import { addToQueue, songFailed } from "./song-toasts"
import { thumbnailFor } from "./video-card"
import { SearchResults, useYoutubeSearch } from "./search-results"
import { useT } from "@/components/i18n/i18n-provider"
import { Spinner } from "@/components/shared/spinner"

/**
 * Adds a song by URL or free-text search.
 *
 * Typing runs a debounced search and offers the matches directly, so the right
 * song can be picked rather than trusting whatever the top hit happens to be.
 * Submitting without choosing keeps the old behavior of taking the best match.
 * A playlist link is previewed first, then queued whole. So is a Spotify or
 * Apple Music link, whose songs the bot finds on YouTube.
 */
export function AddSongForm({ playerId }: { playerId: string }) {
	const t = useT()
	const [query, setQuery] = useState("")
	const [busy, setBusy] = useState(false)
	const [done, added] = useAdded()
	const containerRef = useRef<HTMLDivElement>(null)

	const [preview, setPreview] = useState<{
		url: string
		playlist: YoutubePlaylistData | null
	} | null>(null)

	const trimmed = query.trim()
	// A Spotify or Apple Music link is previewed and queued like a playlist,
	// even for one song: the bot finds each song on YouTube
	const isMusicLink = isMusicLinkUrl(query)
	const isPlaylist = isYoutubePlaylistUrl(query) || isMusicLink
	const isUrl = isPlaylist || isYoutubeVideoUrl(query)
	const search = useYoutubeSearch(query, !isUrl)
	const playlist = isPlaylist && preview?.url === trimmed ? preview.playlist : null
	const playlistState = !isPlaylist
		? "idle"
		: preview?.url !== trimmed
			? "loading"
			: playlist
				? "idle"
				: "failed"

	// Show what a playlist link holds before committing a few hundred songs
	useEffect(() => {
		if (!isPlaylist) return
		let cancelled = false
		getPlaylistDetails(trimmed).then(result => {
			if (!cancelled) setPreview({ url: trimmed, playlist: result })
		})
		return () => {
			cancelled = true
		}
	}, [trimmed, isPlaylist])

	async function add(url: string, title?: string) {
		setBusy(true)
		search.setOpen(false)
		try {
			if (!(await addToQueue(t, playerId, url, title))) return
			added()
			setQuery("")
			search.clear()
		} finally {
			setBusy(false)
		}
	}

	async function addPlaylist(next: boolean) {
		const url = query.trim()
		setBusy(true)
		try {
			if (await editSong(playerId, SongEditType.AddPlaylist, { url, next })) {
				added()
				mutate(songKey(playerId))
				setQuery("")
				const icon = <ListPlus />
				const cover = playlist?.videos[0] && thumbnailFor(playlist.videos[0].url)
				if (!playlist) {
					notify.success(t("player.addedPlaylistUnknown"), { description: url, icon })
				} else if (isMusicLink && playlist.videos.length === 1) {
					notify.success(t("player.addedToQueue"), { description: playlist.title, icon })
				} else if (isMusicLink) {
					// The bot is still finding the songs on YouTube, and some may not be found
					notify.success(t("player.addingMusicLink"), {
						description: t(next ? "player.addingHintNext" : "player.addingHint", { title: playlist.title }),
						icon,
					})
				} else {
					notify.success(t.plural("player.addedSongs", playlist.videos.length), {
						description: t(next ? "player.fromPlaylistNext" : "player.fromPlaylist", { title: playlist.title }),
						icon,
						cover,
					})
				}
			} else {
				songFailed(t, "player.addPlaylistFailed", () => void addPlaylist(next))
			}
		} finally {
			setBusy(false)
		}
	}

	/** Submitting without picking: a URL goes straight in, anything else resolves to the best match */
	async function submit(event: React.FormEvent) {
		event.preventDefault()
		const value = query.trim()
		if (!value || busy) return
		if (isPlaylist) return addPlaylist(false)
		if (isUrl) return add(value)

		// A loaded dropdown already holds the answer, so do not search again
		if (search.chosen) return add(search.chosen.url, search.chosen.title)

		setBusy(true)
		try {
			const result = await searchYoutube(value)
			await add(result.url, result.title)
		} catch {
			notify.error(t("player.searchFailed"), { description: t("player.searchFailedHint", { query: value }) })
		} finally {
			setBusy(false)
		}
	}

	return (
		<div ref={containerRef} className="relative w-full">
			<form onSubmit={submit} className="flex w-full items-center gap-2">
				<Input
					type="search"
					placeholder={t("player.searchPlaceholder")}
					className="flex-1"
					disabled={busy}
					value={query}
					onChange={event => setQuery(event.target.value)}
					onFocus={() => search.hits.length && search.setOpen(true)}
					onKeyDown={search.onKeyDown}
					autoComplete="off"
					enterKeyHint="search"
					aria-label={t("player.addSong")}
					aria-expanded={search.open}
					aria-controls={search.listId}
					aria-activedescendant={search.activeId}
					aria-autocomplete="list"
					role="combobox"
				/>
				<Button type="submit" loading={busy} size="icon" aria-label={t("player.addToQueue")} title={t("player.addToQueue")}>
					<PlusCircledIcon done={done} />
				</Button>
			</form>

			{search.searching && !search.open && (
				<p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
					<Spinner decorative className="h-4 w-4 lg:h-4 lg:w-4" />
					{t("player.searching")}
				</p>
			)}

			{isPlaylist && (
				<div className="mt-2 flex min-w-0 items-center gap-2 rounded-lg border border-ink/10 bg-ink/5 px-3 py-2 text-sm">
					<span className="min-w-0 flex-1 truncate text-zinc-300">
						{playlistState === "loading" && (
							<span className="flex items-center gap-2">
								<Spinner decorative className="h-4 w-4 lg:h-4 lg:w-4" />
								{t("player.readingPlaylist")}
							</span>
						)}
						{playlistState === "failed" && t("player.playlistFailed")}
						{playlist &&
							`${playlist.title} · ${t.plural("player.songCount", playlist.videos.length)}`}
						{playlist && isMusicLink && (
							<span className="block truncate text-xs text-zinc-500">{t("player.musicLinkNote")}</span>
						)}
					</span>
					<Button
						type="button"
						size="sm"
						variant="secondary"
						disabled={busy || !playlist?.videos.length}
						onClick={() => addPlaylist(true)}
					>
						{t("player.playNext")}
					</Button>
					<Button
						type="button"
						size="sm"
						disabled={busy || !playlist?.videos.length}
						onClick={() => addPlaylist(false)}
					>
						{t("player.addAll")}
					</Button>
				</div>
			)}

			<SearchResults anchor={containerRef} search={search} disabled={busy} onPick={hit => add(hit.url, hit.title)} />
		</div>
	)
}
