"use client"
import { useState } from "react"
import { ChevronRight, Link2 } from "lucide-react"
import useSWR from "swr"
import { useT } from "@/components/i18n/i18n-provider"
import { DataTable } from "@/components/ui/data-table"
import { Empty } from "@/components/ui/empty"
import { Fold } from "@/components/ui/fold"
import { Notice } from "@/components/ui/notice"
import { Pill } from "@/components/ui/pill"
import { Skeleton } from "@/components/ui/skeleton"
import { getLinkedVideos, LINKED_VIDEOS, whyOf } from "@/lib/api/songLinks"
import { SongLinkDialog } from "./song/song-links"

/** For admins: the videos that people linked to another song or reported, to set one for everyone */
export function SongLinksSection() {
	const t = useT()
	const { data: videos, error } = useSWR(LINKED_VIDEOS, getLinkedVideos, { shouldRetryOnError: false })
	const [picked, setPicked] = useState<string | null>(null)
	const [open, setOpen] = useState(false)
	const show = (videoId: string) => {
		setPicked(videoId)
		setOpen(true)
	}
	return (
		<Fold title={t("songLink.listTitle")} hint={<span className="whitespace-normal">{t("songLink.listHint")}</span>} icon={<Link2 />}>
			{error && !videos ? (
				<Notice tone="critical">{t(whyOf(error))}</Notice>
			) : !videos ? (
				<Skeleton className="h-48" />
			) : videos.length === 0 ? (
				<Empty small icon={<Link2 />} title={t("songLink.listEmpty")} />
			) : (
				<DataTable
					rows={videos}
					rowKey={({ videoId }) => videoId}
					searchText={({ videoId, title, song }) => [videoId, title, song?.title, song?.artist].join(" ")}
					sorts={[
						{ id: "at", label: t("songLink.sortLast"), value: ({ at }) => at },
						{ id: "reports", label: t("songLink.sortReports"), value: ({ reports }) => reports },
					]}
					onOpen={({ videoId }) => show(videoId)}
					item={({ videoId, title, song, byAdmin, picks, reports }) => (
						<div className="flex min-w-0 items-center gap-3">
							<div className="min-w-0 flex-1">
								<button type="button" onClick={() => show(videoId)} className="block max-w-full truncate rounded-sm text-left text-sm font-medium text-zinc-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60">{title || videoId}</button>
								<p className="truncate text-xs text-zinc-400">{song ? `${song.title} · ${song.artist}` : t("songLink.none")}</p>
								<div className="mt-1 flex flex-wrap gap-1">
									{byAdmin && <Pill tone="good" className="py-0">{t("songLink.by.admin")}</Pill>}
									{picks > 0 && <Pill plain className="py-0 font-normal">{t.plural("songLink.picks", picks)}</Pill>}
									{reports > 0 && <Pill tone="warning" className="py-0 font-normal">{t.plural("songLink.reports", reports)}</Pill>}
								</div>
							</div>
							<ChevronRight aria-hidden className="size-4 shrink-0 text-zinc-500" />
						</div>
					)}
				/>
			)}
			{picked && <SongLinkDialog videoId={picked} open={open} onOpenChange={setOpen} />}
		</Fold>
	)
}
