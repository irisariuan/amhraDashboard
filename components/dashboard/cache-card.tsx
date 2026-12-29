"use client"
import { useState } from "react"
import useSWR from "swr"
import { Eraser, Music, RefreshCw, Trash2 } from "lucide-react"
import { notify, retry } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { HelpersUnsupported } from "@/lib/api/helpers"
import {
	type CachedSong,
	type CacheError,
	clearCache,
	deleteCached,
	getCache,
	refetchCached,
	videoUrl,
} from "@/lib/api/cache"
import { getVideoDetails } from "@/lib/api/videos"
import { Card } from "@/components/ui/card"
import { ConfirmButton, useConfirm } from "@/components/ui/confirm"
import { actionsColumn, DataTable, LongText, type DataColumn } from "@/components/ui/data-table"
import { Empty } from "@/components/ui/empty"
import { Notice } from "@/components/ui/notice"
import { Pill } from "@/components/ui/pill"
import { SongLink } from "@/components/dashboard/song/song-link"
import { useT } from "@/components/i18n/i18n-provider"
import { formatAgo, formatBytes } from "@/lib/format"
import type { MessageKey } from "@/lib/i18n/translate"
import { HelperRowsSkeleton } from "./skeletons"

/**
 * The songs the bot keeps on disk, on the admin Overview below the proxies:
 * each one with its size, and downloading it again, deleting it, or clearing
 * them all. What is playing or up next is left alone, by the bot itself too.
 */

const ERROR: Record<CacheError, MessageKey> = {
	"not-cached": "cache.error.notCached",
	"in-use": "cache.error.inUse",
	downloading: "cache.error.downloading",
	off: "cache.error.off",
	"too-large": "cache.error.tooLarge",
	"download-failed": "cache.error.download",
	failed: "toast.refused",
}

/** How often (ms) the list is read while a song in it downloads */
const WATCH = 4000

/** Its title. One the bot does not know is looked up, and only for the rows in view: each is a request to YouTube */
function useSongName(song: CachedSong) {
	const url = videoUrl(song.id)
	const { data } = useSWR(song.title ? null : ["video", url], () => getVideoDetails(url), {
		shouldRetryOnError: false,
		revalidateOnFocus: false,
		revalidateIfStale: false,
	})
	return song.title ?? data?.title ?? song.id
}

function SongName({ song }: { song: CachedSong }) {
	return <SongLink url={videoUrl(song.id)}>{useSongName(song)}</SongLink>
}

function SongButtons({
	song,
	fetching,
	onAgain,
	onDelete,
}: {
	song: CachedSong
	/** It is being downloaded again */
	fetching: boolean
	onAgain: (name: string) => void
	onDelete: (name: string) => void
}) {
	const t = useT()
	const name = useSongName(song)
	const busy = fetching || song.state !== "idle"
	return (
		<>
			<Button
				variant="ghost"
				size="icon-sm"
				className="shrink-0 text-zinc-400"
				loading={fetching}
				disabled={busy}
				title={t("cache.refetch")}
				aria-label={t("cache.refetchN", { name })}
				onClick={() => onAgain(name)}
			>
				<RefreshCw aria-hidden />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				className="shrink-0 text-zinc-400"
				disabled={busy}
				title={t("cache.delete")}
				aria-label={t("cache.deleteN", { name })}
				onClick={() => onDelete(name)}
			>
				<Trash2 aria-hidden />
			</Button>
		</>
	)
}

