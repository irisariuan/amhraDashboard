"use client";
import { DoubleArrowRightIcon } from "@radix-ui/react-icons";
import { notify } from "@/components/ui/toast";
import { mutate } from "swr";
import { Button } from "@/components/ui/button";
import { useVideoDetails } from "@/hooks/use-video-details";
import { editSong, songKey } from "@/lib/api/songs";
import { SongEditType, type SongReply } from "@/lib/api/types";
import Image from "next/image";
import { useT } from "@/components/i18n/i18n-provider"

/** Large album-art-forward now-playing hero. */
export function NowPlaying({
	data,
	guildId,
}: {
	data: SongReply;
	guildId: string;
}) {
	const t = useT();
	const { data: details } = useVideoDetails(data.song?.link ?? "");
	const art =
		data.song?.thumbnails?.at(-1) ?? details?.thumbnails?.at(-1)?.url;

	async function skipSegment() {
		if (await editSong(guildId, SongEditType.SkipSegment)) {
			notify.message(t("player.skippedNonMusic"));
		}
		mutate(songKey(guildId));
	}

	if (!data.song) {
		return (
			<div className="flex max-w-full flex-col items-center justify-center gap-4 py-6 text-center lg:py-16">
				<div className="grid h-28 w-28 place-items-center rounded-2xl bg-ink/5 text-zinc-600 lg:h-48 lg:w-48">
					<MusicGlyph />
				</div>
				<p className="text-zinc-500 italic">
					{t("player.nothingPlaying")}
				</p>
			</div>
		);
	}

	const coverSize =
		"h-24 w-24 rounded-xl sm:h-32 sm:w-32 lg:h-64 lg:w-64 lg:rounded-2xl";

	return (
		// A compact row on a phone, so the queue stays in reach; a large cover on wide screens
		<div className="flex w-full max-w-full items-center gap-4 text-left lg:w-auto lg:flex-col lg:gap-5 lg:text-center">
			<div className="relative shrink-0">
				{art ? (
					<Image
						src={art}
						alt={t("player.coverOf", { title: data.song.title ?? t("player.currentSong") })}
						width={256}
						height={256}
						className={`${coverSize} object-cover shadow-2xl shadow-shade ring-1 ring-ink/10`}
					/>
				) : (
					<div
						className={`${coverSize} grid place-items-center bg-ink/5 text-zinc-600`}
					>
						<MusicGlyph />
					</div>
				)}
			</div>
			<div className="flex min-w-0 flex-1 flex-col items-start gap-2 lg:max-w-md lg:flex-none lg:items-center">
				<div className="w-full min-w-0">
					<h2 className="line-clamp-2 text-lg font-bold leading-tight sm:text-2xl lg:line-clamp-1">
						{data.song.title ?? t("player.unknownTitle")}
					</h2>
					<a
						href={data.song.channel}
						target="_blank"
						rel="noreferrer"
						className="text-sm text-zinc-400 hover:text-zinc-200"
					>
						{details?.channel?.name ?? "\u00a0"}
					</a>
				</div>
				{data.skipToTimestamp && (
					<Button variant="secondary" size="sm" onClick={skipSegment}>
						{t("player.skipNonMusic")}
						<DoubleArrowRightIcon className="ml-1" />
					</Button>
				)}
			</div>
		</div>
	);
}

function MusicGlyph() {
	return (
		<svg width="56" height="56" viewBox="0 0 24 24" fill="none" aria-hidden>
			<path
				d="M9 18V5l12-2v13"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<circle
				cx="6"
				cy="18"
				r="3"
				stroke="currentColor"
				strokeWidth="1.5"
			/>
			<circle
				cx="18"
				cy="16"
				r="3"
				stroke="currentColor"
				strokeWidth="1.5"
			/>
		</svg>
	);
}
