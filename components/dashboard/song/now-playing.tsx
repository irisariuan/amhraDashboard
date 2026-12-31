"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Component, type CSSProperties, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useOnceLoaded } from "@/hooks/use-once-loaded";
import { useVideoDetails } from "@/hooks/use-video-details";
import type { SongInfo, SongReply, TitleFont } from "@/lib/api/types";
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
import { useLowScreen, useSmallScreen, useWideScreen } from "@/hooks/use-small-screen";
import { logoWidth, useLogoLook } from "@/lib/artist-logo";
import { type CoverFrame, useCoverFrame } from "@/lib/cover-frame";
import { albumCoversOf, turnSquare, useSquare, useTurned } from "@/lib/cover-turn";
import { openAbout, useAboutOpen } from "@/lib/song-about";
import { setTint } from "@/lib/tint";
import { useTitleFont } from "@/lib/title-font";
import { cn } from "@/lib/utils";
import { ArtistLogo, LogoBehind } from "./artist-logo";
import { CoverGlow } from "./cover-glow";
import { useCoverColour } from "@/hooks/use-cover-colour";
import { AROUND_WORDS, useWordMasks } from "@/hooks/use-word-masks";
import { COVER_SPRING } from "./moving-cover";
import { Waiting, waitingFor } from "./waiting";
import { SongLink } from "./song-link";
import { SongLinkDialog } from "./song-links";
import { youtubeId } from "./video-card";
import { WordsGlow } from "./words-glow";
import { useT } from "@/components/i18n/i18n-provider"

/**
 * How much (px) a moving cover is blurred behind the words, from further off to
 * close by: in the shape of the words, so that it gets sharp bit by bit around them. A phone
 * goes without the middle one, for the power. They stand side by side, as a box
 * around them that fades or is masked would leave them nothing to blur.
 */
const BLURS = [5, 12, 26];

/** On a phone the way down to the lists (song-dashboard.tsx) is at the end of the lowest lines */
const BESIDE_ARROW = "max-sm:pr-12";

/** What is only in one of the two layouts comes in once the words are nearly there */
const AFTER = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3, delay: 0.3 } } as const;

/** The glow and blur come once the words are nearly in their place */
const LIGHT = { duration: 0.5, delay: 0.2 } as const;

/** From one square cover to the other. A spring, so that a change of mind halfway turns it round */
const CHANGE = { type: "spring", visualDuration: 0.45, bounce: 0.1, opacity: { duration: 0.35 } } as const;
const COMING = { opacity: 0, scale: 1.12, filter: "blur(14px)" };
const SHOWN = { opacity: 1, scale: 1, filter: "blur(0px)" };
/** Gone only once the other covers it, so that the page does not show through both */
const GOING = { opacity: 0, scale: 0.94, filter: "blur(14px)", transition: { ...CHANGE, opacity: { duration: 0.25, delay: 0.3 } } };

