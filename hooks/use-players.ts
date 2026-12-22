"use client"
import useSWR from "swr"
import { getPlayers } from "@/lib/api/players"

/**
 * The players the current account may open. Asked often, as the page follows
 * them from one voice channel to the next.
 */
export function usePlayers() {
	const { data, isLoading, error } = useSWR("/api/players", getPlayers, {
		refreshInterval: 5000,
	})
	return { data, isLoading, error }
}
