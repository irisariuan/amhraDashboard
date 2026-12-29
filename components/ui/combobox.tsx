"use client"

import * as React from "react"
import { AnimatePresence, useReducedMotion } from "framer-motion"
import { Check, ChevronDown, Copy, Trash2, X } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { Spinner } from "@/components/shared/spinner"
import { sortActions } from "@/components/ui/sort-list"
import { HELD_TAG, sortedTag } from "@/components/ui/tags-input"
import type { Action } from "@/components/ui/action-menu"
import { WipeAway, WipeOut } from "@/components/shared/wipe-out"
import { BOX, FIELD, INSIDE_BUTTON } from "@/components/ui/field"
import { MENU_LINE, MenuPanel } from "@/components/ui/menu-panel"
import { useContextActions } from "@/hooks/use-context-actions"
import { useCopyOut } from "@/hooks/use-copy-out"
import { useSlidePick } from "@/hooks/use-slide-pick"
import { useSort } from "@/hooks/use-sort"
import { bySection, type Section } from "@/lib/sections"
import { WIPING } from "@/hooks/use-wiped"
import { cn } from "@/lib/utils"

/*
  Drop-downs you can type in, for long lists: `Combobox` picks one,
  `MultiSelect` picks several and shows them as tags.
*/

// A long list is slow to draw at once: this many lines at first, and as many
// more each time its end comes near
const PART = 60
/** How near the end (px, and in lines for the keys) the next ones are added */
const NEAR = 600
const NEAR_LINES = 16

/** Lies at the end of what is drawn of a list, and tells when that comes near */
function NearEnd({ onNear }: { onNear: () => void }) {
  const mark = React.useRef<HTMLDivElement>(null)
  const near = React.useEffectEvent(onNear)
  React.useEffect(() => {
    const el = mark.current!
    // The list scrolls inside of its box
    const sight = new IntersectionObserver(([entry]) => entry.isIntersecting && near(), { root: el.parentElement, rootMargin: `${NEAR}px 0px` })
    sight.observe(el)
    return () => sight.disconnect()
  }, [])
  return <div ref={mark} aria-hidden className="h-px" />
}

export interface Choice {
  value: string
  label: string
  /** Small text behind the label, which can be searched for too */
  hint?: string
  /** In front of the label: an avatar, a # or a colour */
  icon?: React.ReactNode
  /** Listed under its heading, which can be searched for too. Those without one come first */
  section?: Section
  disabled?: boolean
}

interface Shared {
  options: Choice[]
  placeholder?: string
  /** For lists that are searched elsewhere: told what is typed, and shows `options` as they are */
  onSearch?: (query: string) => void
  /** A line to pick for what is typed itself, where no option is just that; null for what cannot be picked */
  own?: (typed: string) => Choice | null
  /** What can be typed, under the list while nothing is typed or found */
  tip?: string
  /** Still looking */
  loading?: boolean
  disabled?: boolean
  id?: string
  className?: string
  "aria-label"?: string
}

// Capital letters, accents and full-width letters make no difference
const plain = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

/** The label with what was typed standing out in it */
function Marked({ text, query }: { text: string; query: string }) {
  const at = query ? plain(text).indexOf(query) : -1
  // Letters that fall apart when made plain would shift the place
  if (at < 0 || plain(text).length !== text.length) return text
  return (
    <>
      {text.slice(0, at)}
      <span className="font-semibold text-sky-300">{text.slice(at, at + query.length)}</span>
      {text.slice(at + query.length)}
    </>
  )
}

/** Lines in order, split where another section begins */
function splitParts(lines: Choice[]) {
  const parts: { section?: Section; items: Choice[]; first: number }[] = []
  lines.forEach((line, i) => {
    const last = parts[parts.length - 1]
    if (last && last.section?.key === line.section?.key) last.items.push(line)
    else parts.push({ section: line.section, items: [line], first: i })
  })
  return parts
}

