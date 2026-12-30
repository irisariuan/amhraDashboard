"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { type CSSProperties, type RefObject, useEffect, useRef, useState } from "react";
import { useOnceLoaded } from "@/hooks/use-once-loaded";
import { useVideoDetails } from "@/hooks/use-video-details";
import type { SongInfo, SongReply } from "@/lib/api/types";
import { Info, Music } from "lucide-react";
import { Marquee } from "@/components/shared/marquee";
import { Morph } from "@/components/shared/morph";
import { MeshCanvas } from "@/components/shared/mesh-canvas";
import { Empty } from "@/components/ui/empty";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Picture } from "@/components/ui/picture";
import { Pill } from "@/components/ui/pill";
import { Spinner } from "@/components/shared/spinner";
import { coversOf, coverShown, useCoverChoice } from "@/lib/cover-choice";
import { useCoverFrame } from "@/lib/cover-frame";
import { albumCoversOf, turnSquare, useSquare, useTurned } from "@/lib/cover-turn";
import { openAbout, useAboutOpen } from "@/lib/song-about";
import { setTint } from "@/lib/tint";
import { cn } from "@/lib/utils";
import { CoverGlow } from "./cover-glow";
import { useCoverColour } from "@/hooks/use-cover-colour";
import { AROUND_WORDS, useWordMasks } from "@/hooks/use-word-masks";
import { COVER_SPRING } from "./moving-cover";
import { Waiting, waitingFor } from "./waiting";
import { SongLink } from "./song-link";
import { WordsGlow } from "./words-glow";
import { useT } from "@/components/i18n/i18n-provider"

/**
 * How much (px) a moving cover is blurred behind the words, from further off to
 * close by: in the shape of the words, so that it gets sharp bit by bit around them. A phone
 * goes without the middle one, for the power. They stand side by side, as a box
 * around them that fades or is masked would leave them nothing to blur.
 */
const BLURS = [5, 12, 26];

/** On a phone the way down to the lists (song-dashboard.tsx) is at the end of these lines */
const BESIDE_ARROW = "max-sm:mr-12";

/** What is only in one of the two layouts comes in once the words are nearly there */
const AFTER = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3, delay: 0.3 } } as const;

