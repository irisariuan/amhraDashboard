"use client"
import { useEffect, useMemo, useState } from "react"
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
/**
 * How often to ask again while the bot cannot tell: a song may be said to be
 * all there just before the bot knows that it is not. A bot without the
 * program for it never can, so not for ever.
 */
const TRIES = 5
const AGAIN_MS = 3000

function usePart(playerId: string, data: SongReply, part: number | null): Groove | null {
	const link = data.song?.link
	// The bot can only tell for a song it has all of
	const ready = !!link && part !== null && data.fetchedMs === null
	const { data: reply, mutate } = useSWR(ready ? ["levels", playerId, link, part] : null, () => getLevels(playerId, part ?? 0), {
		revalidateOnFocus: false,
		revalidateIfStale: false,
		shouldRetryOnError: false,
	})
	const key = `${link} ${part}`
	const [asked, setAsked] = useState({ key, times: 0 })
	const times = asked.key === key ? asked.times : 0
	// The bot was already, or still, at another song; or it cannot tell yet
	const again = !reply ? 0 : reply.link !== link ? AGAIN_MS : reply.levels === null && times < TRIES ? AGAIN_MS * 2 ** times : 0
	// Not SWR's own refreshInterval: that starts over whenever this is drawn again, which is every second
	useEffect(() => {
		if (!again) return
		const timer = setInterval(() => {
			setAsked(({ key: last, times }) => ({ key, times: last === key ? times + 1 : 1 }))
			void mutate()
		}, again)
		return () => clearInterval(timer)
	}, [again, key, mutate])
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
	const soon = usePart(playerId, data, next === part ? null : next)
	return useMemo(() => (at: number): { groove: Groove; from: number } | null => {
		const wanted = Math.floor(at / PART_MS)
		const groove = wanted === part ? now : wanted === next ? soon : null
		return groove && { groove, from: wanted * PART_MS }
	}, [part, next, now, soon])
}
