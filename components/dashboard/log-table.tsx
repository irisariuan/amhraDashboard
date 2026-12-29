"use client"

import { useCallback, useMemo, useState } from "react"
import useSWR from "swr"
import { DataTable, type DataColumn } from "@/components/ui/data-table"
import { Fold } from "@/components/ui/fold"
import { Pill, type Tone } from "@/components/ui/pill"
import { useT } from "@/components/i18n/i18n-provider"
import { useMoreRows } from "@/hooks/use-more-rows"
import { getLogs, latestOf, type LogPage } from "@/lib/api/logs"
import { getManagedServers } from "@/lib/api/servers"
import { LogAreas, LogLevels, type Log, type LogLevel } from "@/lib/api/types"
import { formatLogTime } from "@/lib/format"
import { LANG_TAGS } from "@/lib/i18n/config"
import type { T } from "@/lib/i18n/translate"

interface LogRow {
	key: string
	log: Log
	area: string
	server: string
	time: string
}

const TONES: Record<LogLevel, Tone> = { debug: "neutral", info: "neutral", warn: "warning", error: "critical" }
const WORST_FIRST: LogLevel[] = ["error", "warn", "info", "debug"]

/** Lines differ in height: each cell starts at its top. Not the header's. */
const TOP = "[&:is(td)]:align-top"

function Level({ level, t }: { level: LogLevel; t: T }) {
	const tone = TONES[level]
	return (
		<Pill plain={tone === "neutral"} tone={tone}>
			{t(LogLevels[level])}
		</Pill>
	)
}

function Message({ row, t }: { row: LogRow; t: T }) {
	const { log } = row
	return (
		<div className="space-y-1 md:min-w-56">
			{/* The other columns, which a phone has no room for */}
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 md:hidden">
				<Level level={log.level} t={t} />
				<span>{row.server ? `${row.area} · ${row.server}` : row.area}</span>
				<span className="font-mono">{row.time}</span>
			</div>
			<p className="text-zinc-200 [overflow-wrap:anywhere]">
				{log.message}
				{log.count !== undefined && log.count > 1 && (
					<span
						title={t("logs.repeated", { n: log.count, when: formatLogTime(log.lastTime ?? log.time, t.lang) })}
						className="ml-2 inline-block rounded-full bg-ink/10 px-2 text-xs tabular-nums text-zinc-300"
					>
						×{log.count}
					</span>
				)}
			</p>
			{log.detail && (
				<Fold small title={t("logs.details")}>
					<pre className="max-h-64 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg bg-ink/5 p-3 font-mono text-xs text-zinc-400">{log.detail}</pre>
				</Fold>
			)}
		</div>
	)
}

const areaName = (t: T, area: string) => (area in LogAreas ? t(LogAreas[area]) : area)

function rowOf(t: T, log: Log, key = String(log.id)): LogRow {
	return { key, log, area: areaName(t, log.area), server: log.guildName ?? log.guildId ?? "", time: formatLogTime(log.time, t.lang) }
}

const columnsFor = (t: T, rows: LogRow[], all: boolean, servers: Map<string, string>): DataColumn<LogRow>[] => {
	// Only what is there is offered in the filters, unless older lines may have more
	const levels = new Set(all ? rows.map(row => row.log.level) : WORST_FIRST)
	const areas = new Map([...rows.map(row => row.log.area), ...(all ? [] : Object.keys(LogAreas))].map(area => [area, areaName(t, area)]))
	const options = (found: Map<string, string>) =>
		[...found].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, LANG_TAGS[t.lang]))
	return [
		{
			id: "time",
			header: t("logs.colTime"),
			cell: row => <span className="whitespace-nowrap font-mono text-xs text-zinc-400">{row.time}</span>,
			// The bot does not look through these, so neither does the search here
			text: () => "",
			// They come newest first. The other way round takes all of them
			sort: all && (row => row.log.time),
			className: `hidden md:table-cell ${TOP}`,
		},
		{
			id: "level",
			header: t("logs.colLevel"),
			cell: row => <Level level={row.log.level} t={t} />,
			sort: row => -WORST_FIRST.indexOf(row.log.level),
			choices: {
				label: t("logs.colLevel"),
				value: row => row.log.level,
				options: WORST_FIRST.filter(level => levels.has(level)).map(level => ({ value: level, label: t(LogLevels[level]) })),
			},
			className: `hidden md:table-cell ${TOP}`,
		},
		{
			id: "area",
			header: t("logs.colArea"),
			cell: row => <span className="whitespace-nowrap text-zinc-300">{row.area}</span>,
			text: row => row.area,
			choices: { label: t("logs.colArea"), value: row => row.log.area, options: options(areas) },
			className: `hidden md:table-cell ${TOP}`,
		},
		{
			id: "server",
			header: t("logs.colServer"),
			cell: row =>
				row.server ? (
					<span title={row.server} className="block max-w-44 truncate">{row.server}</span>
				) : (
					<span className="text-zinc-600">—</span>
				),
			text: row => `${row.server} ${row.log.guildId ?? ""}`,
			sort: row => row.server,
			choices: servers.size
				? { label: t("logs.colServer"), value: row => row.log.guildId ?? "", options: options(servers) }
				: undefined,
			className: `hidden md:table-cell ${TOP}`,
		},
		{
			id: "message",
			header: t("logs.colMessage"),
			cell: row => <Message row={row} t={t} />,
			text: row => `${row.log.message} ${row.log.detail ?? ""}`,
			sort: row => row.log.message,
			className: `w-full ${TOP}`,
		},
	]
}

