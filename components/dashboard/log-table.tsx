"use client"

import { Badge } from "@/components/ui/badge"
import { LogFormatted, type Log } from "@/lib/api/types"
import { formatLogDate } from "@/lib/format"
import { useMemo } from "react"
import { DataTable, type DataTableColumn } from "./data-table"
import { useT } from "@/components/i18n/i18n-provider"
import type { T } from "@/lib/i18n/translate"

interface LogRow {
	type: string
	extraType: string
	time: string
	message: string
	isError: boolean
}

const columnsFor = (t: T): DataTableColumn<LogRow>[] => [
	{
		accessorKey: "type",
		header: t("logs.colType"),
		cell: ({ row }) => <Badge variant={row.original.isError ? "destructive" : "secondary"}>{row.original.type}</Badge>,
	},
	{
		accessorKey: "extraType",
		header: t("logs.colContext"),
		cell: ({ getValue }) => getValue<string>() || <span className="text-zinc-600">—</span>,
	},
	{
		accessorKey: "time",
		header: t("logs.colTime"),
		cell: ({ getValue }) => <span className="whitespace-nowrap font-mono text-xs text-zinc-400">{getValue<string>()}</span>,
	},
	{
		accessorKey: "message",
		header: t("logs.colMessage"),
		cell: ({ getValue }) => <span className="break-words text-zinc-200">{getValue<string>()}</span>,
	},
]

/** Searchable table of every log type, newest entries first. */
export function LogTable({ logs }: { logs: Log[] }) {
	const t = useT()
	const columns = useMemo(() => columnsFor(t), [t])
	const rows: LogRow[] = logs.map(log => ({
		message: log.message,
		time: formatLogDate(log.time, t.lang),
		type: t(LogFormatted[log.type]),
		extraType: log.extraType ? t(LogFormatted[log.extraType]) : "",
		isError: ["error", "errim", "errwn", "experr"].includes(log.type),
	}))

	return <DataTable columns={columns} data={rows} emptyMessage={t("logs.empty")} />
}
