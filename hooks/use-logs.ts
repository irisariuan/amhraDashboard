"use client"
import { useState } from "react"
import useSWR, { useSWRConfig } from "swr"
import { addOlderLogs, catchUp, getLogs, mergeLogs, readLog, type LogCounts, type LogPage } from "@/lib/api/logs"
import type { Log } from "@/lib/api/types"
import { useLive } from "./use-live"

const LOGS_KEY = "/api/log"
const EMPTY: LogPage = { lines: [], next: null }

/** The bot's log (admin only), live, or polled every 3 s while that is down. Older lines go in with `addOlder` */
export function useLogs() {
	const { mutate, cache } = useSWRConfig()
	const live = useLive("logs", message => {
		const { all, add, next = null, counts } = message as { all?: Log[]; add?: Log[]; next?: number | null; counts?: LogCounts }
		if (all) {
			const fresh = { lines: all.map(readLog).reverse(), next, counts }
			void mutate<LogPage>(LOGS_KEY, now => catchUp(now, fresh), { revalidate: false })
		} else if (add) void mutate<LogPage>(LOGS_KEY, now => mergeLogs(now ?? EMPTY, add.map(readLog), counts), { revalidate: false })
	})
	// Apart from the lines, which the live ones take the place of while they are asked for
	const [oldest, setOldest] = useState<number | null>(null)
	const { data, isLoading, error } = useSWR(
		LOGS_KEY,
		async () => {
			const { oldest = null, ...page } = await getLogs()
			setOldest(oldest)
			return catchUp(cache.get(LOGS_KEY)?.data as LogPage | undefined, page)
		},
		{ refreshInterval: live ? 0 : 3000 },
	)
	const addOlder = (lines: Log[], next: number | null, from: number) =>
		void mutate<LogPage>(LOGS_KEY, now => now && addOlderLogs(now, lines, next, from), { revalidate: false })
	return { data, isLoading, error, oldest, addOlder }
}
