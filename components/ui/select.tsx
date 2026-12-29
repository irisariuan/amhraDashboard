"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown, ChevronUp, Copy } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { MENU_LINE, MenuPanel } from "@/components/ui/menu-panel"
import { useContextActions } from "@/hooks/use-context-actions"
import { useCopyOut } from "@/hooks/use-copy-out"
import { useNoScroll, useSlidePick } from "@/hooks/use-slide-pick"
import { cn } from "@/lib/utils"

/*
  Amhra's drop-down menu. The page behind it keeps scrolling and working while
  it is open, and the menu follows its button. Its parts are named and nested
  like Radix's Select, which locks the page and so is not used here.

  Options can be tapped, or slid over with a finger or held mouse and let go on.

  The focus stays on the button; the option the keys are on is told to screen
  readers with aria-activedescendant.
*/

// Letters typed within this long (ms) of each other make one word
const TYPING = 700

interface Menu {
  id: string
  value: string
  disabled?: boolean
  open: boolean
  /** The option under the pointer or the keys */
  active: string | null
  /** Where the button shows the chosen option */
  slot: HTMLElement | null
  setSlot: (el: HTMLElement | null) => void
  trigger: React.RefObject<HTMLButtonElement | null>
  list: React.RefObject<HTMLDivElement | null>
  /** The mouse button went down on the menu's button and is still held */
  pressedRef: React.RefObject<boolean>
  /** When a finger last touched the menu */
  touchedRef: React.RefObject<number>
  sliding: ReturnType<typeof useSlidePick>
  setActive: (value: string | null) => void
  show: () => void
  hide: () => void
  pick: (value: string) => void
}
const MenuContext = React.createContext<Menu | null>(null)

function useMenu() {
  const menu = React.useContext(MenuContext)
  if (!menu) throw new Error("Select parts must sit inside <Select>")
  return menu
}

const optionId = (menu: string, value: string) => `${menu}-${encodeURIComponent(value)}`

function Select({
  value: valueProp,
  defaultValue = "",
  onValueChange,
  disabled,
  children,
}: {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  children: React.ReactNode
}) {
  const id = React.useId()
  const [inner, setInner] = React.useState(defaultValue)
  const value = valueProp ?? inner
  const [open, setOpen] = React.useState(false)
  const [active, setActive] = React.useState<string | null>(null)
  const [slot, setSlot] = React.useState<HTMLElement | null>(null)
  const trigger = React.useRef<HTMLButtonElement>(null)
  const list = React.useRef<HTMLDivElement>(null)
  const pressedRef = React.useRef(false)
  const touchedRef = React.useRef(-Infinity)
  const sliding = useSlidePick({ list, setActive, pick })

  function pick(next: string) {
    setOpen(false)
    if (next === value) return
    if (valueProp === undefined) setInner(next)
    onValueChange?.(next)
  }

  const menu: Menu = {
    id,
    value,
    disabled,
    open: open && !disabled,
    active,
    slot,
    setSlot,
    trigger,
    list,
    pressedRef,
    touchedRef,
    sliding,
    setActive,
    show: () => {
      if (disabled) return
      setActive(value || null)
      setOpen(true)
    },
    hide: () => setOpen(false),
    pick,
  }
  return <MenuContext.Provider value={menu}>{children}</MenuContext.Provider>
}

