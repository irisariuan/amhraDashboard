"use client"

import * as React from "react"
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from "framer-motion"
import { ChevronLeft, ChevronRight, Copy, FilterX, Play, Rows3, Search } from "lucide-react"
import { flushSync } from "react-dom"

import { useCopyOut } from "@/hooks/use-copy-out"
import { useContextActions } from "@/hooks/use-context-actions"
import { textOf } from "@/lib/held-text"
import { cn } from "@/lib/utils"
import { useT } from "@/components/i18n/i18n-provider"
import type { T } from "@/lib/i18n/translate"
import { Moving } from "@/components/shared/motion-blur"
import { SlideHighlight, SOFT_SPRING } from "@/components/shared/slide-highlight"
import { Button } from "@/components/ui/button"
import { PullEdge, usePullToPage } from "@/components/ui/pull-to-page"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export interface DataColumn<Row> {
  id: string
  header: React.ReactNode
  cell: (row: Row) => React.ReactNode
  /** The text the search box looks through for this column */
  text?: (row: Row) => string
  /** A drop-down that keeps only rows with the picked value */
  choices?: {
    label: string
    value: (row: Row) => string
    options: { value: string; label: string }[]
  }
  className?: string
}

/** The last column, with a row's buttons: no words above it, only for screen readers */
export function actionsColumn<Row>(t: T, buttons: (row: Row) => React.ReactNode): DataColumn<Row> {
  return {
    id: "actions",
    header: <span className="sr-only">{t("table.colActions")}</span>,
    cell: (row) => <div className="ml-auto flex w-max gap-1">{buttons(row)}</div>,
  }
}

/** Text of any length in a column: it wraps, but never down to a few letters a line */
export function LongText({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("min-w-20 [overflow-wrap:anywhere]", className)}>{children}</div>
}

export interface DataTableProps<Row> {
  rows: Row[]
  /** Without columns it is a list, each row drawn by `item` */
  columns?: DataColumn<Row>[]
  /**
   * A row as an item of a list, without columns. With columns as well, it is a
   * list where there is no room for them (a phone, a narrow card) and a table
   * where there is.
   */
  item?: (row: Row) => React.ReactNode
  /** A key that stays the same for a row across updates */
  rowKey: (row: Row) => string
  /** Words for the search box; without them there is no search box */
  searchLabel?: string
  searchPlaceholder?: string
  emptyMessage?: string
  pageSizes?: number[]
  /**
   * The rows change while you watch (new ones come in at the top). Page 1
   * follows them; any other page stays pinned to the rows you are reading.
   * Pause freezes the table and counts what came in meanwhile.
   */
  live?: boolean
  /** Takes the place of a row's cells, all of them, while it gives something: a form to edit it */
  instead?: (row: Row) => React.ReactNode
  /** A click anywhere on a row opens it. Give the row a button or link too, for the keyboard */
  onOpen?: (row: Row) => void
  /** What the rows were searched for outside the table: a new search starts at the first page */
  search?: string
  /** The key of a row that was just added: its page is shown once the row is there */
  reveal?: string
  className?: string
}

const ALL = "\u0000all"
const NO_COLUMNS: never[] = []
const PARTS = "a, button, input, select, textarea, label, [role=button], [role=menuitem]"

// Where the reader is: following the newest rows, or pinned to a row
type View = { top: true } | { top: false; anchor: string; fallback: number }
const TOP: View = { top: true }

// Pages slide sideways: the next one comes in from the right, the last one
// from the left. No overshoot, which would open a gap between the two
const SLIDE = { ...SOFT_SPRING, damping: 36 }
const pageSlide = {
  enter: (way: number) => ({ x: `${way * 100}%` }),
  center: { x: "0%" },
  exit: (way: number) => ({ x: `${way * -100}%` }),
}

/**
 * Lifts the page that is about to leave out of the table, so it can slide
 * away over the new one. Outside the table its columns would lose their
 * widths, so each cell is given the width it has now.
 */
function lift(body: HTMLElement) {
  for (const row of Array.from(body.children)) {
    const cells = Array.from(row.children) as HTMLElement[]
    const widths = cells.map((cell) => cell.getBoundingClientRect().width)
    cells.forEach((cell, i) => (cell.style.width = `${widths[i]}px`))
  }
  const top = body.getBoundingClientRect().top - body.parentElement!.getBoundingClientRect().top
  Object.assign(body.style, { position: "absolute", top: `${top}px`, left: "0", width: "100%" })
  body.inert = true
}

// The parts of a table that is a list while it is narrow
const WIDE = "hidden @[54rem]:table-cell"
const NARROW = "@[54rem]:hidden"

