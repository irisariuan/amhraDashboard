"use client"
import useSWR, { useSWRConfig } from "swr"
import { getLogs, mergeLogs, readLog } from "@/lib/api/logs"
import type { Log } from "@/lib/api/types"
import { useLive } from "./use-live"

const LOGS_KEY = "/api/log"

/** The bot's log (admin only), live, or polled every 3 s while that is down. */
export function useLogs() {
	const { mutate } = useSWRConfig()
	const live = useLive("logs", message => {
		const { all, add } = message as { all?: Log[]; add?: Log[] }
		if (all) void mutate(LOGS_KEY, all.map(readLog).reverse(), { revalidate: false })
		else if (add) void mutate<Log[]>(LOGS_KEY, now => mergeLogs(now ?? [], add.map(readLog)), { revalidate: false })
	})
	const { data, isLoading, error } = useSWR(LOGS_KEY, getLogs, {
		refreshInterval: live ? 0 : 3000,
	})
	return { data, isLoading, error }
}
