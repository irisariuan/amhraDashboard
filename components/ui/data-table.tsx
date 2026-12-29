"use client"

import * as React from "react"
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from "framer-motion"
import { ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Copy, FilterX, Play, Rows3, ScanText, Search } from "lucide-react"
import { flushSync } from "react-dom"

import { useCopyOut } from "@/hooks/use-copy-out"
import { useContextActions } from "@/hooks/use-context-actions"
import { textOf } from "@/lib/held-text"
import { bySection, type Section } from "@/lib/sections"
import { wordsIn, wordsOf } from "@/lib/row-words"
import { firstWay, sortRows, type SortBy, type Sorted, type SortValue } from "@/lib/sort-rows"
import { cn } from "@/lib/utils"
import { useT } from "@/components/i18n/i18n-provider"
import { LANG_TAGS } from "@/lib/i18n/config"
import type { T } from "@/lib/i18n/translate"
import { Moving } from "@/components/shared/motion-blur"
import { SlideHighlight, SOFT_SPRING } from "@/components/shared/slide-highlight"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { PullEdge, usePullToPage } from "@/components/ui/pull-to-page"
import { Input } from "@/components/ui/input"
import { SECTION, SECTION_PAD, SectionBar } from "@/components/ui/section-bar"
import { Progress } from "@/components/ui/progress"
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
  /** The text the search box looks through for this column, if not the words in its cell */
  text?: (row: Row) => string
  /** A drop-down that keeps only rows with the picked value */
  choices?: {
    label: string
    value: (row: Row) => string
    options: { value: string; label: string }[]
  }
  /**
   * What the rows are sorted by for this column, if not the words in its cell:
   * the time or number itself where the cell shows one. `false`: not sorted by it
   */
  sort?: ((row: Row) => SortValue) | false
  className?: string
}

const ACTIONS = "actions"

/** The last column, with a row's buttons: no words above it, only for screen readers */
export function actionsColumn<Row>(t: T, buttons: (row: Row) => React.ReactNode): DataColumn<Row> {
  return {
    id: ACTIONS,
    header: <span className="sr-only">{t("table.colActions")}</span>,
    cell: (row) => <div className="ml-auto flex w-max gap-1">{buttons(row)}</div>,
  }
}

/** What a column is sorted by: a number, or its words */
function sortOf<Row>({ id, header, cell, text, sort }: DataColumn<Row>): SortBy<Row>[] {
  if (sort === false || id === ACTIONS) return []
  const words = (row: Row) => {
    const shown = cell(row)
    return typeof shown === "number" ? shown : (text?.(row) ?? wordsOf(shown))
  }
  return [{ id, label: wordsOf(header), value: sort ?? words }]
}

/** Text of any length in a column: it wraps, but never down to a few letters a line */
export function LongText({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("min-w-20 [overflow-wrap:anywhere]", className)}>{children}</div>
}

/** `picked` has a value for each column whose drop-down is set, by the column's id */
export interface TableFilter {
  text: string
  picked: Record<string, string>
}

export interface MoreRows<Row> {
  /** Whether there are more that fit this filter. The table itself still leaves out what does not */
  state: (filter: TableFilter) => "more" | "loading" | "failed" | "all"
  /** What a search found beyond the rows so far. The same array until there is more */
  found: (filter: TableFilter) => Row[]
  /** How far this filter has got through all there is, 0 to 1, where that is known */
  share: (filter: TableFilter) => number | undefined
  /** Brings some, to go after the others */
  load: (filter: TableFilter) => void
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
  /**
   * The search box finds rows by the words in their cells. It comes by itself
   * once there are more than a few rows; `false` leaves it out, words of your
   * own show it always.
   */
  searchLabel?: string | false
  /**
   * Puts the rows in sections, each under its heading. That stays in view while
   * its rows scroll by, also on the next page if the section goes on. Rows without one come first. A search
   * for a heading finds its rows.
   */
  section?: (row: Row) => Section | undefined
  /**
   * What a list without columns can be sorted by. A table is sorted by its
   * columns, from their headings or, where it is a list, from a menu.
   */
  sorts?: SortBy<Row>[]
  /** What the search box looks through in a row, for a list without columns */
  searchText?: (row: Row) => string
  searchPlaceholder?: string
  emptyMessage?: string
  pageSizes?: number[]
  /**
   * The rows change while you watch (new ones come in at the top). Page 1
   * follows them; any other page stays pinned to the rows you are reading, and
   * so does page 1 while you use one of its rows (click, focus, edit).
   * Pause freezes the table and counts what came in meanwhile.
   */
  live?: boolean
  /** Takes the place of a row's cells, all of them, while it gives something: a form to edit it */
  instead?: (row: Row) => React.ReactNode
  /**
   * A click anywhere on a row opens it. Give the row a button or link too, for
   * the keyboard. Without it, a click on a row that has no room for all of its
   * words shows them in a popup.
   */
  onOpen?: (row: Row) => void
  /**
   * `rows` are only the first ones so far, and more are asked for as the
   * reader nears their end: see `useMoreRows`. What is searched for is looked
   * for in the rest too.
   */
  more?: MoreRows<Row>
  /** The key of a row that was just added: its page is shown once the row is there */
  reveal?: string
  className?: string
}