/**
 * The playing song: a large cover and its names or, over a moving cover,
 * large names at the lower left, which leaves the picture clear. An artist with a
 * logo has it there alone, and the song is at the top.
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
	const artistRef = useRef<HTMLAnchorElement & HTMLButtonElement>(null);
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
	const channel = data.song?.channel ?? details?.channel?.url;
	const logo = useLogoLook(info?.artistLogo ?? null, data.nextSongInfo?.artistLogo ?? null);
	const small = useSmallScreen();
	const wide = useWideScreen();
	const low = useLowScreen();
	const place = moving ? (small ? "phone" : low ? "low" : "full") : wide ? "name" : null;
	// One with lines too fine for its place is not shown
	const logoShown = place && logo && logoWidth(logo, place) ? logo : null;
	const ownFont = fontFor(info);
	const ownColour = info?.colour ?? null;
	// The one chosen for a logo goes with it, one set by hand stands without
	const font = useTitleFont(moving && (logoShown || ownFont?.byHand) ? titled(info, ownFont) : null, moving ? titled(data.nextSongInfo, fontFor(data.nextSongInfo)) : null);
	// Which of the three places the words have, for them to move between. Until a logo is there, as if it could be shown: most can
	const layout = !moving ? "beside" : logoShown || logo === undefined ? "apart" : "together";
	const apart = layout === "apart";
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
	const glowing = (moving && frame) || ownPicture;
	const colour = useCoverColour(glowing, moving, ownColour);
	// The page's black or white takes it on too, as long as the player is there and has a song with a cover, or a colour of its own
	const tint = link && (moving || shown.src || ownColour) ? colour : null;
	useEffect(() => setTint(tint), [tint]);
	useEffect(() => () => setTint(null), []);
	const videoId = data.song && link ? youtubeId(link) : null;
	// Stays with the video it was opened for, though the next one starts meanwhile
	const [linking, setLinking] = useState<{ videoId: string; open: boolean } | null>(null);
	const openLink = videoId ? () => { openAbout(false); setLinking({ videoId, open: true }); } : undefined;
	const coverAlt = t("player.coverOf", { title: title ?? t("player.currentSong") });

	if (!link) {
		return (
			<Empty icon={<Music />} title={t("player.nothingPlaying")} className="max-w-full py-6 lg:py-16" />
		);
	}

	return (
		// A compact row on a phone, so the queue stays in reach; a large cover on wide screens
		<div data-apart={apart || undefined} className={cn("peer flex w-full min-w-0 max-w-full text-left", moving ? "flex-col justify-end sm:max-lg:unlow:min-h-[46svh]" : "items-center gap-4 low:gap-3 lg:w-auto lg:flex-col lg:gap-5 lg:text-center")}>
			{linking && <SongLinkDialog videoId={linking.videoId} open={linking.open} onOpenChange={open => setLinking({ ...linking, open })} />}
			<LogoBehind look={place ? null : (logo ?? null)} />
			<div ref={coverRef} className={cn("relative h-24 w-24 shrink-0 sm:h-32 sm:w-32 low:size-28 lg:h-64 lg:w-64 transition-[width,height] duration-500 ease-out motion-reduce:transition-none beside:in-data-lists-away:size-[min(24rem,50vh)]", moving && "hidden")}>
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
			{/* Apart, the song and the artist each have their own glow. Else they are one list, in the order that `order-*` says */}
			<Words {...{ playerId, data }} on={layout === "together"} picture={glowing} end shaded={moving} className="amhra-words" off={cn("amhra-words relative flex min-w-0 flex-col", apart ? "w-full flex-1 justify-between gap-6 low:gap-3" : "flex-1 lg:w-full lg:max-w-md lg:flex-none")}>
				<Words {...{ playerId, data }} on={apart} picture={glowing}>
					{/* Its size is on the outside, as each font has its own to look as large */}
					<div className={cn("min-w-0 max-w-full", moving ? "text-3xl leading-tight tracking-tight sm:text-4xl sm:leading-tight low:text-3xl low:leading-tight lg:text-5xl/[1.1] xl:text-6xl/[1.1]" : "text-lg leading-tight sm:text-2xl sm:leading-tight low:text-xl low:leading-tight")}>
						<Morph of={titleRef} when={layout} words={`${title} ${font?.key}`} transition={COVER_SPRING}>
							{/* With room at its edges for the tails of letters and for tall ones that lean, but not for the top of a line too many */}
							<h2 ref={titleRef} data-words="" title={info ? videoTitle : undefined} style={font?.look} className="amhra-word font-bold transition-colors duration-500 motion-reduce:transition-none">
								<Marquee text={title ?? t("player.unknownTitle")} look={`${moving} ${font?.key}`} className={cn("-mx-[0.3em] -mb-[0.1em] line-clamp-2 px-[0.3em] pb-[0.1em]", !moving && "lg:line-clamp-1")}>
									<SongLink url={link}>{title ?? t("player.unknownTitle")}</SongLink>
								</Marquee>
							</h2>
						</Morph>
					</div>
					{info && (
						<div className={cn("order-2 flex min-w-0 max-w-full items-center gap-2 transition-colors duration-300", apart ? "mt-2 text-sm text-zinc-200" : moving ? `mt-1 text-sm text-zinc-200 ${BESIDE_ARROW}` : "mt-1 text-xs text-zinc-500 lg:justify-center")}>
							{release && (
								<Morph stays of={releaseRef} when={layout} words={release} transition={COVER_SPRING}>
									<span ref={releaseRef} data-words="" className="amhra-word min-w-0"><Marquee text={release} look={moving} /></span>
								</Morph>
							)}
							{/* The video's own names are behind the (i), and over a moving cover, where these lines are all there is, the rest too */}
							<motion.span key={`${link} ${layout}`} {...AFTER} className="flex shrink-0 items-center gap-2">
								{moving && info.genres[0] && <Pill plain data-words="thing" className="bg-page/70 py-0 font-normal text-zinc-100">{info.genres[0]}</Pill>}
								<SongAbout info={info} video={{ url: link, title: videoTitle, channel: details?.channel?.name, channelUrl: channel }} rest={moving} side={layout === "together" ? "top" : "bottom"} onLink={openLink} />
							</motion.span>
						</div>
					)}
					{!moving && (info || openLink) && (
						<motion.div {...AFTER} className="order-2 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 lg:justify-center">
							{info && <Genres info={info} />}
							{info && <Credit info={info} />}
							<WrongSong linked={!!info} onClick={openLink} />
						</motion.div>
					)}
					<Waiting data={data} className={cn("order-2 mt-2", layout === "beside" && "lg:justify-center", layout === "together" && BESIDE_ARROW)} />
				</Words>
				{/* On a phone at the right, as the way down to the lists (song-dashboard.tsx) is at the left */}
				<Words {...{ playerId, data }} on={apart} picture={glowing} end className="max-sm:max-w-[calc(100%-3.5rem)] max-sm:self-end">
					{/* Nothing until the logo is there: the name would only flash up */}
					{!(moving && logo === undefined) && (
						<Morph stays of={artistRef} when={layout} words={`${artist} ${logoShown?.src ?? ""}`} transition={COVER_SPRING}>
							{logoShown && place ? (
								<ArtistLogo ref={artistRef} look={logoShown} name={artist ?? ""} place={place} className={moving ? undefined : "order-1 my-2 self-center"} />
							) : (
								<a ref={artistRef} data-words="" href={channel} target="_blank" rel="noreferrer" className={cn("amhra-word order-1 block max-w-full self-start transition-colors duration-500 motion-reduce:transition-none", moving ? "mt-1 text-base text-zinc-200 hover:text-zinc-100 max-sm:max-w-[calc(100%-3rem)] lg:text-xl" : "text-sm text-zinc-400 hover:text-zinc-200 lg:self-center")}>
									<Marquee text={artist ?? "\u00a0"} look={moving} className="truncate motion-reduce:whitespace-normal" />
								</a>
							)}
						</Morph>
					)}
				</Words>
			</Words>
		</div>
	);
}