/**
 * Searchable, live table of the bot's log, newest lines first. Older ones are
 * loaded once they are turned to; a search looks through all that are kept.
 */
export function LogTable({
	logs,
	next,
	oldest,
	again,
	addOlder,
}: {
	logs: Log[]
	next: number | null
	oldest: number | null
	again: LogPage["again"]
	addOlder: (lines: Log[], next: number | null, from: number) => void
}) {
	const t = useT()
	const rows = useMemo(() => {
		// Lines from an older bot carry no id: time and text, counted when the same one repeats
		const seen = new Map<string, number>()
		return logs.map((log): LogRow => {
			let key = String(log.id)
			if (log.id === undefined) {
				const base = `${log.time}|${log.message}`
				const n = seen.get(base) ?? 0
				seen.set(base, n + 1)
				key = `${base}|${n}`
			}
			return rowOf(t, log, key)
		})
	}, [logs, t])
	// Every server seen so far, as the lines on the page change under a picked one
	const known = useSWR("/api/servers", getManagedServers, { shouldRetryOnError: false }).data?.content
	const [seen, setSeen] = useState<ReadonlyMap<string, string>>(new Map())
	const see = (lines: LogRow[]) => {
		const more = lines.filter(row => row.log.guildId && !seen.has(row.log.guildId))
		if (more.length > 0) setSeen(now => new Map([...now, ...more.map((row): [string, string] => [row.log.guildId!, row.server])]))
	}
	see(rows)
	const columns = useMemo(() => {
		// Older lines may be about any of them
		const others = next === null ? [] : (known ?? []).filter(server => server.joined)
		return columnsFor(t, rows, next === null, new Map([...others.map((server): [string, string] => [server.id, server.name ?? server.id]), ...seen]))
	}, [t, rows, next, known, seen])
	const newest = logs[0]?.id
	const current = useCallback(
		(row: LogRow) => {
			const log = latestOf(row.log, again)
			return log === row.log ? row : rowOf(t, log)
		},
		[t, again],
	)
	const more = useMoreRows<LogRow, number>({
		next,
		load: async (before, { text, picked }, signal) => {
			const areaNames = Object.keys(LogAreas).map((area): [string, string] => [area, areaName(t, area)])
			const page = await getLogs({ before, text, areaNames, level: picked.level, area: picked.area, guildId: picked.server }, signal)
			const found = page.lines.map(log => rowOf(t, log))
			see(found)
			return { rows: found, next: page.next }
		},
		add: (older, place, from) => addOlder(older.map(row => row.log), place, from),
		current,
		// Their ids are times
		share: place => (!oldest || newest === undefined || newest <= oldest ? undefined : Math.min(Math.max((newest - place) / (newest - oldest), 0), 1)),
	})

	return (
		<DataTable
			live
			rows={rows}
			more={more}
			columns={columns}
			rowKey={row => row.key}
			searchLabel={t("logs.search")}
			searchPlaceholder={t("logs.searchPlaceholder")}
			emptyMessage={t("logs.empty")}
		/>
	)
}
