"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { type CSSProperties, type RefObject, useEffect, useRef, useState } from "react";
import { useVideoDetails } from "@/hooks/use-video-details";
import type { SongInfo, SongReply } from "@/lib/api/types";
import { Info, Music } from "lucide-react";
import { Morph } from "@/components/shared/morph";
import { MeshCanvas } from "@/components/shared/mesh-canvas";
import { Empty } from "@/components/ui/empty";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Picture } from "@/components/ui/picture";
import { Pill } from "@/components/ui/pill";
import { Spinner } from "@/components/shared/spinner";
import { coversOf, coverShown, useCoverChoice } from "@/lib/cover-choice";
import { useCoverFrame } from "@/lib/cover-frame";
import { albumCoversOf, turnCover, useTurned } from "@/lib/cover-turn";
import { openAbout, useAboutOpen } from "@/lib/song-about";
import { cn } from "@/lib/utils";
import { CoverGlow } from "./cover-glow";
import { OUTLINED, useOutline } from "@/hooks/use-outline";
import { COVER_SPRING } from "./moving-cover";
import { Waiting, waitingFor } from "./waiting";
import { SongLink } from "./song-link";
import { useT } from "@/components/i18n/i18n-provider"

// Behind words over a moving cover. A filter and no text-shadow, which their boxes cut off at the edges
const SHADOW = "transition-[filter,color] duration-500 motion-reduce:transition-none";
/**
 * Blurs a moving cover behind the words: each a little more, and nearer to them,
 * than the one before, so that it gets sharp bit by bit and no edge shows.
 * They stand side by side, as a box around them that fades or is masked would
 * leave them nothing to blur. A phone goes without the middle one, for the power.
 */
const BLURS = [
	{ blur: 5, near: "mask-x-from-70% mask-x-to-100% mask-t-from-45% mask-t-to-100% max-lg:mask-b-from-80% max-lg:mask-b-to-100%" },
	{ blur: 12, near: "pointer-coarse:hidden mask-x-from-65% mask-x-to-95% mask-t-from-40% mask-t-to-85% max-lg:mask-b-from-75% max-lg:mask-b-to-95%" },
	{ blur: 26, near: "mask-x-from-60% mask-x-to-88% mask-t-from-35% mask-t-to-70% max-lg:mask-b-from-70% max-lg:mask-b-to-90%" },
];
const SHADED = "drop-shadow-[0_1px_7px_var(--color-page)]";

/** What is only in one of the two layouts comes in once the words are nearly there */
const AFTER = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3, delay: 0.3 } } as const;

type Kind = "original" | "album";

/** From one square cover to the other. A spring, so that a change of mind halfway turns it round */
const CHANGE = { type: "spring", visualDuration: 0.45, bounce: 0.1, opacity: { duration: 0.35 } } as const;
const COMING = { opacity: 0, scale: 1.12, filter: "blur(14px)" };
const SHOWN = { opacity: 1, scale: 1, filter: "blur(0px)" };
/** Gone only once the other covers it, so that the page does not show through both */
const GOING = { opacity: 0, scale: 0.94, filter: "blur(14px)", transition: { ...CHANGE, opacity: { duration: 0.3, delay: 0.2 } } };