const ALL = "\u0000all"
/** A field without a frame, as it lies in that of the table */
const PLAIN = "border-transparent bg-transparent hover:border-transparent"
const NO_COLUMNS: never[] = []
const PARTS = "a, button, input, select, textarea, label, [role=button], [role=menuitem], summary"

// Up to this many rows are found faster by looking
const FEW = 5
// While sorted, up to this many are fetched to sort. Later ones come in as the reader nears the end
const SORTED = 2000

// Where the reader is: following the newest rows, or pinned to the rows of a
// page: to its first one, or if that is gone to the next that is still there
type View<Row> =
  | { top: true }
  | {
      top: false
      anchors: string[]
      fallback: number
      /** Rows of the page that newer ones pushed out of the data: they stay as long as the page does */
      kept: Row[]
      /** The row in use (clicked, focused, edited), which never leaves the page */
      active?: string
      /** Pinned only for that row, so it follows the newest again afterwards */
      back?: boolean
    }
const TOP = { top: true } as const

// What opens from a row lies elsewhere on the page, but using it is still using the row
const POPUPS = "[popover], [role=menu], [role=listbox], [role=dialog], [role=alertdialog], [data-sonner-toaster]"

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
// Columns that a phone has no room for, and so no headings to press
const TUCKED = /(^| )hidden( |$)/

/** Whether some of a row's words are cut off, or lie outside of the table */
function cutOff(row: HTMLElement, scroller: HTMLElement | null) {
  if (scroller && scroller.scrollWidth > scroller.clientWidth + 1) return true
  return Array.from(row.querySelectorAll<HTMLElement>("*")).some((el) => {
    if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) return false
    const { textOverflow, webkitLineClamp, overflowX } = getComputedStyle(el)
    return overflowX !== "visible" && (textOverflow === "ellipsis" || (!!webkitLineClamp && webkitLineClamp !== "none"))
  })
}

/** Points up or down, and swings around in between */
function SortArrow({ way, small }: { way: Sorted["way"]; small?: boolean }) {
  return (
    <ArrowUp
      aria-hidden
      data-turns=""
      className={cn("transition-[rotate,scale] duration-300 ease-out motion-reduce:transition-none", small ? "h-3 w-3" : "h-4 w-4", way === -1 && "rotate-180")}
    />
  )
}

