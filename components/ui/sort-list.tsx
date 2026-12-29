"use client"

import * as React from "react"
import { AnimatePresence } from "framer-motion"
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, GripVertical } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { WipeAway } from "@/components/shared/wipe-out"
import type { Action } from "@/components/ui/action-menu"
import { useContextActions } from "@/hooks/use-context-actions"
import { useSort } from "@/hooks/use-sort"
import type { T } from "@/lib/i18n/translate"
import { cn } from "@/lib/utils"

/** For the menu of something that can be moved in a row of `total` */
export function sortActions(t: T, at: number, total: number, moveTo: (to: number) => void, disabled?: boolean): Action[] {
  const first = disabled || at <= 0
  const last = disabled || at >= total - 1
  return [
    { label: t("sort.first"), icon: <ArrowUpToLine />, disabled: first, run: () => moveTo(0) },
    { label: t("sort.earlier"), icon: <ArrowUp />, disabled: first, run: () => moveTo(at - 1) },
    { label: t("sort.later"), icon: <ArrowDown />, disabled: last, run: () => moveTo(at + 1) },
    { label: t("sort.last"), icon: <ArrowDownToLine />, disabled: last, run: () => moveTo(total - 1) },
  ]
}

/**
 * A list to put in order. Drag a row, on a phone by its grip or after a short
 * hold; or use the arrow keys on the grip, or the menu of a right-click.
 */
export function SortList<Item>({
  items,
  idOf,
  nameOf,
  onSort,
  numbered,
  actions,
  disabled,
  className,
  children,
  ...props
}: {
  items: Item[]
  /** Must be different for each, and stay the same */
  idOf: (item: Item) => string
  /** What it is called, for screen readers */
  nameOf: (item: Item) => string
  /** Once it is let go, not on the way */
  onSort: (items: Item[]) => void
  /** Shows each one's number */
  numbered?: boolean
  /** More for its menu */
  actions?: (item: Item) => Action[]
  disabled?: boolean
  className?: string
  children: (item: Item) => React.ReactNode
  "aria-label"?: string
}) {
  const t = useT()
  const root = React.useRef<HTMLUListElement>(null)
  const byId = new Map(items.map((item) => [idOf(item), item]))
  const { order, held, said, moveTo } = useSort({
    root,
    ids: [...byId.keys()],
    onSort: (ids) => onSort(ids.map((id) => byId.get(id)!)),
    nameOf: (id) => nameOf(byId.get(id)!),
    list: true,
    off: disabled,
  })
  useContextActions(root, (target) => {
    const id = target.closest<HTMLElement>("[data-tag]")?.dataset.tag
    const item = id === undefined ? undefined : byId.get(id)
    if (id === undefined || !item) return []
    const more = actions?.(item) ?? []
    return [...sortActions(t, order.indexOf(id), order.length, (to) => moveTo(id, to), disabled), ...more.map((one, i) => (i ? one : { ...one, apart: true }))]
  })

  return (
    <>
      <ul ref={root} {...props} className={cn("relative grid gap-1.5", disabled && "opacity-50", className)}>
        <AnimatePresence initial={false}>
          {order.map((id, at) => {
            const item = byId.get(id)!
            return (
              <WipeAway
                key={id}
                as="li"
                tag={id}
                still={!disabled}
                className={cn("transition-[scale] duration-200 ease-out data-ready:z-20 data-ready:scale-[1.015] motion-reduce:transition-none", held === id && "z-20 scale-[1.025]")}
                inner={cn(
                  "min-h-12 w-full select-none gap-2 rounded-xl border border-ink/10 bg-panel py-1.5 pl-1 pr-2 text-sm text-zinc-100 transition-[border-color,box-shadow] duration-200",
                  !disabled && "pointer-fine:cursor-grab",
                  held === id ? "amhra-ring cursor-grabbing border-transparent shadow-[0_14px_36px_-12px_var(--amhra-shade),0_0_30px_-12px_rgba(92,225,255,0.6)]" : "hover:border-ink/20"
                )}
              >
                <button
                  type="button"
                  data-grip=""
                  data-no-hold=""
                  data-no-rubber=""
                  data-no-pull=""
                  disabled={disabled}
                  aria-label={t("sort.grip", { name: nameOf(item) })}
                  className="amhra-icon-button grid h-10 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-zinc-500 transition-colors hover:text-zinc-200 active:cursor-grabbing focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"
                >
                  <GripVertical aria-hidden className="h-4 w-4" />
                </button>
                {numbered && <span className="w-5 shrink-0 text-right text-xs tabular-nums text-zinc-500">{at + 1}</span>}
                {children(item)}
              </WipeAway>
            )
          })}
        </AnimatePresence>
      </ul>
      <span role="status" className="sr-only">
        {said}
      </span>
    </>
  )
}