/** Amhra's table and list: search, drop-down filters, pages and live rows. */
export function DataTable<Row>({
  rows,
  columns = NO_COLUMNS,
  item,
  rowKey,
  searchLabel,
  searchPlaceholder,
  emptyMessage,
  pageSizes = [10, 25, 50],
  live,
  instead,
  onOpen,
  reveal,
  search,
  className,
}: DataTableProps<Row>) {
  const t = useT()
  const reduce = useReducedMotion()
  const [query, setQuery] = React.useState("")
  const [picked, setPicked] = React.useState<Record<string, string>>({})
  const [pageSize, setPageSize] = React.useState(pageSizes[0])
  const [view, setView] = React.useState<View>(TOP)
  const [frozen, setFrozen] = React.useState<Row[] | null>(null)
  // Counts page turns; `way` is 1 for a later page and -1 for an earlier one
  const [turn, setTurn] = React.useState({ count: 0, way: 1 })
  const [turning, setTurning] = React.useState(false)
  const box = React.useRef<HTMLDivElement>(null)

  // The box grows and shrinks to its rows on a spring: another page size,
  // a filter, a short last page
  const height = useMotionValue<number | "auto">("auto")
  React.useEffect(() => {
    const table = box.current?.querySelector("table")
    if (!table) return
    const sizes = new ResizeObserver(() => {
      // Pages sliding away are out of the table, so they do not count
      const next = table.offsetHeight
      // Not on the page for now
      if (!next) return
      if (reduce || height.get() === "auto") height.jump(next)
      else animate(height, next, SLIDE)
    })
    sizes.observe(table)
    return () => sizes.disconnect()
  }, [height, reduce])

  const paused = live && frozen !== null
  const source = paused ? frozen : rows

  // Rows that came in while paused
  const waiting = React.useMemo(() => {
    if (!paused) return 0
    const seen = new Set(frozen.map(rowKey))
    return rows.reduce((n, row) => (seen.has(rowKey(row)) ? n : n + 1), 0)
  }, [paused, frozen, rows, rowKey])

  // A picked value that no row has any more: back to all
  const gone = Object.keys(picked).find(
    (id) =>
      picked[id] !== ALL &&
      !columns.find((column) => column.id === id)?.choices?.options.some((option) => option.value === picked[id]),
  )
  if (gone) setPicked({ ...picked, [gone]: ALL })

  const filtered = React.useMemo(() => {
    const words = query.trim().toLowerCase()
    return source.filter((row) => {
      for (const column of columns) {
        const choice = picked[column.id] ?? ALL
        if (column.choices && choice !== ALL && column.choices.value(row) !== choice) return false
      }
      if (!words) return true
      return columns.some((column) => column.text?.(row).toLowerCase().includes(words))
    })
  }, [source, columns, query, picked])

  const keys = React.useMemo(() => filtered.map(rowKey), [filtered, rowKey])
  const total = filtered.length
  const pages = Math.max(1, Math.ceil(total / pageSize))

  // Searched for something else, or all on one page: from the top again
  const [searched, setSearched] = React.useState(search)
  if (searched !== search) {
    setSearched(search)
    setView(TOP)
  } else if (!view.top && total <= pageSize) setView(TOP)

  const pageStart = (index: number) => Math.floor(index / pageSize) * pageSize
  const [revealed, setRevealed] = React.useState<string>()
  // Gone, so it is shown again if it is added again
  if (revealed !== undefined && !source.some((row) => rowKey(row) === revealed)) setRevealed(undefined)
  if (reveal !== undefined && reveal !== revealed && keys.includes(reveal)) {
    const first = pageStart(keys.indexOf(reveal))
    setRevealed(reveal)
    setView(first === 0 ? TOP : { top: false, anchor: keys[first], fallback: first })
  }

  // The first row shown. Pinned pages find their row again after an update,
  // or show the page it was on
  let start = 0
  if (!view.top) {
    const found = keys.indexOf(view.anchor)
    start = found >= 0 ? found : pageStart(Math.min(view.fallback, total - 1))
  }
  const shown = filtered.slice(start, start + pageSize)
  const page = Math.min(pages, Math.floor(start / pageSize) + 1)

  // Rows that arrived since the last update glow for a moment
  // (worked out while rendering, React's way of keeping state in step)
  const [last, setLast] = React.useState(source)
  const [fresh, setFresh] = React.useState<Set<string>>(() => new Set())
  if (last !== source) {
    const before = new Set(last.map(rowKey))
    setLast(source)
    setFresh(new Set(source.map(rowKey).filter((key) => !before.has(key))))
  }

  const goTo = (first: number) => {
    const clamped = Math.max(0, Math.min(first, Math.max(0, total - 1)))
    if (clamped === start) return
    const body = box.current?.querySelector<HTMLElement>("tbody:not([inert])")
    if (body && !reduce) lift(body)
    // The new page has to be in before the next frame. After a swipe React
    // would take its time, and the table would fold up for a moment
    flushSync(() => {
      setTurn((now) => ({ count: now.count + 1, way: clamped > start ? 1 : -1 }))
      setTurning(!reduce)
      setFresh(new Set())
      setView(clamped === 0 ? TOP : { top: false, anchor: keys[clamped], fallback: clamped })
    })
  }

  const scroller = React.useRef<HTMLDivElement>(null)
  const { pull, pulling, blocked, level, translate } = usePullToPage({
    scroller,
    canGo: (way) => (way > 0 ? start + pageSize < total : start > 0),
    onTurn: (way) => goTo(start + way * pageSize),
  })

  // Up to five page numbers around this one
  const numbers = React.useMemo(() => {
    const from = Math.max(1, Math.min(page - 2, pages - 4))
    return Array.from({ length: Math.min(5, pages) }, (_, i) => from + i)
  }, [page, pages])

  const choiceColumns = columns.filter((column) => column.choices)
  const list = columns.length === 0
  // All rows fit on the smallest page: nothing to turn or to choose
  const paged = rows.length > Math.min(...pageSizes) || start > 0

  const root = React.useRef<HTMLDivElement>(null)
  const copyOut = useCopyOut()
  useContextActions(root, (target) => {
    const cell = target.closest<HTMLElement>("tbody td")
    const row = cell?.closest("tr")
    const narrowed = !!query || Object.values(picked).some((choice) => choice !== ALL)
    return [
      ...(cell && row && total > 0
        ? [
            { label: t("menu.copyCell"), icon: <Copy />, disabled: !textOf(cell), run: () => void copyOut(textOf(cell)) },
            {
              label: t("menu.copyRow"),
              icon: <Rows3 />,
              // Tabs in between, so it pastes into a spreadsheet
              run: () => void copyOut(Array.from(row.cells).filter((one) => one.offsetParent).map((one) => textOf(one)).join("\t")),
            },
          ]
        : []),
      { label: t("table.previousPage"), icon: <ChevronLeft />, apart: true, disabled: start === 0, run: () => goTo(start - pageSize) },
      { label: t("table.nextPage"), icon: <ChevronRight />, disabled: start + pageSize >= total, run: () => goTo(start + pageSize) },
      ...(narrowed
        ? [
            {
              label: t("table.clearFilters"),
              icon: <FilterX />,
              apart: true,
              run: () => {
                setQuery("")
                setPicked({})
                setView(TOP)
              },
            },
          ]
        : []),
    ]
  })

  return (
    <div ref={root} className={cn("space-y-4", item && "@container", className)}>
      {(searchLabel || choiceColumns.length > 0 || live) && (
        <div className="flex flex-wrap items-center gap-2">
          {searchLabel && (
            <div className="relative min-w-0 flex-1 basis-56 sm:max-w-sm">
              <Search
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-zinc-500"
              />
              <Input
                type="search"
                aria-label={searchLabel}
                placeholder={searchPlaceholder}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setView(TOP)
                }}
                className="pl-9"
              />
            </div>
          )}
          {choiceColumns.map((column) => (
            <Select
              key={column.id}
              value={picked[column.id] ?? ALL}
              onValueChange={(value) => {
                setPicked((now) => ({ ...now, [column.id]: value }))
                setView(TOP)
              }}
            >
              <SelectTrigger aria-label={column.choices!.label} className="w-auto min-w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>
                  {t("table.allOf", { label: column.choices!.label })}
                </SelectItem>
                {column.choices!.options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}
          {live && (
            <div className="ml-auto flex items-center gap-2">
              {paused && waiting > 0 && (
                <Button size="sm" variant="secondary" onClick={() => setFrozen(null)}>
                  {t.plural("table.newRows", waiting)}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                aria-label={paused ? undefined : t("table.pause")}
                title={t(paused ? "table.resume" : "table.pause")}
                onClick={() => setFrozen(paused ? null : rows)}
              >
                {paused ? (
                  <Play aria-hidden className="h-3.5 w-3.5" />
                ) : (
                  <span aria-hidden className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                )}
                {paused ? t("table.resume") : t("table.live")}
              </Button>
            </div>
          )}
        </div>
      )}

      <div ref={scroller} className="overflow-x-auto rounded-xl border border-ink/10 bg-panel">
        {/* As wide as the table, to cut off pages sliding in and out */}
        <motion.div ref={box} className="relative min-w-min overflow-hidden" style={{ height }}>
          {pulling && (
            <>
              <PullEdge pull={pull} level={level} blocked={blocked} way={1} />
              <PullEdge pull={pull} level={level} blocked={blocked} way={-1} />
            </>
          )}
          <table role={list ? "list" : undefined} className={cn("relative w-full caption-bottom text-sm", item && "table-fixed", item && !list && "@[54rem]:table-auto")}>
            {!list && (
              <TableHeader className={cn(item && "hidden @[54rem]:table-header-group")}>
                <TableRow>
                  {columns.map((column) => (
                    <TableHead key={column.id} className={cn("whitespace-nowrap", column.className)}>
                      {column.header}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
            )}
            <AnimatePresence initial={false} custom={turn.way}>
              <Moving as="tbody"
                role={list ? "presentation" : undefined}
                key={turn.count}
                custom={turn.way}
                variants={pageSlide}
                initial={reduce ? false : "enter"}
                animate="center"
                exit={reduce ? undefined : "exit"}
                transition={SLIDE}
                // Apart from the slide's own transform, so the two add up
                style={{ translate }}
                onAnimationComplete={(name) => {
                  if (name === "center") setTurning(false)
                }}
                className="[&_tr:last-child]:border-0"
              >
                <AnimatePresence initial={false}>
                  {shown.map((row) => {
                    const key = rowKey(row)
                    const isNew = fresh.has(key)
                    const whole = instead?.(row)
                    return (
                      <Moving as="tr"
                        role={list ? "listitem" : undefined}
                        key={key}
                        sharp={shown.length > 25}
                        // Mid-slide, the page's own movement would be mistaken
                        // for the rows changing places
                        layout={reduce || turning || pulling ? false : "position"}
                        initial={isNew && !reduce ? { opacity: 0, y: -8 } : false}
                        animate={{ opacity: 1, y: 0 }}
                        transition={SOFT_SPRING}
                        className={cn(
                          "border-b border-ink/5 transition-colors hover:bg-ink/[0.03]",
                          isNew && "amhra-fresh",
                          onOpen && "cursor-pointer",
                        )}
                        onClick={
                          onOpen &&
                          ((event: React.MouseEvent) => {
                            // Its own buttons and links do their own thing, and selecting text is not a click
                            const target = event.target as HTMLElement
                            if (target.closest(PARTS) || !event.currentTarget.contains(target)) return
                            if (window.getSelection()?.toString()) return
                            onOpen(row)
                          })
                        }
                      >
                        {whole ? (
                          <TableCell
                            role={list ? "presentation" : undefined}
                            colSpan={columns.length || 1}
                            // A swipe in its fields is for their text
                            data-no-pull
                            className={cn(item && "p-2 @[54rem]:p-4")}
                          >
                            {whole}
                          </TableCell>
                        ) : (
                          <>
                            {item && (
                              <TableCell
                                role={list ? "presentation" : undefined}
                                colSpan={columns.length || 1}
                                className={cn("p-3", !list && NARROW)}
                              >
                                {item(row)}
                              </TableCell>
                            )}
                            {columns.map((column) => (
                              <TableCell key={column.id} className={cn(column.className, item && WIDE)}>
                                {column.cell(row)}
                              </TableCell>
                            ))}
                          </>
                        )}
                      </Moving>
                    )
                  })}
                </AnimatePresence>
                {shown.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={columns.length || 1} className="h-24 text-center text-zinc-400">
                      {emptyMessage ?? t("common.noResults")}
                    </TableCell>
                  </TableRow>
                )}
              </Moving>
            </AnimatePresence>
          </table>
        </motion.div>
      </div>

      {paged && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="mr-auto text-xs tabular-nums text-zinc-400" aria-live="polite">
            {total === 0
              ? t("table.rangeNone")
              : t("table.range", {
                  from: start + 1,
                  to: Math.min(start + pageSize, total),
                  total,
                })}
          </p>
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span>{t("table.rowsPerPage")}</span>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => {
                setPageSize(Number(value))
                setView(TOP)
              }}
            >
              <SelectTrigger aria-label={t("table.rowsPerPage")} className="h-8 w-[4.5rem] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizes.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <nav aria-label={t("table.pages")} className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label={t("common.previous")}
              disabled={start === 0}
              onClick={() => goTo(start - pageSize)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="relative flex items-center gap-1">
              <SlideHighlight
                selector='[aria-current="page"]'
                className="amhra-ring bg-zinc-950 [--amhra-ring-opacity:0.8]"
              />
              {numbers.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={t("table.page", { page: n })}
                  aria-current={n === page ? "page" : undefined}
                  onClick={() => goTo((n - 1) * pageSize)}
                  className={cn(
                    "relative z-10 grid h-8 min-w-8 place-items-center rounded-lg px-2 text-xs tabular-nums transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
                    n === page ? "text-ink" : "text-zinc-400 hover:text-ink",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label={t("common.next")}
              disabled={start + pageSize >= total}
              onClick={() => goTo(start + pageSize)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </nav>
        </div>
      )}
    </div>
  )
}
