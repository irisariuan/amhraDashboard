"use client"
import useSWR from "swr"
import { getSuggestions } from "@/lib/api/videos"

/** Related-track suggestions for a guild's current/recent songs. */
export function useSuggestions(playerId: string | null) {
	const { data, isLoading } = useSWR(
		playerId ? `/api/suggestions/${playerId}` : null,
		() => getSuggestions(playerId as string),
		{ refreshInterval: 30000 },
	)
	return { data: data ?? [], isLoading }
}