export function CacheCard() {
	const t = useT()
	const { data, error, mutate } = useSWR("/api/admin/cache", getCache, {
		shouldRetryOnError: false,
		refreshInterval: latest => (latest?.songs.some(song => song.state === "downloading") ? WATCH : 0),
	})
	const { ask, box } = useConfirm()
	const [clearing, setClearing] = useState(false)
	const [fetching, setFetching] = useState<ReadonlySet<string>>(new Set())
	const refresh = () => void mutate()

	// An admin without the Operate flag: nothing here is theirs.
	if (error instanceof HelpersUnsupported && error.reason === "forbidden") return null
	if (error instanceof HelpersUnsupported) {
		return (
			<Card title={t("cache.title")}>
				<p className="text-sm text-zinc-400">{t("cache.tooOld")}</p>
			</Card>
		)
	}

	const songs = data?.songs ?? []

	async function clear() {
		setClearing(true)
		const cleared = await clearCache()
		setClearing(false)
		refresh()
		if (!cleared) {
			return notify.error(t("cache.clearFailed"), { description: t("toast.refused"), action: retry(t, () => void clear()) })
		}
		const freed = t("cache.freed", { size: formatBytes(cleared.freedBytes) })
		if (cleared.failed) return notify.warning(t("cache.clearedPartly"), { description: t("cache.clearedPartlyHint") })
		notify.success(t.plural("cache.cleared", cleared.songs), {
			description: cleared.kept ? `${freed} ${t.plural("cache.kept", cleared.kept)}` : freed,
			icon: <Eraser />,
		})
	}

	async function remove(song: CachedSong, name: string) {
		const failed = await deleteCached(song.id)
		refresh()
		if (failed) return notify.error(t("cache.deleteFailed"), { description: t(ERROR[failed]) })
		notify.success(t("cache.deleted"), { description: name, icon: <Trash2 /> })
	}

	async function again(song: CachedSong, name: string) {
		setFetching(all => new Set(all).add(song.id))
		const result = await refetchCached(song.id)
		setFetching(all => new Set([...all].filter(id => id !== song.id)))
		refresh()
		if (result === "done") notify.success(t("cache.refetched"), { description: name, icon: <RefreshCw /> })
		else if (result === "running") notify.info(t("cache.refetching"), { description: name })
		else notify.error(t("cache.refetchFailed"), { description: t(ERROR[result]) })
	}

	const stateOf = (song: CachedSong) => {
		if (song.state === "downloading" || fetching.has(song.id)) return <Pill tone="neutral">{t("cache.stateDownloading")}</Pill>
		return song.state === "in-use" ? <Pill tone="good">{t("cache.stateInUse")}</Pill> : null
	}
	const buttons = (song: CachedSong) => (
		<SongButtons
			song={song}
			fetching={fetching.has(song.id)}
			onAgain={name => void again(song, name)}
			onDelete={name =>
				ask({
					title: t("cache.deleteTitle", { name }),
					body: t("cache.deleteBody"),
					label: t("cache.delete"),
					danger: true,
					yes: () => void remove(song, name),
				})
			}
		/>
	)
	const columns: DataColumn<CachedSong>[] = [
		{
			id: "song",
			header: t("table.colSong"),
			className: "w-full",
			text: song => `${song.title ?? ""} ${song.id}`,
			sort: song => song.title,
			cell: song => (
				<LongText className="min-w-40 font-medium text-zinc-100">
					<SongName song={song} />
				</LongText>
			),
		},
		{ id: "state", header: t("overview.colState"), className: "whitespace-nowrap", cell: song => stateOf(song) ?? "—" },
		{ id: "used", header: t("cache.colUsed"), className: "whitespace-nowrap", cell: song => formatAgo(song.usedAt, t), sort: song => song.usedAt },
		{ id: "size", header: t("cache.colSize"), className: "whitespace-nowrap text-right tabular-nums", cell: song => formatBytes(song.bytes), sort: song => song.bytes },
		actionsColumn(t, buttons),
	]

	return (
		<Card
			title={t("cache.title")}
			action={
				data && (
					<Pill tone="neutral" plain>
						{data.maxBytes ? t("overview.usedOf", { used: formatBytes(data.bytes), max: formatBytes(data.maxBytes) }) : formatBytes(data.bytes)}
					</Pill>
				)
			}
		>
			<p className="text-sm text-zinc-400">{t("cache.intro")}</p>
			{error && !data && <Notice tone="critical" className="mt-3">{t("cache.loadFailed")}</Notice>}
			{!data && !error && <HelperRowsSkeleton />}
			{data && !songs.length && <Empty small icon={<Music />} title={t("cache.empty")} />}
			{songs.length > 0 && (
				<>
					<div className="mt-3">
						<DataTable
							rows={songs}
							columns={columns}
							rowKey={song => song.id}
							searchPlaceholder={t("cache.search")}
							item={song => (
								<div className="flex items-start gap-3">
									<div className="min-w-0 flex-1 space-y-1">
										<p className="text-sm font-medium text-zinc-100 [overflow-wrap:anywhere]">
											<SongName song={song} />
										</p>
										<p className="text-xs text-zinc-500">
											{formatBytes(song.bytes)} · {formatAgo(song.usedAt, t)}
										</p>
										{stateOf(song)}
									</div>
									<div className="flex shrink-0 gap-1">{buttons(song)}</div>
								</div>
							)}
						/>
					</div>
					<div className="mt-4 flex justify-end">
						<ConfirmButton
							label={t("cache.clear")}
							variant="destructive"
							loading={clearing}
							disabled={clearing || songs.every(song => song.state !== "idle")}
							title={t("cache.clearTitle")}
							body={t("cache.clearBody")}
							onConfirm={() => void clear()}
						/>
					</div>
				</>
			)}
			{box}
		</Card>
	)
}
