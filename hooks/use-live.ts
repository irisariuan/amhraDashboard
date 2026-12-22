"use client"
import { useEffect, useEffectEvent, useSyncExternalStore } from "react"
import { isLive, subscribeLive, watchLive } from "@/lib/api/live"

/**
 * Hears a topic of the bot's live updates while the component is on screen.
 * Returns whether it is coming through; while it is not, poll instead.
 */
export function useLive(topic: string | null, onData: (data: unknown) => void): boolean {
	const heard = useEffectEvent(onData)
	useEffect(() => {
		if (!topic) return
		return subscribeLive(topic, data => heard(data))
	}, [topic])
	return useSyncExternalStore(
		watchLive,
		() => topic !== null && isLive(topic),
		() => false,
	)
}