/** Keeps the glow of words, and copies of old words (components/shared/morph.tsx), where they were while they fade, as their box gets another place. A class, since only one is told just before the page changes */
class Stay extends Component<{ on: boolean; box: RefObject<HTMLElement | null> }> {
	private all = (what: string) => [...(this.props.box.current?.querySelectorAll<HTMLElement>(`:scope > ${what}`) ?? [])];

	getSnapshotBeforeUpdate(before: { on: boolean }) {
		if (before.on === this.props.on) return null;
		return [...this.all("[data-leaving]"), ...(before.on ? this.all("[data-words-glow]") : [])].map(el => ({ el, was: el.getBoundingClientRect() }));
	}

	componentDidUpdate(_before: unknown, _state: unknown, left: { el: HTMLElement; was: DOMRect }[] | null) {
		// Back before they were gone
		if (this.props.on) for (const el of this.all("[data-words-glow]")) el.style.inset = el.style.width = el.style.height = "";
		for (const { el, was } of left ?? []) {
			const place = el.offsetParent?.getBoundingClientRect();
			if (place) Object.assign(el.style, { inset: `${was.top - place.top}px auto auto ${was.left - place.left}px`, width: `${was.width}px`, height: `${was.height}px` });
		}
	}

	render() {
		return null;
	}
}

