"use client"
import { useRef, useState } from "react"
import useSWR from "swr"
import { getLyrics } from "@/lib/api/videos"

/** How often to ask for the sources still to come, and how many times */
const MORE_MS = 3000
const MORE_ASKS = 8

export const lyricsKey = (playerId: string, lang: string, link: string | null, query: string | null, source: string | null) =>
	["lyrics", playerId, lang, link, query, source] as const

/**
 * Lyrics for the track playing in a guild.
 *
 * Keyed by the track link as well as the guild, so a song change fetches anew
 * instead of showing the previous song's words. Lyrics for a given track never
 * change, so it only asks again while the bot says that sources are still to come.
 */
export function useLyrics(
	playerId: string,
	/** Subtitles in this language come first, such as `zh-TW` */
	lang: string,
	link: string | null,
	query: string | null,
	source: string | null,
) {
	const [more, setMore] = useState(false)
	const asks = useRef({ key: "", count: 0 })
	const { data, error, isLoading } = useSWR(
		link || query ? lyricsKey(playerId, lang, link, query, source) : null,
		() => getLyrics(playerId, lang, query ?? undefined, source ?? undefined),
		{
			revalidateOnFocus: false,
			shouldRetryOnError: false,
			refreshInterval: more ? MORE_MS : 0,
			onSuccess: (latest, key) => {
				asks.current = { key, count: asks.current.key === key ? asks.current.count + 1 : 0 }
				setMore(Boolean(latest.more) && asks.current.count < MORE_ASKS)
			},
		},
	)
	return { data: data ?? null, error, isLoading }
}