/** From one square cover to the other. A spring, so that a change of mind halfway turns it round */
const CHANGE = { type: "spring", visualDuration: 0.45, bounce: 0.1, opacity: { duration: 0.35 } } as const;
const COMING = { opacity: 0, scale: 1.12, filter: "blur(14px)" };
const SHOWN = { opacity: 1, scale: 1, filter: "blur(0px)" };
/** Gone only once the other covers it, so that the page does not show through both */
const GOING = { opacity: 0, scale: 0.94, filter: "blur(14px)", transition: { ...CHANGE, opacity: { duration: 0.25, delay: 0.3 } } };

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
	const kind = useSquare(link, info, cover === "original");
	const albumCovers = albumCoversOf(info);
	const albumCover = useTurned(info, "album", albumCovers);
	const videoTitle = data.song?.title ?? loading?.title ?? details?.title;
	const title = info?.title ?? videoTitle;
	const artist = info?.artist ?? details?.channel?.name;
	const release = [info?.album, info?.year].filter(Boolean).join(" · ");
	const art =
		data.song?.thumbnails?.at(-1) ?? details?.thumbnails?.at(-1)?.url;
	// Each comes over the last one, be it of another kind, edition or song
	const shown = useOnceLoaded({ src: kind === "album" ? albumCover : art, kind, art });
	const shownKey = shown.src ?? "none";
	// What the glow takes its colours from. The last few, as one that comes back before it was gone is not told again
	const [pictures, setPictures] = useState<{ of: string; image: HTMLImageElement }[]>([]);
	const ownPicture = pictures.find(({ of }) => of === shownKey) ?? null;
	const showPicture = (image: HTMLImageElement) => setPictures(last => [{ of: shownKey, image }, ...last.filter(({ of }) => of !== shownKey)].slice(0, 4));
	// The other one is fetched ahead, to be there when the switch is used
	const other = !info?.coverId ? null : kind === "album" ? art : albumCover;
	useEffect(() => {
		if (other) new Image().src = other;
	}, [other]);
	// And the one that a click goes to
	const following = albumCovers[kind === "original" ? 0 : albumCovers.indexOf(albumCover!) + 1];
	useEffect(() => {
		if (following) new Image().src = following;
	}, [following]);
	const frame = useCoverFrame();
	const wordsRef = useRef<HTMLDivElement>(null);
	const masks = useWordMasks(wordsRef, moving);
	const glowing = (moving && frame) || ownPicture;
	const colour = useCoverColour(glowing, moving);
	// The page's black or white takes it on too, as long as the player is there and has a song
	const tint = link ? colour : null;
	useEffect(() => setTint(tint), [tint]);
	useEffect(() => () => setTint(null), []);
	const coverAlt = t("player.coverOf", { title: title ?? t("player.currentSong") });

	if (!link) {
		return (
			<Empty icon={<Music />} title={t("player.nothingPlaying")} className="max-w-full py-6 lg:py-16" />
		);
	}

	return (
		// A compact row on a phone, so the queue stays in reach; a large cover on wide screens
		<div className={cn("flex w-full min-w-0 max-w-full text-left", moving ? "flex-col justify-end sm:max-lg:min-h-[46svh]" : "items-center gap-4 lg:w-auto lg:flex-col lg:gap-5 lg:text-center")}>
			<div ref={coverRef} className={cn("relative h-24 w-24 shrink-0 sm:h-32 sm:w-32 lg:h-64 lg:w-64 transition-[width,height] duration-500 ease-out motion-reduce:transition-none lg:in-data-lists-away:size-[min(24rem,50vh)]", moving && "hidden")}>
				{/* Fades as the moving cover (moving-cover.tsx) grows out of this one, and comes back with it */}
				<div className="absolute inset-0 -z-10 opacity-[calc(1-var(--cover-open,0))]">
					<AnimatePresence initial={false}>
						<motion.div key={shownKey} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
							<CoverGlow playerId={playerId} data={data} picture={ownPicture} />
						</motion.div>
					</AnimatePresence>
				</div>
				<div data-cover-frame className="relative h-full w-full overflow-hidden rounded-xl bg-ink/5 shadow-2xl shadow-shade ring-1 ring-ink/10 lg:rounded-2xl">
				{/* The one comes over the other, which blurs away beneath it */}
				<AnimatePresence initial={false}>
					<motion.div key={shownKey} data-cover={shown.kind} className="absolute inset-0" initial={still ? { opacity: 0 } : COMING} animate={SHOWN} exit={still ? { opacity: 0 } : GOING} transition={CHANGE}>
						<Picture src={shown.kind === "album" ? shown.src : null} alt={coverAlt} onShow={showPicture} className="opacity-100! transition-none">
							<Picture src={shown.art} alt={coverAlt} onShow={showPicture} className="opacity-100! transition-none">
								<MeshCanvas />
								<Music
									aria-hidden
									className="absolute inset-0 m-auto size-1/3 text-white drop-shadow-[0_1px_4px_rgb(0_0_0/0.5)]"
								/>
							</Picture>
						</Picture>
					</motion.div>
				</AnimatePresence>
				{info && albumCovers.length + Number(!!art) > 1 && albumCovers.length > 0 && (
					<button type="button" aria-label={t("player.anotherCover")} title={t("player.anotherCover")} onClick={() => turnSquare(link, info, kind, !!art)} className="absolute inset-0 rounded-[inherit] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300/60" />
				)}
				{waitingFor(data) && (
					<span className="absolute inset-0 grid place-items-center bg-black/45">
						<Spinner decorative white />
					</span>
				)}
				</div>
			</div>
			<div ref={wordsRef} data-shaded={moving || undefined} className={cn("amhra-words relative isolate min-w-0", moving ? "w-fit max-w-full" : "flex-1 lg:w-full lg:max-w-md lg:flex-none")}>
				{/* It gets stronger with the beat, as the glow of the words does. Under it all the page's own colour, for bright covers */}
				<AnimatePresence initial={false}>
					{moving && masks && [
						...BLURS.map((blur, step) => (
							<motion.span key={blur} aria-hidden data-cover-blur initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} style={{ "--blur": `calc(${blur}px * (0.4 + 1.2 * var(--beat, 0.42)))`, maskImage: masks.blurs[step], WebkitMaskImage: masks.blurs[step] } as CSSProperties} className={cn("pointer-events-none absolute -z-10 backdrop-blur-(--blur)", AROUND_WORDS, step === 0 && "bg-page/25 in-[.light]:bg-haze/25", step === 1 && "pointer-coarse:hidden", step === 2 && "bg-page/35 in-[.light]:bg-haze/80")} />
						)),
						<motion.div key="glow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} className="pointer-events-none absolute inset-0 -z-10">
							<WordsGlow playerId={playerId} data={data} picture={glowing} words={masks.glow} box={wordsRef} />
						</motion.div>,
					]}
				</AnimatePresence>
				<Morph of={titleRef} when={moving} words={title} transition={COVER_SPRING}>
					{/* With room at its edges for the tails of letters, but not for the top of a line too many */}
					<h2
						ref={titleRef}
						data-words=""
						title={info ? videoTitle : undefined}
						className={cn("font-bold leading-tight", "amhra-word transition-colors duration-500 motion-reduce:transition-none", moving ? "text-3xl tracking-tight sm:text-4xl lg:text-5xl/[1.1] xl:text-6xl/[1.1]" : "text-lg sm:text-2xl")}
					>
						<Marquee text={title ?? t("player.unknownTitle")} look={moving} className={cn("-mx-[0.1em] -mb-[0.1em] line-clamp-2 px-[0.1em] pb-[0.1em]", !moving && "lg:line-clamp-1")}>
							<SongLink url={link}>{title ?? t("player.unknownTitle")}</SongLink>
						</Marquee>
					</h2>
				</Morph>
				<Morph of={artistRef} when={moving} words={artist} transition={COVER_SPRING}>
					<a
						ref={artistRef}
						data-words=""
						href={data.song?.channel ?? details?.channel?.url}
						target="_blank"
						rel="noreferrer"
						className={cn("inline-block max-w-full", moving && "max-sm:max-w-[calc(100%-3rem)]", "amhra-word transition-colors duration-500 motion-reduce:transition-none", moving ? "mt-1 text-base text-zinc-200 hover:text-zinc-100 lg:text-xl" : "text-sm text-zinc-400 hover:text-zinc-200")}
					>
						<Marquee text={artist ?? "\u00a0"} look={moving} className="truncate motion-reduce:whitespace-normal" />
					</a>
				</Morph>
				{info && (
					<div className={cn("mt-1 flex min-w-0 items-center gap-2 transition-colors duration-300", moving ? `text-sm text-zinc-200 ${BESIDE_ARROW}` : "text-xs text-zinc-500 lg:justify-center")}>
						{release && (
							<Morph of={releaseRef} when={moving} words={release} transition={COVER_SPRING}>
								<span ref={releaseRef} data-words="" className="amhra-word min-w-0"><Marquee text={release} look={moving} /></span>
							</Morph>
						)}
						{/* Three lines are all there is over a moving cover; the rest is behind the (i) */}
						{moving && (
							<motion.span key={link} {...AFTER} className="flex shrink-0 items-center gap-2">
								{info.genres[0] && <Pill plain data-words="thing" className="bg-page/70 py-0 font-normal text-zinc-100">{info.genres[0]}</Pill>}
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
				<Waiting data={data} className={cn("mt-2", moving ? BESIDE_ARROW : "lg:justify-center")} />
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
				<button type="button" data-words="thing" aria-label={t("player.about")} className="amhra-icon-button amhra-word relative grid size-6 shrink-0 place-items-center rounded-full hover:text-zinc-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 before:absolute before:-inset-2">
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