function SelectTrigger({ className, children, ...props }: React.ComponentProps<"button">) {
  const t = useT()
  const copyOut = useCopyOut()
  const menu = useMenu()
  const { id, value, open, active, disabled, trigger, list, pressedRef, sliding, setActive, show, hide, pick } = menu
  const typed = React.useRef({ word: "", at: 0 })
  // The press already opened or closed it, so the click after it does nothing
  const handled = React.useRef(false)

  useNoScroll(trigger, sliding.slidingRef)
  useContextActions(trigger, () => {
    const all = Array.from(list.current?.querySelectorAll<HTMLElement>('[role=option]:not([aria-disabled="true"])') ?? [])
    const at = all.findIndex((option) => option.dataset.value === value)
    const off = disabled || props.disabled
    const text = trigger.current!.innerText.trim()
    return [
      { label: t("menu.previous"), icon: <ChevronUp />, disabled: off || at <= 0, run: () => pick(all[at - 1].dataset.value!) },
      { label: t("menu.next"), icon: <ChevronDown />, disabled: off || at < 0 || at + 1 >= all.length, run: () => pick(all[at + 1].dataset.value!) },
      { label: t("menu.copyText"), icon: <Copy />, disabled: value === "" || !text, run: () => copyOut(text) },
    ]
  })

  // The menu goes away when its button scrolls out of view
  const away = React.useEffectEvent(hide)
  React.useEffect(() => {
    const el = trigger.current
    if (!open || !el) return
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) away()
    })
    seen.observe(el)
    return () => seen.disconnect()
  }, [open, trigger])

  const options = () =>
    Array.from(list.current?.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])') ?? [])

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const now = performance.now()
    const typing = now - typed.current.at < TYPING && typed.current.word !== ""
    // A letter jumps to the option that starts with it; in a word, so does a space
    if (event.key.length === 1 && (event.key !== " " || typing)) {
      event.preventDefault()
      const word = (typing ? typed.current.word : "") + event.key.toLowerCase()
      typed.current = { word, at: now }
      const all = options()
      const from = all.findIndex((el) => el.dataset.value === (open ? active : value))
      // The same letter again goes on to the next option with it
      const same = Array.from(word).every((letter) => letter === word[0])
      const start = same ? from + 1 : Math.max(from, 0)
      const match = [...all.slice(start), ...all.slice(0, start)].find((el) =>
        el.textContent?.trim().toLowerCase().startsWith(same ? word[0] : word),
      )
      if (!match) return
      if (open) setActive(match.dataset.value!)
      else pick(match.dataset.value!)
      return
    }
    typed.current.word = ""
    if (event.key === "Tab") return hide()
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault()
        show()
      }
      return
    }
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      hide()
      return
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      if (active === null) hide()
      else pick(active)
      return
    }
    const all = options()
    const at = all.findIndex((el) => el.dataset.value === active)
    const to = {
      ArrowDown: at + 1,
      ArrowUp: at < 0 ? all.length - 1 : at - 1,
      PageDown: at + 8,
      PageUp: at - 8,
      Home: 0,
      End: all.length - 1,
    }[event.key]
    if (to === undefined || all.length === 0) return
    event.preventDefault()
    setActive(all[Math.min(Math.max(to, 0), all.length - 1)].dataset.value!)
  }

  return (
    <button
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={`${id}-list`}
      aria-activedescendant={open && active !== null ? optionId(id, active) : undefined}
      data-state={open ? "open" : "closed"}
      data-placeholder={value === "" ? "" : undefined}
      className={cn(
        "amhra-edge-focus flex h-10 w-full select-none items-center justify-between gap-2 [-webkit-touch-callout:none] rounded-lg border border-ink/10 bg-field px-3 py-2 text-sm text-zinc-100 transition-[border-color,box-shadow] duration-150 [--amhra-fill:var(--color-field)] hover:border-ink/20 data-[placeholder]:text-zinc-400 focus-visible:border-transparent data-[state=open]:border-transparent focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 [&[data-state=open]>svg:last-child]:rotate-180",
        className
      )}
      {...props}
      ref={trigger}
      // Held, it opens and can be slid over
      data-no-hold=""
      disabled={disabled || props.disabled}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        // A mouse opens it on press, so press, drag and let go picks in one go
        const mouse = event.pointerType === "mouse" && event.button === 0
        handled.current = mouse
        if (!mouse) {
          // Held, a finger opens it too, and can slide on to an option
          const button = event.currentTarget
          if (!open && !disabled && !props.disabled)
            sliding.slide(event, () => {
              handled.current = true
              button.focus()
              show()
            })
          return
        }
        pressedRef.current = true
        window.addEventListener("pointerup", () => setTimeout(() => (pressedRef.current = false)), { once: true })
        if (open) hide()
        else show()
      }}
      onClick={(event) => {
        // A finger opens it on the tap, so the page can be scrolled from here;
        // screen readers click without any press. The press is remembered, as
        // the click itself does not say in every browser what made it
        const done = handled.current
        handled.current = false
        if (done && event.detail > 0) return
        event.currentTarget.focus()
        if (open) hide()
        else show()
      }}
      onBlur={(event) => {
        // Phones may take the focus away on a tap in the menu, which must stay
        // open to be picked from. A press elsewhere closes it by itself
        if (event.relatedTarget && !list.current?.contains(event.relatedTarget)) hide()
      }}
    >
      {children}
      <ChevronDown
        data-turns=""
        aria-hidden
        className="h-4 w-4 shrink-0 opacity-60 transition-transform duration-200 motion-reduce:transition-none"
      />
    </button>
  )
}