/** Amhra's table and list: search, drop-down filters, sorting, pages and live rows. */
export function DataTable<Row>({
  rows: own,
  columns = NO_COLUMNS,
  item,
  rowKey,
  section,
  sorts,
  searchLabel,
  searchPlaceholder,
  searchText,
  emptyMessage,
  pageSizes = [10, 25, 50],
  live,
  instead,
  onOpen,
  more,
  reveal,
  className,
}: DataTableProps<Row>) {
  const t = useT()
  const reduce = useReducedMotion()
  const [query, setQuery] = React.useState("")
  const [picked, setPicked] = React.useState<Record<string, string>>({})
  const [sorted, setSorted] = React.useState<Sorted | null>(null)
  const [pageSize, setPageSize] = React.useState(pageSizes[0])
  const [view, setView] = React.useState<View<Row>>(TOP)
  const [frozen, setFrozen] = React.useState<Row[] | null>(null)
  // Counts page turns; `way` is 1 for a later page and -1 for an earlier one
  const [turn, setTurn] = React.useState({ count: 0, way: 1 })
  const [turning, setTurning] = React.useState(false)
  const root = React.useRef<HTMLDivElement>(null)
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

  const filter = React.useMemo<TableFilter>(
    () => ({ text: query.trim(), picked: Object.fromEntries(Object.entries(picked).filter(([, value]) => value !== ALL)) }),
    [query, picked]
  )
  const found = more?.found(filter)
  const rows = React.useMemo(() => {
    if (!found?.length) return own
    const there = new Set(own.map(rowKey))
    return [...own, ...found.filter((row) => !there.has(rowKey(row)))]
  }, [own, found, rowKey])

  const paused = live && frozen !== null
  const given = React.useMemo(() => {
    if (!paused) return rows
    if (!more) return frozen
    // Older rows still come in at the end while it is paused
    const end = frozen.length ? rowKey(frozen[frozen.length - 1]) : undefined
    const at = rows.findLastIndex((row) => rowKey(row) === end)
    return at < 0 ? frozen : [...frozen, ...rows.slice(at + 1)]
  }, [paused, frozen, rows, more, rowKey])
  const source = React.useMemo(() => {
    if (view.top || view.kept.length === 0) return given
    const there = new Set(given.map(rowKey))
    return [...given, ...view.kept.filter((row) => !there.has(rowKey(row)))]
  }, [given, view, rowKey])

  // Rows that came in while paused
  const missed = React.useMemo(() => {
    if (!paused) return 0
    const seen = new Set(given.map(rowKey))
    return rows.reduce((n, row) => (seen.has(rowKey(row)) ? n : n + 1), 0)
  }, [paused, given, rows, rowKey])

  // A picked value that no row has any more: back to all
  const gone = Object.keys(picked).find(
    (id) =>
      picked[id] !== ALL &&
      !columns.find((column) => column.id === id)?.choices?.options.some((option) => option.value === picked[id]),
  )
  if (gone) setPicked({ ...picked, [gone]: ALL })

  const sortable = React.useMemo(() => (columns.length > 0 ? columns.flatMap(sortOf) : (sorts ?? [])), [columns, sorts])
  const sortedBy = sorted ? sortable.find((by) => by.id === sorted.id) : undefined
  const way = sorted?.way ?? 1

  const filtered = React.useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const textIn = (row: Row) =>
      searchText?.(row) ??
      (columns.length > 0
        ? columns.map((column) => column.text?.(row) ?? wordsOf(column.cell(row))).join(" ")
        : (item && wordsOf(item(row))) || wordsIn(row))
    const fits = source.filter((row) => {
      for (const column of columns) {
        const choice = picked[column.id] ?? ALL
        if (column.choices && choice !== ALL && column.choices.value(row) !== choice) return false
      }
      if (words.length === 0) return true
      const text = `${textIn(row)} ${section?.(row)?.title ?? ""}`.toLowerCase()
      return words.every((word) => text.includes(word))
    })
    // Sections stay where they are, each is sorted by itself
    const parts = section ? bySection(fits, section).map((part) => part.items) : [fits]
    return parts.flatMap((items) => (sortedBy ? sortRows(items, sortedBy, way, LANG_TAGS[t.lang]) : items))
  }, [source, columns, item, searchText, section, query, picked, sortedBy, way, t.lang])

  const keys = React.useMemo(() => filtered.map(rowKey), [filtered, rowKey])
  const total = filtered.length
  const pages = Math.max(1, Math.ceil(total / pageSize))

  // All on one page: from the top again, unless one of them is in use
  if (!view.top && !view.active && total <= pageSize) setView(TOP)

  const [revealed, setRevealed] = React.useState<string>()
  // Just added, but the search or a filter hides it
  if (reveal !== undefined && reveal !== revealed && !keys.includes(reveal) && source.some((row) => rowKey(row) === reveal)) {
    if (query) setQuery("")
    if (Object.keys(picked).length > 0) setPicked({})
  }

  const pageStart = (index: number) => Math.floor(index / pageSize) * pageSize
  // Gone, so it is shown again if it is added again
  if (revealed !== undefined && !source.some((row) => rowKey(row) === revealed)) setRevealed(undefined)
  if (reveal !== undefined && reveal !== revealed && keys.includes(reveal)) {
    const first = pageStart(keys.indexOf(reveal))
    setRevealed(reveal)
    setView(first === 0 ? TOP : { top: false, anchors: keys.slice(first, first + pageSize), fallback: first, kept: [] })
  }

  // Rows that arrived since the last update glow for a moment
  // (worked out while rendering, React's way of keeping state in step)
  const [last, setLast] = React.useState(given)
  const [fresh, setFresh] = React.useState<Set<string>>(() => new Set())
  if (last !== given) {
    const before = new Set(last.map(rowKey))
    const now = new Set(given.map(rowKey))
    const came = [...now].filter((key) => !before.has(key))
    setLast(given)
    // Older ones that were loaded at the end are not news
    const end = more ? given.findLastIndex((row) => before.has(rowKey(row))) : given.length
    const older = new Set(more ? given.slice(end + 1).map(rowKey) : [])
    setFresh(new Set(came.filter((key) => !older.has(key))))
    if (live && !view.top && came.length > 0) {
      // Gone from the end while others came: pushed out, not removed. With
      // nothing left of before, it is other data, unless a row is in use
      const stays = last.findLastIndex((row) => now.has(rowKey(row)))
      const pushed = stays < 0 && !view.active ? [] : last.slice(stays + 1).filter((row) => view.anchors.includes(rowKey(row)))
      if (pushed.length > 0) setView({ ...view, kept: [...pushed, ...view.kept] })
    }
  }

  // The first row shown. Pinned pages find their row again after an update,
  // or show the page it was on
  let start = 0
  if (!view.top && total > pageSize) {
    const at = new Map(keys.map((key, i) => [key, i]))
    const found = at.get(view.anchors.find((key) => at.has(key)) ?? "") ?? -1
    start = found >= 0 ? found : pageStart(Math.min(view.fallback, total - 1))
    // Rows that came in between must not push the one in use off the page
    const using = at.get(view.active ?? "")
    if (using !== undefined) start = Math.min(Math.max(start, using - pageSize + 1), using)
  }
  const shown = filtered.slice(start, start + pageSize)
  const page = Math.min(pages, Math.floor(start / pageSize) + 1)
  const active = view.top ? undefined : view.active

  function hold(target: EventTarget) {
    const key = live && (target as Element).closest<HTMLElement>("tr[data-row]")?.dataset.row
    if (!key || key === active) return
    setView(
      view.top
        ? { top: false, anchors: keys.slice(start, start + pageSize), fallback: start, kept: [], active: key, back: true }
        : { ...view, active: key }
    )
  }
  // Clicked or tabbed away from the table: the row is no longer in use
  const letGo = React.useEffectEvent((to: EventTarget | null) => {
    if (view.top || !(to instanceof Element) || root.current?.contains(to)) return
    const popup = to.closest(POPUPS)
    if (popup && !popup.contains(root.current)) return
    // Nor may a form go away while it is filled in
    const row = shown.find((one) => rowKey(one) === active)
    if (row && instead?.(row)) return
    setView(view.back ? TOP : { ...view, active: undefined })
  })
  React.useEffect(() => {
    if (active === undefined) return
    const away = (event: Event) => letGo(event.target)
    document.addEventListener("click", away, true)
    document.addEventListener("focusin", away)
    return () => {
      document.removeEventListener("click", away, true)
      document.removeEventListener("focusin", away)
    }
  }, [active])

  /** Rows no longer in the data that are on the page from `first` on */
  const keptOf = (first: number) => {
    if (view.top) return []
    const there = new Set(keys.slice(first, first + pageSize))
    return view.kept.filter((row) => there.has(rowKey(row)))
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
      setView(clamped === 0 ? TOP : { top: false, anchors: keys.slice(clamped, clamped + pageSize), fallback: clamped, kept: keptOf(clamped) })
    })
  }

  // The next page is there before it is turned to
  const rest = more?.state(filter) ?? "all"
  const wants = rest === "more" && (start + pageSize * 2 > total || (!!sortedBy && source.length < SORTED))
  const load = React.useEffectEvent(() => more?.load(filter))
  React.useEffect(() => {
    if (wants) load()
  }, [wants, total, filter])

  // Between two parts it is still at it
  const fetching = rest === "loading" || wants
  const share = more?.share(filter)

  const again = rest === "failed" && (
    <Button size="sm" variant="secondary" onClick={() => more?.load(filter)}>
      {t("table.loadFailed")}
    </Button>
  )

  // The row whose words are all shown in a popup
  const [detail, setDetail] = React.useState<Row | null>(null)
  const [detailed, setDetailed] = React.useState(false)
  const showDetail = (row: Row) => {
    setDetail(row)
    setDetailed(true)
  }
  const inDetail = detail && (source.find((row) => rowKey(row) === rowKey(detail)) ?? detail)

  const scroller = React.useRef<HTMLDivElement>(null)
  // Rows with cut-off words can be reached with the keyboard too
  React.useEffect(() => {
    const el = scroller.current
    if (!el) return
    let frame = 0
    const mark = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const rows = [...el.querySelectorAll<HTMLElement>("tr[data-row]")]
        // All measured first: changing one in between would lay out the table again
        const cut = rows.map((row) => "shows" in row.dataset && cutOff(row, el))
        rows.forEach((row, i) => {
          row.toggleAttribute("data-cut", cut[i])
          if (cut[i]) row.tabIndex = 0
          else row.removeAttribute("tabindex")
        })
      })
    }
    mark()
    const sizes = new ResizeObserver(mark)
    sizes.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
    }
  })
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
  // A heading is in line with the words of the rows
  const sectionSides = list ? "px-3" : item ? "px-3 @[54rem]:px-4" : "px-4"
  const searched = searchLabel !== false && (!!searchLabel || !!query || rows.length > FEW)
  // All rows fit on the smallest page: nothing to turn or to choose
  // The newer rows above, while the page waits for the row in use
  const waiting = paused ? missed : !view.top && view.back ? start : 0
  const canSort = rows.length > 1
  // Where there are no headings to press. A few rows need no menu
  const sortMenu = sortable.length > 0 && (rows.length > 2 || !!sortedBy) && (list || !!item || columns.some((column) => TUCKED.test(column.className ?? "")))
  // Not where the headings are
  const menuOnly = list ? "" : item ? NARROW : "md:hidden"
  const sortAs = (next: Sorted | null) => {
    setSorted(next)
    setFresh(new Set())
    setView(TOP)
  }
  /** A heading: its first way, then the other way round, then as the rows came */
  const turnSort = (by: SortBy<Row>) => {
    const first = firstWay(rows, by)
    sortAs(sortedBy?.id !== by.id ? { id: by.id, way: first } : way === first ? { id: by.id, way: first === 1 ? -1 : 1 } : null)
  }
  const paged = rows.length > Math.min(...pageSizes) || start > 0

  const copyOut = useCopyOut()
  useContextActions(root, (target) => {
    const cell = target.closest<HTMLElement>("tbody td")
    const row = cell?.closest("tr")
    const whole = onOpen ? undefined : shown.find((one) => rowKey(one) === row?.dataset.row)
    const narrowed = !!query || Object.values(picked).some((choice) => choice !== ALL)
    return [
      ...(whole && !instead?.(whole) ? [{ label: t("table.details"), icon: <ScanText />, run: () => showDetail(whole) }] : []),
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
      <div className="relative rounded-xl border border-ink/10 bg-panel">
        {(searched || choiceColumns.length > 0 || live || sortMenu) && (
          <div className={cn("group/bar relative flex flex-wrap items-center gap-1 border-b border-ink/10 p-1.5", !searched && choiceColumns.length === 0 && !live && menuOnly)}>
            {/* The line under it lights up while something is searched for */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 -bottom-px h-px scale-x-0 bg-(image:--amhra-rainbow-loop) opacity-0 shadow-[0_0_10px_rgb(163_92_255/0.6)] transition-[scale,opacity] duration-300 ease-out group-has-[input:focus-visible]/bar:scale-x-100 group-has-[input:focus-visible]/bar:opacity-100 motion-reduce:transition-none"
            />
            {searched && (
              <div className="relative min-w-0 flex-1 basis-56">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-zinc-500"
                />
                <Input
                  type="search"
                  aria-label={searchLabel || t("table.search")}
                  placeholder={searchPlaceholder ?? t("table.search")}
                  // More than this is not looked for (see `getLogs`)
                  maxLength={200}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setView(TOP)
                  }}
                  className={cn(PLAIN, "bg-none pl-9 shadow-none")}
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
                <SelectTrigger aria-label={column.choices!.label} className={cn(PLAIN, "w-auto min-w-32 hover:bg-ink/[0.05]")}>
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
            {sortMenu && (
              <div className={cn("flex items-center", menuOnly)}>
                <Select
                  value={sortedBy?.id ?? ALL}
                  onValueChange={(id) => {
                    const by = sortable.find((one) => one.id === id)
                    sortAs(by ? { id, way: firstWay(rows, by) } : null)
                  }}
                >
                  <SelectTrigger aria-label={t("table.sort")} className={cn(PLAIN, "w-auto hover:bg-ink/[0.05]")}>
                    <ArrowUpDown aria-hidden className="h-4 w-4 shrink-0 text-zinc-500" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>{t("table.sortNone")}</SelectItem>
                    {sortable.map((by) => (
                      <SelectItem key={by.id} value={by.id}>
                        {by.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {sortedBy && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t(way === 1 ? "table.sortUp" : "table.sortDown")}
                    title={t(way === 1 ? "table.sortUp" : "table.sortDown")}
                    onClick={() => sortAs({ id: sortedBy.id, way: way === 1 ? -1 : 1 })}
                  >
                    <SortArrow way={way} />
                  </Button>
                )}
              </div>
            )}
            {live && (
              <div className="ml-auto flex items-center gap-1">
                {waiting > 0 && (
                  <Button size="sm" variant="secondary" onClick={() => (paused ? setFrozen(null) : goTo(0))}>
                    {t.plural("table.newRows", waiting)}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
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
        <div className="relative overflow-clip rounded-[inherit]">
          <div ref={scroller} className="overflow-x-auto rounded-[inherit]">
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
                      {columns.map((column) => {
                        const by = canSort ? sortable.find((one) => one.id === column.id) : undefined
                        const on = !!by && by.id === sortedBy?.id
                        return (
                          <TableHead
                            key={column.id}
                            aria-sort={on ? (way === 1 ? "ascending" : "descending") : undefined}
                            className={cn("whitespace-nowrap", column.className)}
                          >
                            {by ? (
                              <button
                                type="button"
                                onClick={() => turnSort(by)}
                                className={cn(
                                  "group/sort relative -mx-1.5 rounded-md px-1.5 py-1 uppercase transition-colors hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60",
                                  on && "text-ink",
                                )}
                              >
                                {column.header}
                                {/* Beside the words, in the space between the columns: these stay as wide as they were */}
                                <span
                                  aria-hidden
                                  className={cn(
                                    "absolute top-1/2 left-full -ml-1 -translate-y-1/2 transition-[opacity,scale] duration-200 motion-reduce:transition-none",
                                    on ? "opacity-100" : "scale-50 opacity-0 group-hover/sort:scale-100 group-hover/sort:opacity-50 group-focus-visible/sort:scale-100 group-focus-visible/sort:opacity-50",
                                  )}
                                >
                                  <SortArrow small way={on ? way : 1} />
                                </span>
                              </button>
                            ) : (
                              column.header
                            )}
                          </TableHead>
                        )
                      })}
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
                    // As soon as the button is down, so that the row is still there for the click.
                    // A finger may be about to scroll
                    onPointerDownCapture={(event: React.PointerEvent) => event.pointerType === "mouse" && hold(event.target)}
                    onClickCapture={(event: React.MouseEvent) => hold(event.target)}
                    onContextMenuCapture={(event: React.MouseEvent) => hold(event.target)}
                    onFocusCapture={(event: React.FocusEvent) => hold(event.target)}
                  >
                    <AnimatePresence initial={false}>
                      {shown.flatMap((row, i) => {
                        const key = rowKey(row)
                        const under = section?.(row)
                        const heading = under && under.key !== (i > 0 ? section?.(shown[i - 1])?.key : undefined) && (
                          <Moving as="tr"
                            role={list ? "presentation" : undefined}
                            key={`section:${under.key}`}
                            data-section={under.key}
                            sharp={shown.length > 25}
                            layout={reduce || turning || pulling ? false : "position"}
                            initial={false}
                            transition={SOFT_SPRING}
                            className="group/heading border-b border-ink/5 bg-ink/[0.02]"
                          >
                            <th
                              scope={list ? undefined : "rowgroup"}
                              role={list ? "presentation" : undefined}
                              colSpan={columns.length || 1}
                              className={cn(SECTION, SECTION_PAD, sectionSides, "group-data-under/heading:text-transparent")}
                            >
                              {under.title}
                            </th>
                          </Moving>
                        )
                        const isNew = fresh.has(key)
                        const whole = instead?.(row)
                        const line = (
                          <Moving as="tr"
                            role={list ? "listitem" : undefined}
                            key={key}
                            data-row={key}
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
                              key === active && "bg-ink/[0.06] hover:bg-ink/[0.06]",
                              onOpen && "cursor-pointer",
                              // Only looks like it can be clicked where that shows more
                              "data-cut:cursor-pointer outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 focus-visible:ring-inset",
                            )}
                            data-shows={!onOpen && !whole ? "" : undefined}
                            onKeyDown={(event: React.KeyboardEvent<HTMLElement>) => {
                              if (event.key !== "Enter" || event.target !== event.currentTarget || !event.currentTarget.matches("[data-shows][data-cut]")) return
                              event.preventDefault()
                              showDetail(row)
                            }}
                            onClick={
                              (event: React.MouseEvent<HTMLElement>) => {
                                // Its own buttons and links do their own thing, and selecting text is not a click
                                const target = event.target as HTMLElement
                                if (target.closest(PARTS) || !event.currentTarget.contains(target)) return
                                if (window.getSelection()?.toString()) return
                                if (onOpen) onOpen(row)
                                else if (!whole && cutOff(event.currentTarget, scroller.current)) showDetail(row)
                              }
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
                        return heading ? [heading, line] : [line]
                      })}
                    </AnimatePresence>
                    {shown.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={columns.length || 1} className="h-24 text-center text-zinc-400">
                          {rest === "more" || rest === "loading" ? (
                            <Progress
                              value={share}
                              max={1}
                              label={t("table.searching")}
                              detail={share === undefined ? undefined : `${Math.floor(share * 100)}%`}
                              className="mx-auto max-w-60"
                            />
                          ) : rest === "failed" ? (
                            again
                          ) : (
                            (emptyMessage ?? t("common.noResults"))
                          )}
                        </TableCell>
                      </TableRow>
                    )}
                  </Moving>
                </AnimatePresence>
              </table>
            </motion.div>
          </div>
          {section && <SectionBar table={box} rows={shown} way={turning ? turn.way : 0} className={sectionSides} />}
        </div>
        {/* Along the lower edge while more rows are on their way, not for those that are there at once */}
        <AnimatePresence>
          {fetching && shown.length > 0 && (
            <motion.div
              className="pointer-events-none absolute inset-x-3 bottom-0 z-10"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { delay: 0.15, duration: 0.2 } }}
              exit={{ opacity: 0, transition: { duration: 0.35 } }}
            >
              {/* Always enough of it to see that it moves */}
              <Progress thin hideLabel value={share && Math.max(share, 0.06)} max={1} label={t("common.loading")} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {(paged || (rest === "failed" && total > 0)) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="mr-auto text-xs tabular-nums text-zinc-400" aria-live="polite">
            {total === 0
              ? rest === "all" ? t("table.rangeNone") : rest === "failed" ? "" : t("table.searching")
              : t(rest !== "all" ? "table.rangeMore" : "table.range", {
                  from: start + 1,
                  to: Math.min(start + pageSize, total),
                  total,
                })}
          </p>
          {total > 0 && again}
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
              loading={rest === "loading" && start + pageSize >= total}
              disabled={start + pageSize >= total}
              onClick={() => goTo(start + pageSize)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </nav>
        </div>
      )}

      <Dialog open={detailed} onOpenChange={setDetailed}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const rows = root.current?.querySelectorAll<HTMLElement>("tr[data-row]") ?? []
            Array.from(rows)
              .find((row) => detail && row.dataset.row === rowKey(detail))
              ?.focus({ preventScroll: true })
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("table.details")}</DialogTitle>
            <DialogDescription className="sr-only">{t("table.detailsHint")}</DialogDescription>
          </DialogHeader>
          {inDetail && (
            <div className="amhra-whole min-w-0 text-sm">
              {list ? (
                item?.(inDetail)
              ) : (
                <dl className="divide-y divide-ink/5">
                  {columns
                    .filter((column) => column.id !== ACTIONS)
                    .map((column) => (
                      <div key={column.id} className="grid gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
                        <dt className="text-xs font-semibold tracking-wide text-zinc-400 uppercase sm:pt-0.5">{column.header}</dt>
                        <dd className="min-w-0 text-zinc-200">{column.cell(inDetail)}</dd>
                      </div>
                    ))}
                </dl>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
