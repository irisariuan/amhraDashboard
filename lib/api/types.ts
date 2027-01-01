import type { MessageKey } from "@/lib/i18n/translate"

// Shapes returned by the Amhra bot server. See docs/API.md for the full contract.

export interface QueueItem {
	url: string
	repeating: boolean
	/** Seconds to resume from: set on a track a scheduled play cut in over */
	seek?: number
}

/** A song the radio picked, waiting for the queue to run out. */
export interface RadioSong {
	url: string
	title: string
	channel?: string
	/** Null or absent when the length was not known */
	durationMs?: number | null
	/** Why it was picked: "Because you played …" or "New from …" */
	reason?: string
}

/** A video set to cut in at a given time. See docs/API.md, "Scheduled plays". */
export interface ScheduledPlay {
	id: string
	url: string
	title: string
	/** Epoch milliseconds it was scheduled for */
	at: number
	/** When it will actually cut in: later than `at` when the warning went out late */
	fireAt: number
	/** The ten-second warning is out and it can still be stopped */
	warning: boolean
	/** Being started; a premiere retries for a few minutes until it is live */
	starting: boolean
	/** An upcoming premiere, timed to its start */
	premiere: boolean
	createdBy: string
	/** The queue it cuts in on. Absent on older bots, which only have queue 1 */
	queue?: number
}

export interface LoadingSong {
	url: string
	title: string | null
	/** Epoch milliseconds, by the bot's clock */
	since: number
	/** What the download is busy with (lib/voice/stallPlan.ts in the bot); null when that is not known */
	stage: string | null
}

export interface MovingCover {
	square?: string
	tall?: string
}

/** An artist's name in their own lettering, from Apple Music */
export interface ArtistLogo {
	/** For /api/cover/logo?src= */
	path: string
	width: number
	height: number
	/** How the bot's model would set the song's name beside it. Null when no model that sees pictures was asked. Newer bots have it in `SongInfo.titleFont` */
	font: TitleFont | null
}

/** How a song's name is set over a moving cover */
export interface TitleFont {
	/** One of FAMILIES (lib/title-font.ts), or "added:<id>" */
	family: string
	weight: number
	/** Degrees it leans */
	slant: number
	/** em between letters */
	spacing: number
	/** What there is to know of one that an admin added, to get it at /api/fonts/<id>/<version>/font.css */
	added?: { id: string; version: string; weights: number[]; variable: boolean; italic: boolean; hand: boolean }
}

/** What MusicBrainz has on the playing song (amhra lib/songInfo.ts) */
export interface SongInfo {
	title: string
	artist: string
	album: string | null
	year: number | null
	genres: string[]
	/** For /api/cover/<id>; null when its album has no cover there */
	coverId: string | null
	/** Its album's moving cover on Apple Music, for /api/cover/moving?src=. Absent on older bots */
	movingCover?: MovingCover | null
	/** Those of its other editions that look different. Absent on older bots */
	otherMovingCovers?: MovingCover[]
	/** Its other editions' normal covers, for /api/cover/edition?src=. Absent on older bots */
	otherCovers?: string[]
	/** Absent on older bots */
	artistLogo?: ArtistLogo | null
	/** That of the logo or, `byHand`, the one an admin set for the artist, who may have no logo. Absent on older bots */
	titleFont?: (TitleFont & { byHand: boolean }) | null
	/** The player's colour, "#rrggbb", where an admin set one for the album. Absent on older bots */
	colour?: string | null
	/** Its page on MusicBrainz */
	url: string
}