/** The chosen option, or `children` in its place */
function SelectValue({ placeholder, children }: { placeholder?: React.ReactNode; children?: React.ReactNode }) {
  const { value, setSlot } = useMenu()
  // Keyed, so that each is an element of its own: the option's words sit in the
  // last one from outside, and React must not write the placeholder over them
  if (value === "") return <span key="placeholder" data-placeholder-text>{placeholder}</span>
  if (children !== undefined) return <span key="given">{children}</span>
  // Filled by the option itself
  return <span key="option" ref={setSlot} />
}

function SelectContent({
  className,
  children,
  align = "start",
}: {
  className?: string
  children: React.ReactNode
  align?: "start" | "end"
}) {
  const { id, open, active, trigger, list, touchedRef, sliding, setActive, hide } = useMenu()
  return (
    <MenuPanel
      open={open}
      anchor={trigger}
      panel={list}
      onClose={hide}
      slidingRef={sliding.slidingRef}
      activeId={active === null ? undefined : optionId(id, active)}
      end={align === "end"}
      id={`${id}-list`}
      role="listbox"
      // Keeps the focus on the button
      onPointerDown={(event) => {
        if (event.pointerType === "mouse") event.preventDefault()
        else touchedRef.current = event.timeStamp
        if (event.button === 0) sliding.slide(event)
      }}
      onPointerLeave={(event) => open && event.pointerType === "mouse" && setActive(null)}
      className={className}
    >
      {children}
    </MenuPanel>
  )
}

function SelectItem({
  value,
  disabled,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "value"> & { value: string; disabled?: boolean }) {
  const menu = useMenu()
  const { id, active, slot, pressedRef, touchedRef, sliding, setActive, pick } = menu
  const chosen = menu.value === value
  return (
    <div
      {...props}
      id={optionId(id, value)}
      role="option"
      data-value={value}
      aria-selected={chosen}
      aria-disabled={disabled || undefined}
      data-highlighted={active === value || undefined}
      onPointerMove={(event) => {
        // Safari on phones reports a tap as a mouse move too, and drops the
        // tap when something lights up under it
        const mouse = event.pointerType === "mouse" && event.timeStamp - touchedRef.current > 1000
        if (mouse && active !== value) setActive(disabled ? null : value)
      }}
      onPointerUp={() => {
        // Let go over an option after pressing the button and dragging here
        if (pressedRef.current && !disabled) pick(value)
      }}
      onClick={() => !disabled && !sliding.justSlid() && pick(value)}
      className={cn(MENU_LINE, className)}
    >
      {chosen && (
        <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
          <Check aria-hidden className="h-4 w-4 text-sky-300" />
        </span>
      )}
      <span>{children}</span>
      {chosen && slot && createPortal(children, slot)}
    </div>
  )
}

export { Select, SelectValue, SelectTrigger, SelectContent, SelectItem }
