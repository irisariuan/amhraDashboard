"use client"

import { useMemo } from "react"
import { Pill } from "@/components/ui/pill"
import { DataTable, type DataColumn } from "@/components/ui/data-table"
import { LogFormatted, type Log, type LogType } from "@/lib/api/types"
import { formatLogDate } from "@/lib/format"
import { useT } from "@/components/i18n/i18n-provider"
import type { T } from "@/lib/i18n/translate"

interface LogRow {
	key: string
	type: LogType
	typeLabel: string
	extraType: string
	time: string
	message: string
	isError: boolean
}

const ERROR_TYPES: LogType[] = ["error", "errim", "errwn", "experr"]

const columnsFor = (t: T, types: LogType[]): DataColumn<LogRow>[] => [
	{
		id: "type",
		header: t("logs.colType"),
		cell: row => <Pill plain={!row.isError} tone={row.isError ? "critical" : "neutral"}>{row.typeLabel}</Pill>,
		text: row => row.typeLabel,
		choices: {
			label: t("logs.colType"),
			value: row => row.type,
			options: types.map(type => ({ value: type, label: t(LogFormatted[type]) })),
		},
	},
	{
		id: "context",
		header: t("logs.colContext"),
		cell: row => row.extraType || <span className="text-zinc-600">—</span>,
		text: row => row.extraType,
	},
	{
		id: "time",
		header: t("logs.colTime"),
		cell: row => <span className="whitespace-nowrap font-mono text-xs text-zinc-400">{row.time}</span>,
	},
	{
		id: "message",
		header: t("logs.colMessage"),
		cell: row => <span className="break-words text-zinc-200">{row.message}</span>,
		text: row => row.message,
	},
]

/** Searchable, live table of every log type, newest entries first. */
export function LogTable({ logs }: { logs: Log[] }) {
	const t = useT()
	const rows = useMemo(() => {
		// Logs carry no id: time, type and text, counted when the same line repeats
		const seen = new Map<string, number>()
		return logs.map((log): LogRow => {
			const base = `${log.time}|${log.type}|${log.extraType ?? ""}|${log.message}`
			const n = seen.get(base) ?? 0
			seen.set(base, n + 1)
			return {
				key: `${base}|${n}`,
				type: log.type,
				typeLabel: t(LogFormatted[log.type]),
				message: log.message,
				time: formatLogDate(log.time, t.lang),
				extraType: log.extraType ? t(LogFormatted[log.extraType]) : "",
				isError: ERROR_TYPES.includes(log.type),
			}
		})
	}, [logs, t])
	// Only the types present are offered in the filter
	const types = useMemo(() => Array.from(new Set(logs.map(log => log.type))).sort(), [logs])
	const columns = useMemo(() => columnsFor(t, types), [t, types])

	return (
		<DataTable
			live
			rows={rows}
			columns={columns}
			rowKey={row => row.key}
			searchLabel={t("logs.search")}
			searchPlaceholder={t("logs.searchPlaceholder")}
			emptyMessage={t("logs.empty")}
		/>
	)
}