export interface SongReply {
	/** The same of the song that plays next, to have its covers ready. Absent on older bots */
	nextSongInfo?: SongInfo | null
	song: {
		link: string
		channel?: string
		duration: number
		title?: string
		thumbnails: string[]
		startFrom: number
		startTime: number
	} | null
	/** Null until it is found, and where there is no sure match. Absent on older bots */
	songInfo?: SongInfo | null
	/** The song being fetched to play, while nothing plays yet. Absent on older bots */
	loading?: LoadingSong | null
	/** The song stands still at `song.startFrom` until its audio comes. Absent on older bots */
	stalled?: { since: number } | null
	/**
	 * How far the song is fetched, in its own milliseconds: it cannot be moved
	 * to there or beyond yet. Null once all of it is there; absent on older bots
	 */
	fetchedMs?: number | null
	queue: QueueItem[]
	/**
	 * What the radio plays once the queue is empty, next first; empty while it
	 * is off. Absent on a bot that puts its picks in the queue
	 */
	radioQueue?: RadioSong[]
	volume: number
	isPlaying: boolean
	history: string[]
	paused: boolean
	pausedInMs: number
	pausedTimestamp: number
	isMuting: boolean
	loop: boolean
	autoSuggest: boolean
	/** Skips non-music parts by itself. Absent on a bot that cannot be told to from here */
	autoSkip?: boolean
	/** Where the non-music part that plays now ends, in seconds */
	skipToTimestamp: number | null
	/** The song's non-music parts, each from and to in seconds. Absent on older bots */
	nonMusic?: [number, number][]
	/** How long the seam between two tracks is mixed over, in milliseconds */
	crossfadeMs: number
	/** The shorter fade used when a track is skipped rather than ending */
	skipFadeMs: number
	/** Queue 1's playback speed, 0 to 10; the song clock runs this fast. Absent on older bots */
	speed?: number
	/** Absent on a bot that predates scheduling */
	schedules?: ScheduledPlay[]
	/** Tracks playing on top of the queue. Absent on a bot that predates mixing */
	mix?: Mix
	/**
	 * Every queue, queue 1 first, each a lane of the editor in the same shape.
	 * Absent on a bot from before queues were equal
	 */
	queues?: MixTrack[]
	/**
	 * The other bots in voice channels of this server, beside the one whose
	 * player this is. Absent on a bot without helpers
	 */
	helpers?: HelperPlaying[]
	/** When this reply arrived, by this browser's clock; set by `getSong`, not the bot */
	receivedAt?: number
}

/** A song on a queue's lane. See docs/API.md, "Mix". */
export interface MixSong {
	/** Null when the bot queued it without looking it up, as `/play` does */
	title: string | null
	url: string
	/** Null when the bot did not know the video's length */
	durationMs: number | null
	/**
	 * Silence before it in place of the track's gap, set by where it was
	 * dropped on the timeline. Null or absent: the track's gap.
	 */
	gapBeforeMs?: number | null
}

/** A queue as a lane: one song at a time, then the next after its gap. */
export interface MixTrack {
	/** The queue's number, as a string: "1" and up. What the edits name it by */
	id: string
	/** Linear, like the player's volume: 1 is 100%. The queue's own level, under the bot's */
	volume: number
	/** Its playback speed, 0 to 10: `playing.positionMs` moves this fast. Absent on older bots */
	speed?: number
	/** Paused on its own. Absent on older bots */
	paused?: boolean
	/** Standing still until its audio comes. Absent on older bots */
	stalled?: boolean
	/** Silence between one song ending and the next starting */
	gapMs: number
	/** Songs that end go to the back of the track's queue */
	loop: boolean
	playing: (MixSong & { positionMs: number }) | null
	/** Being downloaded to play next */
	loading: MixSong | null
	queue: MixSong[]
	/** Until the next song starts, while the track waits out its gap */
	dueInMs: number | null
}

export interface Mix {
	/** The queue song's own volume within the mix, under the player's volume */
	mainVolume: number
	/** The bot's cap on tracks at once. Absent, with `tracks`, on a bot from before tracks */
	maxTracks?: number
	tracks?: MixTrack[]
}

/** The bot's cap on tracks, for a bot that does not say */
export const MAX_MIX_TRACKS = 8

export interface Account {
	id: string
	type: "anonymous" | "web"
	displayName: string | null
	permission: number
	/** Holds the whole of web admin */
	isAdmin: boolean
	/**
	 * The pieces of web admin held: all of them for a full admin, some for an
	 * account trusted with part of the bot. Missing from a bot too old to split
	 * them, where `isAdmin` says it all.
	 */
	adminFlags?: string[]
}

/** Whether an account holds one piece of web admin. */
export function holdsAdminFlag(account: Account, flag: string) {
	return account.adminFlags ? account.adminFlags.includes(flag) : account.isAdmin
}

/** Whether an account holds any piece of web admin. */
export function holdsAnyAdminFlag(account: Account) {
	return account.adminFlags ? account.adminFlags.length > 0 : account.isAdmin
}

export interface Suggestion {
	url: string
	title: string
	durationInSec: number
	channel?: string
	/** Why it is suggested: "Because you played …" or "New from …". */
	reason?: string
}