function Picker({
  options,
  chosen,
  multi,
  shown = "",
  onPick,
  onBackspace,
  onClear,
  onDrop,
  more,
  nameOf,
  lead,
  placeholder,
  onSearch,
  own,
  tip,
  loading,
  disabled,
  id: inputId,
  className,
  "aria-label": label,
}: Shared & {
  chosen: string[]
  multi?: boolean
  /** What the field says while nothing is typed */
  shown?: string
  onPick: (choice: Choice) => void
  /** Backspace in an empty field */
  onBackspace?: () => void
  onClear?: () => void
  /** Takes one of several away, or without a value all of them */
  onDrop?: (value?: string) => void
  /** More for the menu of one of several */
  more?: (value: string) => Action[]
  /** What a chosen one is called */
  nameOf?: (value: string) => string
  /** In the field before the text */
  lead?: React.ReactNode
}) {
  const reduce = useReducedMotion()
  // What was just cleared, while it is wiped away
  const [gone, setGone] = React.useState<React.ReactNode>(null)
  const t = useT()
  const id = React.useId()
  const box = React.useRef<HTMLDivElement>(null)
  const input = React.useRef<HTMLInputElement>(null)
  const list = React.useRef<HTMLDivElement>(null)
  const touchedRef = React.useRef(-Infinity)
  const [open, setOpen] = React.useState(false)
  // null while nothing has been typed since it opened
  const [typed, setTyped] = React.useState<string | null>(null)
  const [active, setActive] = React.useState<string | null>(null)

  // Also when the page empties it, as after sending a form
  const [last, setLast] = React.useState({ shown, lead })
  if (shown !== last.shown) {
    setLast({ shown, lead })
    if (!shown && !multi && !reduce && typed === null)
      setGone(
        <>
          {last.lead}
          {last.shown}
        </>
      )
    else if (shown) setGone(null)
  }

  const query = plain(typed ?? "").trim()
  const sorted = React.useMemo(() => (options.some((o) => o.section) ? bySection(options, (o) => o.section).flatMap((part) => part.items) : options), [options])
  const found = onSearch || !query ? sorted : sorted.filter((o) => [o.label, o.hint, o.section?.title].some((text) => plain(text ?? "").includes(query)))
  // Full-width letters and digits, as typed on Japanese keyboards, are made plain
  const typedOwn = (query && own?.(typed!.normalize("NFKC").trim())) || null
  const extra = typedOwn && !options.some((o) => o.value === typedOwn.value) ? [typedOwn] : []
  const [drawn, setDrawn] = React.useState(PART)
  const rest = found.length > drawn
  const addMore = () => setDrawn((now) => now + PART)
  // After the others, or before them if their end is far away
  const lines = found.length > PART ? [...extra, ...found.slice(0, drawn)] : [...found, ...extra]
  // `first` is the place of its first line among all of them
  const parts = splitParts(lines)
  const usable = lines.filter((o) => !o.disabled)
  // The options may have changed since: then the first one is next
  const at = usable.some((o) => o.value === active) ? active : query ? (usable[0]?.value ?? null) : null
  // With nothing typed, a list that is searched elsewhere may have nothing to show yet
  const listed = open && (lines.length > 0 || !!query || !onSearch)
  const lineId = (value: string) => `${id}-${encodeURIComponent(value)}`

  const sliding = useSlidePick({ list, setActive, pick })

  function pick(value: string) {
    const choice = [...options, ...extra].find((o) => o.value === value)
    if (!choice || choice.disabled) return
    onPick(choice)
    if (multi) {
      // Stays open for the next one
      if (typed) search("")
      setActive(value)
    } else close()
  }
  function search(text: string) {
    setTyped(text)
    setDrawn(PART)
    list.current?.firstElementChild?.scrollTo(0, 0)
    onSearch?.(text.trim())
  }
  function show() {
    if (disabled || open) return
    setActive(multi ? null : (chosen[0] ?? null))
    // As far as the one that is chosen, which it opens at
    setDrawn(PART + (multi ? 0 : Math.max(sorted.findIndex((o) => o.value === chosen[0]), 0)))
    setOpen(true)
  }
  function close() {
    setOpen(false)
    if (typed) onSearch?.("")
    setTyped(null)
  }

  const copyOut = useCopyOut()
  useContextActions(box, (target) => {
    const tag = target.closest<HTMLElement>("[data-tag]")?.dataset.tag
    const names = chosen.map((value) => (multi ? nameOf?.(value) : shown) ?? value)
    return [
      { label: t("menu.showOptions"), icon: <ChevronDown />, disabled: disabled || open, run: () => (input.current?.focus(), show()) },
      { label: t(multi ? "menu.copyAll" : "menu.copyText"), icon: <Copy />, disabled: !chosen.length, run: () => copyOut(names.join(", ")) },
      ...(tag !== undefined && onDrop ? [{ label: t("common.remove"), icon: <X />, disabled, run: () => onDrop(tag) }] : []),
      ...(tag !== undefined && more ? more(tag) : []),
      ...(multi && onDrop ? [{ label: t("menu.removeAll"), icon: <Trash2 />, danger: true, disabled: disabled || !chosen.length, run: () => onDrop() }] : []),
    ]
  })

  function onKeyDown(event: React.KeyboardEvent) {
    // Enter that ends a word in a Japanese, Korean or Chinese keyboard picks
    // nothing. Safari sends it after the word, marked 229
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === "Backspace" && !typed && onBackspace) return onBackspace()
    if (event.key === "Tab") return close()
    if (event.key === "Escape") {
      if (!open) return
      event.preventDefault()
      event.stopPropagation()
      return close()
    }
    if (event.key === "Enter") {
      if (!open) return
      event.preventDefault()
      if (at !== null) pick(at)
      return
    }
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key]
    if (!step) return
    event.preventDefault()
    if (!open) return show()
    if (!usable.length) return
    const now = usable.findIndex((o) => o.value === at)
    const to = now < 0 ? (step > 0 ? 0 : usable.length - 1) : Math.min(Math.max(now + step, 0), usable.length - 1)
    setActive(usable[to].value)
    if (rest && to > usable.length - NEAR_LINES) addMore()
  }

  const line = (option: Choice, i: number) => {
    const on = chosen.includes(option.value)
    return (
      <div
        key={option.value}
        id={lineId(option.value)}
        role="option"
        data-value={option.value}
        aria-selected={on}
        aria-disabled={option.disabled || undefined}
        // More of them than are drawn
        aria-setsize={rest ? found.length + extra.length : undefined}
        aria-posinset={rest ? i + 1 : undefined}
        data-highlighted={at === option.value || undefined}
        onPointerMove={(event) => {
          // Safari on phones reports a tap as a mouse move too
          const mouse = event.pointerType === "mouse" && event.timeStamp - touchedRef.current > 1000
          if (mouse && active !== option.value) setActive(option.disabled ? null : option.value)
        }}
        onClick={() => !sliding.justSlid() && pick(option.value)}
        className={cn(MENU_LINE, "gap-2")}
      >
        {on && <Check aria-hidden className="absolute left-2 h-4 w-4 text-sky-300" />}
        {option.icon}
        <span className="min-w-0 truncate">
          <Marked text={option.label} query={query} />
        </span>
        {option.hint && (
          <span className="ml-auto max-w-[45%] shrink-0 truncate pl-2 text-xs text-zinc-500">
            <Marked text={option.hint} query={query} />
          </span>
        )}
      </div>
    )
  }

  return (
    <div
      ref={box}
      data-state={listed ? "open" : "closed"}
      className={cn(
        FIELD,
        BOX,
        "h-auto min-h-10 cursor-text gap-1.5 py-0 pr-1 data-[state=open]:border-transparent",
        className
      )}
      // Anywhere in the box is the field
      onMouseDown={(event) => {
        if (event.target === input.current) return
        event.preventDefault()
      }}
      onClick={(event) => {
        if (disabled || (event.target as Element).closest("button, [popover]")) return
        input.current?.focus()
        if (!open && !multi) input.current?.select()
        show()
      }}
    >
      {/* What is typed is no longer the option chosen before */}
      {(multi || typed === null) && lead}
      <input
        ref={input}
        id={inputId}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-expanded={listed}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && at !== null ? lineId(at) : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint={multi ? "enter" : "done"}
        disabled={disabled}
        placeholder={placeholder}
        value={typed ?? shown}
        onChange={(event) => {
          setGone(null)
          show()
          search(event.target.value)
          setActive(null)
        }}
        onKeyDown={onKeyDown}
        onBlur={(event) => {
          if (event.relatedTarget && !box.current?.contains(event.relatedTarget)) close()
        }}
        className={cn("h-9 min-w-[5rem] flex-1 truncate bg-transparent outline-hidden placeholder:text-zinc-400 disabled:cursor-not-allowed", gone && WIPING)}
      />
      {gone && (
        <WipeOut placeholder={placeholder} done={() => setGone(null)} className="left-3 right-20">
          {gone}
        </WipeOut>
      )}
      {loading && <Spinner decorative className="h-4 w-4 shrink-0 lg:h-4 lg:w-4" />}
      {onClear && chosen.length > 0 && !disabled && (
        <button
          type="button"
          aria-label={t("common.clear")}
          onClick={() => {
            if (typed) {
              if (!reduce) setGone(typed)
              search("")
            }
            onClear()
            input.current?.focus()
          }}
          className={cn(INSIDE_BUTTON, "h-8 w-8")}
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        disabled={disabled}
        onClick={() => {
          input.current?.focus()
          if (open) close()
          else show()
        }}
        className={cn(INSIDE_BUTTON, "ml-auto h-8 w-8")}
      >
        <ChevronDown
          data-turns=""
          className={cn("h-4 w-4 opacity-60 transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")}
        />
      </button>
      <MenuPanel
        open={listed}
        anchor={box}
        panel={list}
        onClose={close}
        slidingRef={sliding.slidingRef}
        activeId={at === null ? undefined : lineId(at)}
        id={`${id}-list`}
        role="listbox"
        aria-label={label}
        aria-multiselectable={multi || undefined}
        aria-busy={loading || undefined}
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse") touchedRef.current = event.timeStamp
          if (event.button === 0) sliding.slide(event)
        }}
        onPointerLeave={(event) => open && event.pointerType === "mouse" && setActive(null)}
        className="cursor-default"
      >
        {parts.map(({ section, items, first }) => {
          const inside = items.map((option, i) => line(option, first + i))
          if (!section) return inside
          const heading = `${lineId(section.key)}-section`
          return (
            <div key={`section:${section.key}`} role="group" aria-labelledby={heading}>
              <div id={heading} role="presentation" className="truncate px-2 pt-2.5 pb-1 text-xs font-medium text-zinc-400">
                <Marked text={section.title} query={query} />
              </div>
              {inside}
            </div>
          )
        })}
        {/* A new one each time, which looks again whether its place is near */}
        {rest && listed && <NearEnd key={drawn} onNear={addMore} />}
        {/* With no options at all there is nothing to find: the tip alone says what to type */}
        {lines.length === 0 && (options.length > 0 || !tip || loading) && (
          <p role="status" className="px-3 py-3 text-center text-sm text-zinc-500">
            {loading ? t("common.loading") : t("common.noResults")}
          </p>
        )}
        {tip && !loading && (!query || !lines.length) && <p className="relative px-3 pb-2 pt-1 text-xs text-zinc-500">{tip}</p>}
      </MenuPanel>
    </div>
  )
}

