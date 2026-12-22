"use client"

import { formatLogDate } from "@/lib/format"
import { useLogs } from "@/hooks/use-logs"
import type { LogLevel } from "@/lib/api/types"
import { LogTable } from "./log-table"
import { LogsSkeleton } from "./skeletons"
import { useT } from "@/components/i18n/i18n-provider"
import { Notice } from "@/components/ui/notice"
import { Card, Stat } from "@/components/ui/card"
import { NumberDisplay } from "@/components/ui/number-display"

/** A consolidated, live log stream for administrators. */
export function LogView() {
	const t = useT()
	const { data, isLoading, error, oldest, addOlder } = useLogs()

	// Not again each time a failed one is retried, nor once live lines are there
	if (isLoading && !data && !error) return <LogsSkeleton />

	if (error && !data) {
		return <Notice tone="critical">{t("logs.loadFailed")}</Notice>
	}

	const logs = data?.lines ?? []
	const came = (level: LogLevel) => logs.reduce((n, log) => (log.level === level ? n + (log.count ?? 1) : n), 0)
	const { lines, errors, warnings } = data?.counts ?? { lines: logs.length, errors: came("error"), warnings: came("warn") }
	// A line further down may have been counted up since the top one came
	const latest = logs.reduce((last, log) => Math.max(last, log.lastTime ?? log.time), 0)

	return (
		<div className="mx-auto max-w-7xl space-y-6 pb-8">
			<div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/10 pb-6">
				<div>
					<p className="text-sm font-medium text-violet-300">{t("logs.eyebrow")}</p>
					<h2 className="mt-1 text-3xl font-bold tracking-tight">{t("nav.logs")}</h2>
					<p className="mt-2 text-sm text-zinc-400">{t("logs.description")}</p>
				</div>
				<p className="text-xs text-zinc-500">{latest ? t("logs.latest", { when: formatLogDate(latest, t.lang) }) : t("logs.none")}</p>
			</div>

			{/* What is there stays, with its search and its page */}
			{error && <Notice live tone="warning">{t("logs.offline")}</Notice>}

			<div className="grid grid-cols-3 gap-2 sm:gap-3">
				<Stat label={t("logs.inMemory")}>
					<NumberDisplay value={lines} />
				</Stat>
				<Stat label={t("logs.errors")}>
					<span className={errors ? "text-red-300" : undefined}>
						<NumberDisplay value={errors} />
					</span>
				</Stat>
				<Stat label={t("logs.warnings")}>
					<span className={warnings ? "text-amber-300" : undefined}>
						<NumberDisplay value={warnings} />
					</span>
				</Stat>
			</div>

			<Card>
				<LogTable logs={logs} next={data?.next ?? null} oldest={oldest} again={data?.again} addOlder={addOlder} />
			</Card>
		</div>
	)
}
