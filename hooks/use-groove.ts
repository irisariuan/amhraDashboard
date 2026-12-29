"use client"
import { useMemo } from "react"
import useSWR from "swr"
import { getLevels } from "@/lib/api/songs"
import type { SongReply } from "@/lib/api/types"
import { type Groove, readGroove } from "@/lib/groove"
import { useNow } from "./use-now"
import { playbackSeconds } from "./use-player"

/** The next part of a long song is there this long before it is needed */
const AHEAD_MS = 10_000
/** As the bot has it (amhra lib/voice/songLevels.ts); an answer says it too */
const PART_MS = 5 * 60 * 1000

function usePart(playerId: string, data: SongReply, part: number): Groove | null {
	const link = data.song?.link
	// The bot can only tell for a song it has all of
	const ready = !!link && data.fetchedMs === null
	const { data: reply } = useSWR(
		ready ? ["levels", playerId, link, part] : null,
		() => getLevels(playerId, part),
		{
			revalidateOnFocus: false,
			revalidateIfStale: false,
			shouldRetryOnError: false,
			// The bot was already, or still, at another song
			refreshInterval: latest => (latest && latest.link !== link ? 3000 : 0),
		},
	)
	const levels = reply && reply.link === link && reply.partMs === PART_MS ? reply.levels : null
	const stepMs = reply?.stepMs ?? 0
	return useMemo(() => (levels && stepMs > 0 ? readGroove(levels, stepMs) : null), [levels, stepMs])
}

/** How the playing song grooves: gives the part of it a time (ms) is in, and where that part begins. Null while it is not known. */
export function useGroove(playerId: string, data: SongReply) {
	const ms = playbackSeconds(data, useNow(!!data.song)) * 1000
	const part = Math.floor(ms / PART_MS)
	const next = Math.floor((ms + AHEAD_MS) / PART_MS)
	const now = usePart(playerId, data, part)
	const soon = usePart(playerId, data, next)
	return useMemo(() => (at: number): { groove: Groove; from: number } | null => {
		const wanted = Math.floor(at / PART_MS)
		const groove = wanted === part ? now : wanted === next ? soon : null
		return groove && { groove, from: wanted * PART_MS }
	}, [part, next, now, soon])
}