/** A drop-down you can type in to find an option */
export function Combobox({
  value,
  onValueChange,
  clearable,
  options,
  ...props
}: Shared & {
  value: string
  onValueChange: (value: string, choice?: Choice) => void
  /** With a button to choose nothing again */
  clearable?: boolean
}) {
  // Remembered, as a new search may no longer list it
  const [picked, setPicked] = React.useState<Choice | null>(null)
  const now = options.find((o) => o.value === value) ?? (picked?.value === value ? picked : null)
  return (
    <Picker
      {...props}
      options={options}
      chosen={value ? [value] : []}
      shown={now?.label ?? value}
      lead={now?.icon}
      onPick={(choice) => {
        setPicked(choice)
        if (choice.value !== value) onValueChange(choice.value, choice)
      }}
      onClear={clearable ? () => onValueChange("") : undefined}
    />
  )
}

/** A drop-down for several options, shown as tags in the field */
export function MultiSelect({
  values,
  onValuesChange,
  options,
  placeholder,
  sortable,
  disabled,
  className,
  ...props
}: Shared & { values: string[]; onValuesChange: (values: string[]) => void; /** The tags can be dragged into another order */ sortable?: boolean }) {
  const t = useT()
  const [known, setKnown] = React.useState<Record<string, Choice>>({})
  const drop = (value: string) => onValuesChange(values.filter((v) => v !== value))
  const nameOf = (value: string) => options.find((o) => o.value === value)?.label ?? known[value]?.label ?? value
  const tags = React.useRef<HTMLSpanElement>(null)
  const { order, held, said, moveTo } = useSort({ root: tags, ids: values, onSort: onValuesChange, nameOf, off: disabled || !sortable })
  return (
    <Picker
      {...props}
      multi
      options={options}
      disabled={disabled}
      placeholder={values.length ? undefined : placeholder}
      chosen={values}
      className={cn("flex-wrap py-1", !!values.length && "pl-1.5", className)}
      onPick={(choice) => {
        if (values.includes(choice.value)) return drop(choice.value)
        setKnown({ ...known, [choice.value]: choice })
        onValuesChange([...values, choice.value])
      }}
      onDrop={(value) => (value === undefined ? onValuesChange([]) : drop(value))}
      nameOf={nameOf}
      more={sortable ? (value) => sortActions(t, values.indexOf(value), values.length, (to) => moveTo(value, to), disabled) : undefined}
      onBackspace={() => values.length && drop(values[values.length - 1])}
      lead={
        <span ref={tags} className="contents">
          <AnimatePresence initial={false}>
            {order.map((value) => {
              const choice = options.find((o) => o.value === value) ?? known[value] ?? { value, label: value }
              return (
                <WipeAway
                  key={value}
                  tag={value}
                  still={sortable && !disabled}
                  className={sortable ? sortedTag(held === value) : undefined}
                  inner={cn(
                    "h-7 cursor-default gap-1.5 rounded-md border border-ink/10 bg-ink/[0.07] pl-2 text-sm text-zinc-100",
                    disabled && "pr-2",
                    held === value && HELD_TAG
                  )}
                >
                  {choice.icon}
                  <span className="truncate">{choice.label}</span>
                  {!disabled && (
                    <button
                      type="button"
                      aria-label={t("common.removeName", { name: choice.label })}
                      onClick={() => drop(value)}
                      className={cn(INSIDE_BUTTON, "h-7 w-6")}
                    >
                      <X aria-hidden className="h-3.5 w-3.5" />
                    </button>
                  )}
                </WipeAway>
              )
            })}
          </AnimatePresence>
          {sortable && (
            <span role="status" className="sr-only">
              {said}
            </span>
          )}
        </span>
      }
    />
  )
}
