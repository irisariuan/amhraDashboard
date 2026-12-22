"use client"
import useSWR, { useSWRConfig } from "swr"
import { type BotStatus, getStatus } from "@/lib/api/status"
import { useLive } from "./use-live"

const STATUS_KEY = "/api/admin/status"

/** The admin overview: live while open, or every 10 seconds while that is down. */
export function useStatus() {
	const { mutate } = useSWRConfig()
	const live = useLive("status", status => {
		void mutate(STATUS_KEY, status as BotStatus, { revalidate: false })
	})
	return useSWR(STATUS_KEY, getStatus, {
		refreshInterval: live ? 0 : 10_000,
		shouldRetryOnError: true,
	})
}