/** Words in one box that, while it is `on`, have a glow and a blur in their own shape behind them, over a moving cover. Else it is as `off` says: as if it was not there */
function Words({ playerId, data, on, picture, end, shaded, className, off = "contents", children }: { playerId: string; data: SongReply; on: boolean; picture: CoverFrame | { image: HTMLImageElement } | null; /** Nothing is below them */ end?: boolean; /** They have a shadow */ shaded?: boolean; className?: string; off?: string; children: ReactNode }) {
	const box = useRef<HTMLDivElement>(null);
	const masks = useWordMasks(box, on);
	return (
		<div ref={box} data-end={(on && end) || undefined} data-shaded={shaded || undefined} className={on ? cn("relative isolate flex w-fit min-w-0 max-w-full flex-col items-start", className) : off}>
			<Stay on={on} box={box} />
			{/* It gets stronger with the beat, as the glow of the words does. Under it all the page's own colour, for bright covers */}
			<AnimatePresence initial={false}>
				{on && masks && [
					...BLURS.map((blur, step) => (
						<motion.span key={blur} aria-hidden data-cover-blur data-words-glow initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.35 } }} transition={LIGHT} style={{ "--blur": `calc(${blur}px * (0.4 + 1.2 * var(--beat, 0.42)))`, maskImage: masks.blurs[step], WebkitMaskImage: masks.blurs[step] } as CSSProperties} className={cn("pointer-events-none absolute -z-10 backdrop-blur-(--blur)", AROUND_WORDS, step === 0 && "bg-page/25 in-[.light]:bg-haze/25", step === 1 && "pointer-coarse:hidden", step === 2 && "bg-page/35 in-[.light]:bg-haze/80")} />
					)),
					<motion.div key="glow" data-words-glow initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.35 } }} transition={LIGHT} className="pointer-events-none absolute inset-0 -z-10">
						<WordsGlow playerId={playerId} data={data} picture={picture} words={masks.glow} box={box} />
					</motion.div>,
				]}
			</AnimatePresence>
			{children}
		</div>
	);
}

/** Older bots have it with the logo */
const fontFor = (info: SongInfo | null | undefined) => info?.titleFont ?? (info?.artistLogo?.font ? { ...info.artistLogo.font, byHand: false } : null);

const titled = (info: SongInfo | null | undefined, font: TitleFont | null) => (info && font ? { title: info.title, font } : null);

const Genres = ({ info }: { info: SongInfo }) => info.genres.map(genre => <Pill key={genre} plain className="py-0 font-normal">{genre}</Pill>);

function Credit({ info }: { info: SongInfo }) {
	const t = useT();
	return (
		<a href={info.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-zinc-100 hover:underline">
			{t("player.infoFrom", { source: "MusicBrainz" })}
		</a>
	);
}

/** The way to what the video is linked to, to put it right */
function WrongSong({ linked, onClick }: { linked: boolean; onClick?: () => void }) {
	const t = useT();
	return onClick && (
		<button type="button" onClick={onClick} className="relative rounded-sm underline-offset-2 before:absolute before:-inset-x-2 before:-inset-y-2 hover:text-zinc-100 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60">
			{t(linked ? "songLink.open" : "songLink.openNone")}
		</button>
	);
}

/** An (i) with the names the video itself has, in place of which the real ones are shown, and with `rest` what else is known of the song. A double tap on the cover opens it too (moving-cover.tsx) */
function SongAbout({ info, video, rest, side, onLink }: { onLink?: () => void; info: SongInfo; video: { url: string; title?: string; channel?: string; channelUrl?: string }; rest: boolean; side: "top" | "bottom" }) {
	const t = useT();
	const open = useAboutOpen();
	// Another song's does not open with it
	useEffect(() => () => openAbout(false), []);
	return (
		<HoverCard openDelay={150} open={open} onOpenChange={openAbout}>
			<HoverCardTrigger asChild>
				<button type="button" data-words="thing" data-no-tooltip aria-label={t("player.about")} className="amhra-icon-button amhra-word relative grid size-6 shrink-0 place-items-center rounded-full hover:text-zinc-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 before:absolute before:-inset-2">
					<Info aria-hidden className="size-4" />
				</button>
			</HoverCardTrigger>
			<HoverCardContent align="start" side={side} className="text-left text-sm">
				{video.title && <a href={video.url} target="_blank" rel="noreferrer" className="block leading-snug text-zinc-200 [overflow-wrap:anywhere] hover:underline">{video.title}</a>}
				{video.channelUrl && <a href={video.channelUrl} target="_blank" rel="noreferrer" className="mt-1 block text-zinc-400 [overflow-wrap:anywhere] hover:text-zinc-200">{video.channel ?? t("player.artistChannel")}</a>}
				{rest && (
					<div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-zinc-400">
						<Genres info={info} />
						<Credit info={info} />
						<WrongSong linked onClick={onLink} />
					</div>
				)}
			</HoverCardContent>
		</HoverCard>
	);
}
