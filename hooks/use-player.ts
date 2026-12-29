"use client"
import { useEffect, useState } from "react"
import useSWR, { useSWRConfig } from "swr"
import { getSong, receiveSong, songKey } from "@/lib/api/songs"
import type { SongReply } from "@/lib/api/types"
import { useLive } from "./use-live"

/** Live player state for a guild: sent by the bot as it changes, or polled while that is down. */
export function usePlayer(playerId: string, refreshInterval = 2000) {
	const { mutate } = useSWRConfig()
	const live = useLive(`player:${playerId}`, reply => {
		void mutate(songKey(playerId), receiveSong(reply as SongReply | null), { revalidate: false })
	})
	const { data, error, isLoading } = useSWR<SongReply | null>(
		songKey(playerId),
		() => getSong(playerId),
		{ refreshInterval: live ? 0 : refreshInterval },
	)
	// Each retry after a dropped connection counts as loading again, which would bring the skeleton back every time
	return { data: data ?? null, isLoading: isLoading && !error }
}

/**
 * Elapsed playback seconds, derived from the song's start timestamp and
 * accumulated pause time, at the player's speed; ticks every 100 ms while a
 * song is loaded.
 */
export function usePlaybackTime(data: SongReply | null): number {
	const [now, setNow] = useState(() => Date.now())
	// Kept ticking through a pause or a stall, so the clock is current the moment it resumes
	const ticking = Boolean(data?.song)

	useEffect(() => {
		if (!ticking) return
		const intervalId = setInterval(() => setNow(Date.now()), 100)
		return () => clearInterval(intervalId)
	}, [ticking])

	return playbackSeconds(data, now)
}

/** Where the song is at a time (as Date.now() has it), in seconds */
export function playbackSeconds(data: SongReply | null, now: number): number {
	if (!data?.song) return 0
	const { startTime, startFrom } = data.song
	if (data.stalled) return startFrom / 1000
	const reference = data.paused ? data.pausedTimestamp : now
	// The clock can be up to a tick behind a song that only just started
	// The bot re-anchors startTime and startFrom whenever the speed changes,
	// so the whole span since startTime ran at the current speed
	const speed = data.speed ?? 1
	return Math.max(0, ((reference - startTime - data.pausedInMs) * speed + startFrom) / 1000)
}