export enum SongEditType {
	Pause = "pause",
	Resume = "resume",
	Skip = "skip",
	Stop = "stop",
	AddSong = "addSong",
	AddPlaylist = "addPlaylist",
	SetTime = "setTime",
	RemoveSong = "removeSong",
	SetVolume = "setVolume",
	SetCrossfade = "setCrossfade",
	SetQueue = "setQueue",
	Quit = "quit",
	Mute = "mute",
	Unmute = "unmute",
	Loop = "loop",
	SkipSegment = "skipSegment",
	AutoSuggest = "autoSuggest",
	RemoveRadioSong = "removeRadioSong",
	AutoSkip = "autoSkip",
	SetMainVolume = "setMainVolume",
	SetSpeed = "setSpeed",
	AddMixTrack = "addMixTrack",
	RemoveMixTrack = "removeMixTrack",
	SetMixTrack = "setMixTrack",
	SkipMixTrack = "skipMixTrack",
	AddMixSong = "addMixSong",
	RemoveMixSong = "removeMixSong",
	MoveMixSong = "moveMixSong",
}

export interface YoutubeVideoData {
	id: string
	url: string
	title: string
	durationInSec: number
	channel: {
		name: string
		url: string
	}
	thumbnails: { url: string }[]
}

/** A playlist's contents, from /api/getPlaylistDetail */
export interface YoutubePlaylistData {
	url: string
	title: string
	videos: YoutubeVideoData[]
}

export type SearchResult = Pick<
	YoutubeVideoData,
	"url" | "title" | "durationInSec"
> & {
	/** Every hit the bot returned, best match first */
	results: SearchHit[]
	/** Where to go on for more (`from`), null at the end. Missing from older bots */
	next?: number | null
}

/** One row of the live search dropdown. */
export interface SearchHit {
	url: string
	title: string
	durationInSec: number
	channel: string
	thumbnail: string | null
}

export type LogLevel = "debug" | "info" | "warn" | "error"

/** A line of the bot's log (amhra lib/log/entry.ts). */
export interface Log {
	/** Goes up with every line. Missing from older bots */
	id?: number
	/** Epoch milliseconds */
	time: number
	level: LogLevel
	/** Which part of the bot it is about: a key of LogAreas, or one newer than this dashboard */
	area: string
	message: string
	guildId?: string
	guildName?: string
	/** An error's stack, or the rest of a long message */
	detail?: string
	/** How often the line came, when more than once */
	count?: number
	/** When it last came, with `count` */
	lastTime?: number
}

export const LogLevels: Record<LogLevel, MessageKey> = {
	debug: "log.level.debug",
	info: "log.level.info",
	warn: "log.level.warn",
	error: "log.level.error",
}

export const LogAreas: Record<string, MessageKey> = {
	bot: "log.area.bot",
	commands: "log.area.commands",
	player: "log.area.player",
	download: "log.area.download",
	voice: "log.area.voice",
	assistant: "log.area.assistant",
	helpers: "log.area.helpers",
	dashboard: "log.area.dashboard",
	update: "log.area.update",
	data: "log.area.data",
}

export interface Guild {
	id: string
	name: string
}

/** A player the account may open: one bot's, in one voice channel */
export interface PlayerChoice {
	id: string
	guildName: string | null
	channelName: string | null
	/** It is in the voice channel they are in */
	mine: boolean
}

export interface PlayerList {
	content: PlayerChoice[]
	/** The account's Discord user is known; absent on older bots */
	linked?: boolean
	/** The voice channel they are in, null in none; absent on older bots */
	voice?: {
		guildName: string
		channelName: string | null
		/** These three are absent on bots that can't be sent to a channel from here */
		guildId?: string
		channelId?: string
		/** A bot can be sent there */
		canJoin?: boolean
	} | null
}

const YOUTUBE_HOSTS = new Set([
	"youtube.com",
	"www.youtube.com",
	"m.youtube.com",
	"music.youtube.com",
	"youtu.be",
])

function youtubeUrl(text: string): URL | null {
	try {
		const url = new URL(text.trim())
		return YOUTUBE_HOSTS.has(url.hostname) ? url : null
	} catch {
		return null
	}
}

/** A link to one video, in any of the forms the bot accepts */
export function isYoutubeVideoUrl(text: string): boolean {
	const url = youtubeUrl(text)
	if (!url) return false
	if (url.hostname === "youtu.be") return url.pathname.length > 1
	return (
		(url.pathname === "/watch" && url.searchParams.has("v")) ||
		/^\/(shorts|live|embed)\/[\w-]+/.test(url.pathname)
	)
}

