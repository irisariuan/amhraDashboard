"use client";
import { motion, useReducedMotion } from "framer-motion";
import { type RefObject, useState } from "react";
import { useVideoDetails } from "@/hooks/use-video-details";
import type { SongReply } from "@/lib/api/types";
import { Music } from "lucide-react";
import { MeshCanvas } from "@/components/shared/mesh-canvas";
import { Empty } from "@/components/ui/empty";
import { Picture } from "@/components/ui/picture";
import { Pill } from "@/components/ui/pill";
import { Spinner } from "@/components/shared/spinner";
import { Segmented } from "@/components/ui/segmented";
import { chooseCover, COVERS, coversOf, coverShown, useCoverChoice } from "@/lib/cover-choice";
import { cn } from "@/lib/utils";
import { CoverGlow } from "./cover-glow";
import { COVER_SPRING } from "./moving-cover";
import { Waiting, waitingFor } from "./waiting";
import { SongLink } from "./song-link";
import { useT } from "@/components/i18n/i18n-provider"

/** Large album-art-forward now-playing hero. */
export function NowPlaying({
	data,
	playerId,
	moving,
	coverRef,
}: {
	data: SongReply;
	playerId: string;
	/** The moving cover fills the page: no small one is needed, and small words have to stand out from it */
	moving: boolean;
	/** Where the moving cover grows out of */
	coverRef: RefObject<HTMLDivElement | null>;
}) {
	const t = useT();
	// What is on its way is shown in the place it will play in
	const { loading } = data;
	const link = data.song?.link ?? loading?.url;
	const { data: details } = useVideoDetails(link ?? "");
	// The real names where MusicBrainz knows the song, else as the video has them
	const info = data.song ? data.songInfo : null;
	const covers = coversOf(info, useReducedMotion());
	const cover = coverShown(useCoverChoice(), covers);
	const videoTitle = data.song?.title ?? loading?.title ?? details?.title;
	const title = info?.title ?? videoTitle;
	const release = [info?.album, info?.year].filter(Boolean).join(" · ");
	const art =
		data.song?.thumbnails?.at(-1) ?? details?.thumbnails?.at(-1)?.url;
	// What the glow takes its colours from. New each time, as the next song's cover comes in the same element
	const [picture, setPicture] = useState<{ image: HTMLImageElement } | null>(null);
	const showPicture = (image: HTMLImageElement) => setPicture({ image });
	const coverAlt = t("player.coverOf", { title: title ?? t("player.currentSong") });

	if (!link) {
		return (
			<Empty icon={<Music />} title={t("player.nothingPlaying")} className="max-w-full py-6 lg:py-16" />
		);
	}

	return (
		// A compact row on a phone, so the queue stays in reach; a large cover on wide screens
		<div className="flex w-full max-w-full items-center gap-4 text-left lg:w-auto lg:flex-col lg:gap-5 lg:text-center">
			<div ref={coverRef} className={cn("relative h-24 w-24 shrink-0 sm:h-32 sm:w-32 lg:h-64 lg:w-64", moving && "hidden")}>
				{/* Fades as the moving cover (moving-cover.tsx) grows out of this one, and comes back with it */}
				<div className="absolute inset-0 -z-10 opacity-[calc(1-var(--cover-open,0))]">
					<CoverGlow playerId={playerId} data={data} picture={picture} />
				</div>
				<div data-cover-frame className="relative h-full w-full overflow-hidden rounded-xl bg-ink/5 shadow-2xl shadow-shade ring-1 ring-ink/10 lg:rounded-2xl">
				<Picture src={cover === "original" ? null : info?.coverId && `/api/cover/${info.coverId}`} alt={coverAlt} onShow={showPicture}>
					<Picture src={art} alt={coverAlt} onShow={showPicture}>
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
			</div>
			<motion.div layout="position" layoutDependency={moving} transition={COVER_SPRING} className="flex min-w-0 flex-1 flex-col items-start gap-2 lg:max-w-md lg:flex-none lg:items-center">
				<div className="w-full min-w-0">
					<h2 title={info ? videoTitle : undefined} className="line-clamp-2 text-lg font-bold leading-tight sm:text-2xl lg:line-clamp-1">
						<SongLink url={link}>{title ?? t("player.unknownTitle")}</SongLink>
					</h2>
					<a
						href={data.song?.channel ?? details?.channel?.url}
						target="_blank"
						rel="noreferrer"
						className={cn("text-sm text-zinc-400 hover:text-zinc-200", moving && "text-zinc-200 hover:text-zinc-100")}
					>
						{info?.artist ?? details?.channel?.name ?? "\u00a0"}
					</a>
					{release && <p className={cn("mt-1 truncate text-xs text-zinc-500", moving && "text-zinc-300")}>{release}</p>}
					{info && (
						<div className={cn("mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 lg:justify-center", moving && "text-zinc-300")}>
							{info.genres.map(genre => (
								<Pill key={genre} plain className="py-0 font-normal">{genre}</Pill>
							))}
							<a href={info.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-zinc-100 hover:underline">
								{t("player.infoFrom", { source: "MusicBrainz" })}
							</a>
						</div>
					)}
				</div>
				{covers.length > 1 && (
					<Segmented
						small
						wrap
						// The next best one shown can be chosen too, for other songs
						keeps
						aria-label={t("player.cover")}
						value={cover}
						onChange={chooseCover}
						options={COVERS.map(value => ({ value, label: t(`player.cover.${value}`), disabled: !covers.includes(value) }))}
					/>
				)}
				<Waiting data={data} />
			</motion.div>
		</div>
	);
}
