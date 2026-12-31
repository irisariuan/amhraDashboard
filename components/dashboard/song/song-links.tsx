"use client"
import { type FormEvent, type ReactNode, useState } from "react"
import { Check, Flag, Link2Off, RotateCcw, Search, UsersRound } from "lucide-react"
import useSWR, { useSWRConfig } from "swr"
import { useT } from "@/components/i18n/i18n-provider"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import { Input } from "@/components/ui/input"
import { Notice } from "@/components/ui/notice"
import { Picture } from "@/components/ui/picture"
import { Pill } from "@/components/ui/pill"
import { Popup } from "@/components/ui/popup"
import { Segmented } from "@/components/ui/segmented"
import { Skeleton } from "@/components/ui/skeleton"
import { notify, retry } from "@/components/ui/toast"
import { getSongLinks, LINKED_VIDEOS, type LinkOption, type LinkSong, linksKey, saySongLink, searchSongs, setSongLink, type SongLinks, whyOf } from "@/lib/api/songLinks"
import { thumbnailFor, VideoThumb } from "./video-card"

const BY = { admin: "songLink.by.admin", you: "songLink.by.you", people: "songLink.by.people", auto: "songLink.by.auto" } as const

/**
 * What a video is linked to in the music database, and the ways to put that right: saying that it is wrong, picking
 * another song that people picked, or searching for it. An admin can do so for everyone.
 */