/** A playlist page link; a watch link inside a playlist counts as a video */
export function isYoutubePlaylistUrl(text: string): boolean {
	const url = youtubeUrl(text)
	const list = url?.searchParams.get("list")
	// Mixes and personal lists (RD…, LL…, WL…) cannot be read by the bot
	return url?.pathname === "/playlist" && !!list && !/^(RD|UL|LL|WL)/.test(list)
}

/**
 * A Spotify or Apple Music link to a song, album or playlist. The bot finds
 * each song on YouTube, so it is queued like a playlist. Mirrors
 * lib/musicLinkPlan.ts in the bot.
 */
export function isMusicLinkUrl(text: string): boolean {
	const value = text.trim()
	if (/^spotify:(track|album|playlist):[A-Za-z0-9]{22}$/.test(value)) return true
	if (!/^https?:\/\//i.test(value)) return false
	let url: URL
	try {
		url = new URL(value)
	} catch {
		return false
	}
	const parts = url.pathname.split("/").filter(Boolean)
	if (url.hostname === "spotify.link" || url.hostname === "spotify.app.link") return true
	if (url.hostname === "open.spotify.com" || url.hostname === "play.spotify.com") {
		while (parts[0] && (/^intl-/i.test(parts[0]) || parts[0] === "embed")) parts.shift()
		// Old links name the owner: /user/{name}/playlist/{id}
		if (parts[0] === "user" && parts[2] === "playlist") parts.splice(0, 2)
		const [kind, id] = parts
		return ["track", "album", "playlist"].includes(kind) && /^[A-Za-z0-9]{22}$/.test(id ?? "")
	}
	if (["music.apple.com", "geo.music.apple.com", "itunes.apple.com", "embed.music.apple.com"].includes(url.hostname)) {
		if (parts[0] && /^[a-z]{2}$/i.test(parts[0])) parts.shift()
		const kind = parts[0]
		const id = parts.at(-1)
		if (!id || parts.length < 2) return false
		const songInAlbum = url.searchParams.get("i")
		if (kind === "album") return (!!songInAlbum && /^\d+$/.test(songInAlbum)) || /^\d+$/.test(id.replace(/^id/, ""))
		if (kind === "song") return /^\d+$/.test(id.replace(/^id/, ""))
		if (kind === "playlist") return /^pl\.[A-Za-z0-9-]+$/.test(id)
	}
	return false
}

/** Synced lyric line; `time` is milliseconds from the start of the track */
export interface LyricLine {
	time: number
	text: string
}

export interface Lyrics {
	id: number
	trackName: string
	artistName: string
	albumName: string | null
	duration: number | null
	instrumental: boolean
	plain: string | null
	synced: LyricLine[] | null
	/** Who YouTube Music has them from, such as Musixmatch; absent on older bots */
	credit?: string | null
}

/** One place that has lyrics for a song */
export interface LyricsSource {
	id: string
	kind: "lrclib" | "youtube-music" | "captions"
	/** Whether its lines follow the song */
	synced: boolean
	/** The rest is for a video's subtitles. A language code, such as `pt-BR` */
	language?: string
	/** What the uploader called them */
	label?: string | null
	/** Made by YouTube's speech recognition */
	auto?: boolean
}

export interface LyricsReply {
	/** The track these lyrics were looked up for; null for a pure search */
	link: string | null
	content: Lyrics | null
	/**
	 * Milliseconds the synced times were already moved by: the playing song's
	 * own delay for this source, or the bot-wide default when it has none
	 */
	delayMs?: number
	/** Everything that has lyrics for it; absent on older bots */
	sources?: LyricsSource[]
	/** The one `content` is from; null when there is none */
	source?: string | null
	/** Some sources have yet to answer; asking again brings them */
	more?: boolean
	/** They picked a source before, and the bot tries it first; absent on older bots */
	picked?: boolean
}

export interface LyricsDelayReply {
	link: string
	delayMs: number
}

/** Another bot, a helper or the main one, in another voice channel of the same server */
export interface HelperPlaying {
	/** To open its player by; absent on a bot from before helpers had a page */
	playerId?: string
	botId: string
	name: string | null
	/** Its picture on Discord; absent on older bots */
	avatarUrl?: string | null
	channelId: string
	channelName: string | null
	nowPlaying: string | null
	/** That song's link; absent on older bots */
	nowPlayingUrl?: string | null
	queueLength: number
}