/**
 * The playing song: a large cover and its names or, over a moving cover,
 * large names at the lower left, which leaves the picture clear.
 */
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
	const titleRef = useRef<HTMLHeadingElement>(null);
	const artistRef = useRef<HTMLAnchorElement>(null);
	const releaseRef = useRef<HTMLSpanElement>(null);
	// What is on its way is shown in the place it will play in
	const { loading } = data;
	const link = data.song?.link ?? loading?.url;
	const { data: details } = useVideoDetails(link ?? "");
	// The real names where MusicBrainz knows the song, else as the video has them
	const info = data.song ? data.songInfo : null;
	const still = useReducedMotion();
	const covers = coversOf(info, still);
	const cover = coverShown(useCoverChoice(), covers);
	// What the square shows: the moving cover grows out of the album's
	const kind = cover !== "original" && info?.coverId ? "album" : "original";
	const albumCovers = albumCoversOf(info);
	const albumCover = useTurned(info, "album", albumCovers);
	// Another edition's cover comes over the last one as another kind does
	const shownCover = kind === "album" ? albumCover! : kind;
	const videoTitle = data.song?.title ?? loading?.title ?? details?.title;
	const title = info?.title ?? videoTitle;
	const artist = info?.artist ?? details?.channel?.name;
	const release = [info?.album, info?.year].filter(Boolean).join(" · ");
	const art =
		data.song?.thumbnails?.at(-1) ?? details?.thumbnails?.at(-1)?.url;
	// What the glow takes its colours from. New each time, as the next song's cover comes in the same element
	const [pictures, setPictures] = useState<Partial<Record<Kind, { image: HTMLImageElement }>>>({});
	const showPicture = (of: Kind) => (image: HTMLImageElement) => setPictures(now => ({ ...now, [of]: { image } }));
	// The other one is fetched ahead, to be there when the switch is used
	const other = !info?.coverId ? null : kind === "album" ? art : albumCover;
	useEffect(() => {
		if (other) new Image().src = other;
	}, [other]);
	// And the one that a click goes to
	const following = kind === "album" && albumCovers.length > 1 ? albumCovers[(albumCovers.indexOf(albumCover!) + 1) % albumCovers.length] : null;
	useEffect(() => {
		if (following) new Image().src = following;
	}, [following]);
	const frame = useCoverFrame();
	const wordsRef = useRef<HTMLDivElement>(null);
	const outline = useOutline(wordsRef, moving);
	const coverAlt = t("player.coverOf", { title: title ?? t("player.currentSong") });

	if (!link) {
		return (
			<Empty icon={<Music />} title={t("player.nothingPlaying")} className="max-w-full py-6 lg:py-16" />
		);
	}

	return (
		// A compact row on a phone, so the queue stays in reach; a large cover on wide screens
		<div className={cn("flex w-full min-w-0 max-w-full text-left", moving ? "flex-col justify-end max-lg:min-h-[46svh]" : "items-center gap-4 lg:w-auto lg:flex-col lg:gap-5 lg:text-center")}>
			<div ref={coverRef} className={cn("relative h-24 w-24 shrink-0 sm:h-32 sm:w-32 lg:h-64 lg:w-64", moving && "hidden")}>
				{/* Fades as the moving cover (moving-cover.tsx) grows out of this one, and comes back with it */}
				<div className="absolute inset-0 -z-10 opacity-[calc(1-var(--cover-open,0))]">
					<AnimatePresence initial={false}>
						<motion.div key={shownCover} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
							<CoverGlow playerId={playerId} data={data} picture={pictures[kind] ?? null} />
						</motion.div>
					</AnimatePresence>
				</div>
				<div data-cover-frame className="relative h-full w-full overflow-hidden rounded-xl bg-ink/5 shadow-2xl shadow-shade ring-1 ring-ink/10 lg:rounded-2xl">
				{/* The one comes over the other, which blurs away beneath it */}
				<AnimatePresence initial={false}>
					<motion.div key={shownCover} data-cover={kind} className="absolute inset-0" initial={still ? { opacity: 0 } : COMING} animate={SHOWN} exit={still ? { opacity: 0 } : GOING} transition={CHANGE}>
						<Picture src={kind === "album" ? albumCover : null} alt={coverAlt} onShow={showPicture("album")}>
							<Picture src={art} alt={coverAlt} onShow={showPicture(kind)}>
								<MeshCanvas />
								<Music
									aria-hidden
									className="absolute inset-0 m-auto size-1/3 text-white drop-shadow-[0_1px_4px_rgb(0_0_0/0.5)]"
								/>
							</Picture>
						</Picture>
					</motion.div>
				</AnimatePresence>
				{kind === "album" && info && albumCovers.length > 1 && (
					<button type="button" aria-label={t("player.anotherCover")} title={t("player.anotherCover")} onClick={() => turnCover(info, "album")} className="absolute inset-0 rounded-[inherit] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300/60" />
				)}
				{waitingFor(data) && (
					<span className="absolute inset-0 grid place-items-center bg-black/45">
						<Spinner decorative white />
					</span>
				)}
				</div>
			</div>
			<div ref={wordsRef} className={cn("relative isolate min-w-0", moving ? "w-fit max-w-full" : "flex-1 lg:w-full lg:max-w-md lg:flex-none")}>
				{/* It gets stronger with the beat, as the glow over it does */}
				<AnimatePresence initial={false}>
					{moving && BLURS.map(({ blur, near }) => (
						<motion.span key={blur} aria-hidden data-cover-blur initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} style={{ "--blur": `calc(${blur}px * (0.4 + 1.2 * var(--beat, 0.42)))` } as CSSProperties} className={cn("pointer-events-none absolute -inset-x-1/3 -bottom-10 -top-28 lg:-bottom-5 -z-10 backdrop-blur-(--blur) mask-intersect", near)} />
					))}
				</AnimatePresence>
				{/* The page's own colour, soft behind the words, for bright covers */}
				<span aria-hidden className={cn("pointer-events-none absolute -inset-x-10 -bottom-5 -top-8 -z-10 rounded-[3rem] bg-page/60 opacity-0 blur-2xl transition-opacity duration-500 motion-reduce:transition-none", moving && "opacity-100")} />
				{/* And in it the cover's, with the beat, as around a small cover. It wraps around the words */}
				<AnimatePresence initial={false}>
					{moving && outline && (
						<motion.div key={`beat ${frame?.src}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} style={{ maskImage: outline ?? "none", WebkitMaskImage: outline ?? "none" }} className={cn("pointer-events-none absolute -z-10 overflow-clip", OUTLINED)}>
							<CoverGlow playerId={playerId} data={data} picture={frame ?? pictures[kind] ?? null} strong className="inset-0" onBeat={strength => wordsRef.current?.style.setProperty("--beat", strength.toFixed(3))} />
						</motion.div>
					)}
				</AnimatePresence>
				<Morph of={titleRef} when={moving} words={title} transition={COVER_SPRING}>
					{/* With room at its edges for the tails of letters, but not for the top of a line too many */}
					<h2
						ref={titleRef}
						data-words=""
						title={info ? videoTitle : undefined}
						className={cn("-mx-[0.1em] -mb-[0.1em] line-clamp-2 px-[0.1em] pb-[0.1em] font-bold leading-tight", SHADOW, moving && SHADED, moving ? "text-3xl tracking-tight sm:text-4xl lg:text-5xl/[1.1] xl:text-6xl/[1.1]" : "text-lg sm:text-2xl lg:line-clamp-1")}
					>
						<SongLink url={link}>{title ?? t("player.unknownTitle")}</SongLink>
					</h2>
				</Morph>
				<Morph of={artistRef} when={moving} words={artist} transition={COVER_SPRING}>
					<a
						ref={artistRef}
						data-words=""
						href={data.song?.channel ?? details?.channel?.url}
						target="_blank"
						rel="noreferrer"
						className={cn("inline-block max-w-full", SHADOW, moving && SHADED, moving ? "mt-1 text-base text-zinc-200 hover:text-zinc-100 lg:text-xl" : "text-sm text-zinc-400 hover:text-zinc-200")}
					>
						{artist ?? "\u00a0"}
					</a>
				</Morph>
				{info && (
					<div data-words="row" className={cn("mt-1 flex min-w-0 items-center gap-2 transition-colors duration-300", moving ? "text-sm text-zinc-300" : "text-xs text-zinc-500 lg:justify-center")}>
						{release && (
							<Morph of={releaseRef} when={moving} words={release} transition={COVER_SPRING}>
								<span ref={releaseRef} className={cn("min-w-0 truncate", SHADOW, moving && SHADED)}>{release}</span>
							</Morph>
						)}
						{/* Three lines are all there is over a moving cover; the rest is behind the (i) */}
						{moving && (
							<motion.span key={link} {...AFTER} className="flex shrink-0 items-center gap-2">
								{info.genres[0] && <Pill plain className="py-0 font-normal">{info.genres[0]}</Pill>}
								<SongAbout info={info} videoTitle={videoTitle} />
							</motion.span>
						)}
					</div>
				)}
				{!moving && info && (
					<motion.div {...AFTER} className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 lg:justify-center">
						<Genres info={info} />
						<Credit info={info} />
					</motion.div>
				)}
				<Waiting data={data} className={cn("mt-2", !moving && "lg:justify-center")} />
			</div>
		</div>
	);
}

const Genres = ({ info }: { info: SongInfo }) => info.genres.map(genre => <Pill key={genre} plain className="py-0 font-normal">{genre}</Pill>);

function Credit({ info }: { info: SongInfo }) {
	const t = useT();
	return (
		<a href={info.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-zinc-100 hover:underline">
			{t("player.infoFrom", { source: "MusicBrainz" })}
		</a>
	);
}

/** An (i) with what else is known of the song. A double tap on the cover opens it too (moving-cover.tsx) */
function SongAbout({ info, videoTitle }: { info: SongInfo; videoTitle?: string }) {
	const t = useT();
	const open = useAboutOpen();
	// Another song's does not open with it
	useEffect(() => () => openAbout(false), []);
	return (
		<HoverCard openDelay={150} open={open} onOpenChange={openAbout}>
			<HoverCardTrigger asChild>
				<button type="button" aria-label={t("player.about")} className="amhra-icon-button relative grid size-6 shrink-0 place-items-center rounded-full hover:text-zinc-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 before:absolute before:-inset-2">
					<Info aria-hidden className="size-4" />
				</button>
			</HoverCardTrigger>
			<HoverCardContent align="start" side="top" className="text-left text-sm">
				{videoTitle && <p className="mb-2 text-zinc-300">{videoTitle}</p>}
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-zinc-400">
					<Genres info={info} />
					<Credit info={info} />
				</div>
			</HoverCardContent>
		</HoverCard>
	);
}