export function SongLinkDialog({ videoId, open, onOpenChange }: { videoId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
	const t = useT()
	return (
		<Popup open={open} onOpenChange={onOpenChange} title={t("songLink.title")} description={t("songLink.body")} className="max-w-xl">
			{/* Its searches and choices are for this video alone */}
			<Links key={videoId} videoId={videoId} />
		</Popup>
	)
}

function Links({ videoId }: { videoId: string }) {
	const t = useT()
	const { mutate: mutateAll } = useSWRConfig()
	const { data: links, error, mutate } = useSWR(linksKey(videoId), () => getSongLinks(videoId), { shouldRetryOnError: false, revalidateOnFocus: false })
	const [forAll, setForAll] = useState<boolean | null>(null)
	// What is being saved: a recording, or what a button does
	const [saving, setSaving] = useState<string | null>(null)

	if (!links) return error ? <Notice tone="critical">{t(whyOf(error))}</Notice> : <Skeleton className="h-72" />

	const { video, song, by, canLink, canSet, set } = links
	// Without a Discord user there is only that for an admin
	const everyone = canSet && (forAll ?? !canLink)
	const locked = !everyone && (!canLink || set)
	const others = links.options.filter(option => option.recording !== song?.recording)

	async function save(what: string, change: () => Promise<SongLinks>, done: string) {
		setSaving(what)
		try {
			await mutate(await change(), { revalidate: false })
			notify.success(done)
			// The player, its lyrics and the admins' list show it too
			void mutateAll(key => (typeof key === "string" ? key.startsWith("/api/song/get/") || key === LINKED_VIDEOS : Array.isArray(key) && key[0] === "lyrics"))
		} catch (error) {
			notify.error(t("common.saveFailed"), { description: t(whyOf(error)), action: retry(t, () => void save(what, change, done)) })
		}
		setSaving(null)
	}
	const pick = ({ recording, title }: LinkSong) =>
		void save(recording, () => (everyone ? setSongLink(videoId, recording) : saySongLink(videoId, { pick: recording })), t(everyone ? "songLink.savedForAll" : "songLink.saved", { title }))
	const pickButton = (option: LinkSong) =>
		(everyone ? set && song?.recording === option.recording : links.mine === option.recording) ? (
			<Pill tone="good" className="py-0">{t("songLink.picked")}</Pill>
		) : (
			<Button variant="outline" size="sm" className="shrink-0" icon={<Check aria-hidden className="size-4" />} loading={saving === option.recording} disabled={locked || saving !== null} aria-label={t("songLink.pickName", { title: option.title, artist: option.artist })} onClick={() => pick(option)}>
				{t("songLink.pick")}
			</Button>
		)

	return (
		<div className="grid min-w-0 grid-cols-1 gap-5">
			<div className="flex min-w-0 items-center gap-3">
				<VideoThumb src={thumbnailFor(`https://www.youtube.com/watch?v=${video.id}`)} />
				<div className="min-w-0">
					<p className="line-clamp-2 text-sm font-medium [overflow-wrap:anywhere]">{video.title}</p>
					{video.channel && <p className="truncate text-xs text-zinc-500">{video.channel}</p>}
				</div>
			</div>

			{canSet && canLink && (
				<Segmented aria-label={t("songLink.for")} value={everyone} onChange={setForAll} options={[{ value: false, label: t("songLink.forMe") }, { value: true, label: t("songLink.forAll") }]} className="justify-self-start" />
			)}
			{!canLink && !canSet && <Notice>{t("songLink.error.noDiscord")}</Notice>}
			{!everyone && canLink && set && <Notice>{t("songLink.error.admin")}</Notice>}

			{!locked && !everyone && <p className="-mt-2 text-xs text-zinc-500">{t("songLink.counts")}</p>}

			<Part title={t("songLink.now")}>
				<div className="rounded-xl border border-ink/5 bg-panel p-3">
					{song ? (
						<Song song={song} tags={by && <Pill plain className="py-0 font-normal">{t(BY[by])}</Pill>} />
					) : (
						<p className="flex items-center gap-2 text-sm text-zinc-400"><Link2Off aria-hidden className="size-4 shrink-0" />{t(set ? "songLink.noneByAdmin" : "songLink.none")}</p>
					)}
					<div className="mt-3 flex flex-wrap gap-2 empty:hidden">
						{song && !locked && (everyone ? !set : links.mine !== song.recording) && (
							<Button variant="outline" size="sm" icon={<Check aria-hidden className="size-4" />} loading={saving === song.recording} disabled={saving !== null} onClick={() => pick(song)}>
								{t(everyone ? "songLink.setThis" : "songLink.right")}
							</Button>
						)}
						{song && !locked && (
							<Button variant="outline" size="sm" icon={<Flag aria-hidden className="size-4" />} loading={saving === "wrong"} disabled={saving !== null} onClick={() => void save("wrong", () => (everyone ? setSongLink(videoId, null) : saySongLink(videoId, { wrong: song.recording })), t(everyone ? "songLink.unlinked" : "songLink.reported"))}>
								{t(everyone ? "songLink.unlink" : "songLink.wrong")}
							</Button>
						)}
						{(everyone ? set : links.mine || links.reported.length > 0) && (
							<Button variant="ghost" size="sm" icon={<RotateCcw aria-hidden className="size-4" />} loading={saving === "undo"} disabled={saving !== null} onClick={() => void save("undo", () => (everyone ? setSongLink(videoId, undefined) : saySongLink(videoId, { pick: null })), t("songLink.undone"))}>
								{t(everyone ? "songLink.leave" : "songLink.undo")}
							</Button>
						)}
					</div>
				</div>
			</Part>

			{others.length > 0 && (
				<Part title={t("songLink.others")}>
					<Songs songs={others} tags={option => <OptionTags option={option} reported={links.reported.includes(option.recording)} />} end={pickButton} />
				</Part>
			)}

			{links.canSearch ? <Find links={links} end={pickButton} /> : <Notice>{t("songLink.error.off")}</Notice>}
		</div>
	)
}

/** How it came to be in the list, and what people say of it */
function OptionTags({ option: { recommended, auto, picks, reports }, reported }: { option: LinkOption; reported: boolean }) {
	const t = useT()
	return (
		<>
			{recommended && !reported && <Pill tone="good" className="py-0">{t("songLink.recommended")}</Pill>}
			{auto && <Pill plain className="py-0 font-normal">{t("songLink.by.auto")}</Pill>}
			{picks > 0 && <Pill icon={<UsersRound aria-hidden className="size-3" />} className="py-0 font-normal">{t.plural("songLink.picks", picks)}</Pill>}
			{reported ? <Pill tone="warning" className="py-0 font-normal">{t("songLink.youReported")}</Pill> : reports > 0 && <Pill tone="warning" className="py-0 font-normal">{t.plural("songLink.reports", reports)}</Pill>}
		</>
	)
}

function Find({ links: { video, guess }, end }: { links: SongLinks; end: (song: LinkSong) => ReactNode }) {
	const t = useT()
	const [title, setTitle] = useState(guess.title)
	const [artist, setArtist] = useState(guess.artist)
	const [asked, setAsked] = useState<{ title: string; artist: string } | null>(null)
	const { data: found, error, isLoading, mutate } = useSWR(asked && ["song-search", video.id, asked.title, asked.artist], () => searchSongs(video.id, asked!.title, asked!.artist), { shouldRetryOnError: false, revalidateOnFocus: false, revalidateIfStale: false })

	function search(event: FormEvent) {
		event.preventDefault()
		const next = { title: title.trim(), artist: artist.trim() }
		if (!next.title && !next.artist) return
		// The same once more, after it failed
		if (error && asked?.title === next.title && asked.artist === next.artist) return void mutate()
		setAsked(next)
	}
	return (
		<Part title={t("songLink.search")}>
			<form onSubmit={search} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
				<Input value={title} maxLength={200} onChange={event => setTitle(event.target.value)} placeholder={t("songLink.songTitle")} aria-label={t("songLink.songTitle")} />
				<Input value={artist} maxLength={200} onChange={event => setArtist(event.target.value)} placeholder={t("songLink.artist")} aria-label={t("songLink.artist")} />
				<Button type="submit" icon={<Search aria-hidden className="size-4" />} loading={isLoading} disabled={!title.trim() && !artist.trim()}>{t("songLink.find")}</Button>
			</form>
			<p className="text-xs text-zinc-500">{t("songLink.searchHint")}</p>
			{error ? (
				<Notice live tone="critical">{t(whyOf(error))}</Notice>
			) : isLoading ? (
				<Skeleton className="h-40" />
			) : found && (found.length ? <Songs songs={found} end={end} /> : <p role="status" className="text-sm text-zinc-500">{t("songLink.noneFound")}</p>)}
		</Part>
	)
}

function Songs<S extends LinkSong>({ songs, tags, end }: { songs: S[]; tags?: (song: S) => ReactNode; end: (song: S) => ReactNode }) {
	return <DataTable rows={songs} rowKey={({ recording }) => recording} searchLabel={false} item={song => <Song song={song} tags={tags?.(song)} end={end(song)} />} />
}

/** A song with its album's cover */
export function Song({ song: { title, artist, album, year, coverId, url }, tags, end }: { song: LinkSong; tags?: ReactNode; end?: ReactNode }) {
	const release = [album, year].filter(Boolean).join(" · ")
	return (
		<div className="flex min-w-0 items-center gap-3">
			<span className="relative block size-12 shrink-0 overflow-hidden rounded-md bg-ink/5 ring-1 ring-ink/10">
				<Picture src={coverId && `/api/cover/${coverId}`} lazy><MeshCanvas /></Picture>
			</span>
			<div className="min-w-0 flex-1 text-left">
				<a href={url} target="_blank" rel="noreferrer" className="block rounded-sm text-sm font-medium text-zinc-100 [overflow-wrap:anywhere] underline-offset-2 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60">{title}</a>
				<p className="text-xs text-zinc-400 [overflow-wrap:anywhere]">{artist}</p>
				{release && <p className="text-xs text-zinc-500 [overflow-wrap:anywhere]">{release}</p>}
				{tags && <div className="mt-1 flex flex-wrap items-center gap-1 empty:hidden">{tags}</div>}
			</div>
			{end}
		</div>
	)
}

function Part({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="grid min-w-0 grid-cols-1 gap-2">
			<h3 className="text-sm font-medium">{title}</h3>
			{children}
		</section>
	)
}
