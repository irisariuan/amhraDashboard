"use client";
import { DoubleArrowRightIcon } from "@radix-ui/react-icons";
import { notify } from "@/components/ui/toast";
import { mutate } from "swr";
import { Button } from "@/components/ui/button";
import { useVideoDetails } from "@/hooks/use-video-details";
import { editSong, isFetched, songKey } from "@/lib/api/songs";
import { SongEditType, type SongReply } from "@/lib/api/types";
import { FastForward, Music } from "lucide-react";
import { MeshCanvas } from "@/components/shared/mesh-canvas";
import { Empty } from "@/components/ui/empty";
import { Picture } from "@/components/ui/picture";
import { Pill } from "@/components/ui/pill";
import { Spinner } from "@/components/shared/spinner";
import { Waiting, waitingFor } from "./waiting";
import { SongLink } from "./song-link";
import { useT } from "@/components/i18n/i18n-provider"

/** Large album-art-forward now-playing hero. */
export function NowPlaying({
	data,
	playerId,
}: {
	data: SongReply;
	playerId: string;
}) {
	const t = useT();
	// What is on its way is shown in the place it will play in
	const { loading } = data;
	const link = data.song?.link ?? loading?.url;
	const { data: details } = useVideoDetails(link ?? "");
	// The real names where MusicBrainz knows the song, else as the video has them
	const info = data.song ? data.songInfo : null;
	const videoTitle = data.song?.title ?? loading?.title ?? details?.title;
	const title = info?.title ?? videoTitle;
	const release = [info?.album, info?.year].filter(Boolean).join(" · ");
	const art =
		data.song?.thumbnails?.at(-1) ?? details?.thumbnails?.at(-1)?.url;

	const coverAlt = t("player.coverOf", { title: title ?? t("player.currentSong") });
	// Skipping to the song's end only starts the next one
	const skipTo = data.skipToTimestamp;
	const processing = !!skipTo && !!data.song && data.song.duration - skipTo > 1 && !isFetched(data, skipTo);

	async function skipSegment() {
		if (await editSong(playerId, SongEditType.SkipSegment)) {
			notify.success(t("songEdit.skipSegment"), {
				description: data.song?.title,
				icon: <FastForward />,
				cover: art,
			});
		}
		mutate(songKey(playerId));
	}

	if (!link) {
		return (
			<Empty icon={<Music />} title={t("player.nothingPlaying")} className="max-w-full py-6 lg:py-16" />
		);
	}

	return (
		// A compact row on a phone, so the queue stays in reach; a large cover on wide screens
		<div className="flex w-full max-w-full items-center gap-4 text-left lg:w-auto lg:flex-col lg:gap-5 lg:text-center">
			<div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-ink/5 shadow-2xl shadow-shade ring-1 ring-ink/10 sm:h-32 sm:w-32 lg:h-64 lg:w-64 lg:rounded-2xl">
				<Picture src={info?.coverId && `/api/cover/${info.coverId}`} alt={coverAlt}>
					<Picture src={art} alt={coverAlt}>
						<MeshCanvas />
						<Music
							aria-hidden
							className="absolute inset-0 m-auto size-1/3 text-white drop-shadow-[0_1px_4px_rgb(0_0_0/0.5)]"
						/>
					</Picture>
				</Picture>
				{waitingFor(data) && (
					<span className="absolute inset-0 grid place-items-center bg-black/45">
						<Spinner decorative white />
					</span>
				)}
			</div>
			<div className="flex min-w-0 flex-1 flex-col items-start gap-2 lg:max-w-md lg:flex-none lg:items-center">
				<div className="w-full min-w-0">
					<h2 title={info ? videoTitle : undefined} className="line-clamp-2 text-lg font-bold leading-tight sm:text-2xl lg:line-clamp-1">
						<SongLink url={link}>{title ?? t("player.unknownTitle")}</SongLink>
					</h2>
					<a
						href={data.song?.channel ?? details?.channel?.url}
						target="_blank"
						rel="noreferrer"
						className="text-sm text-zinc-400 hover:text-zinc-200"
					>
						{info?.artist ?? details?.channel?.name ?? "\u00a0"}
					</a>
					{release && <p className="mt-1 truncate text-xs text-zinc-500">{release}</p>}
					{info && (
						<div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 lg:justify-center">
							{info.genres.map(genre => (
								<Pill key={genre} plain className="py-0 font-normal">{genre}</Pill>
							))}
							<a href={info.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-zinc-300 hover:underline">
								{t("player.infoFrom", { source: "MusicBrainz" })}
							</a>
						</div>
					)}
				</div>
				<Waiting data={data} />
				{data.skipToTimestamp && (
					<Button
						variant="secondary"
						size="sm"
						onClick={skipSegment}
						disabled={processing}
						title={processing ? t("player.processing") : undefined}
					>
						{t("player.skipNonMusic")}
						<DoubleArrowRightIcon className="ml-1" />
					</Button>
				)}
			</div>
		</div>
	);
}
