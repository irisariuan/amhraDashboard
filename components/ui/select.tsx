"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { motion, useReducedMotion } from "framer-motion"
import { Check, ChevronDown } from "lucide-react"

import { SlideHighlight, SPRING } from "@/components/shared/slide-highlight"
import { useOnScreen } from "@/hooks/use-on-screen"
import { cn } from "@/lib/utils"

/*
  Amhra's drop-down menu. The page behind it keeps scrolling and working while
  it is open, and the menu follows its button. Its parts are named and nested
  like Radix's Select, which locks the page and so is not used here.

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
    setActive,
    show: () => {
      if (disabled) return
      setActive(value || null)
      setOpen(true)
    },
    hide: () => setOpen(false),
    pick: (next) => {
      setOpen(false)
      if (next === value) return
      if (valueProp === undefined) setInner(next)
      onValueChange?.(next)
    },
  }
  return <MenuContext.Provider value={menu}>{children}</MenuContext.Provider>
}

function SelectTrigger({ className, children, ...props }: React.ComponentProps<"button">) {
  const menu = useMenu()
  const { id, value, open, active, disabled, trigger, list, pressedRef, setActive, show, hide, pick } = menu
  const typed = React.useRef({ word: "", at: 0 })
  // The press already opened or closed it, so the click after it does nothing
  const handled = React.useRef(false)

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
        "amhra-edge-focus flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-ink/10 bg-field px-3 py-2 text-sm text-zinc-100 transition-[border-color,box-shadow] duration-150 [--amhra-fill:var(--color-field)] hover:border-ink/20 data-[placeholder]:text-zinc-400 focus-visible:border-transparent data-[state=open]:border-transparent focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 [&[data-state=open]>svg:last-child]:rotate-180",
        className
      )}
      {...props}
      ref={trigger}
      disabled={disabled || props.disabled}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        // A mouse opens it on press, so press, drag and let go picks in one go
        const mouse = event.pointerType === "mouse" && event.button === 0
        handled.current = mouse
        if (!mouse) return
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
        if (done) return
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
        aria-hidden
        className="h-4 w-4 shrink-0 opacity-60 transition-transform duration-200 motion-reduce:transition-none"
      />
    </button>
  )
}

/** The chosen option, or `children` in its place */
function SelectValue({ placeholder, children }: { placeholder?: React.ReactNode; children?: React.ReactNode }) {
  const { value, setSlot } = useMenu()
  if (value === "") return <span>{placeholder}</span>
  if (children !== undefined) return <span>{children}</span>
  // Filled by the option itself
  return <span ref={setSlot} />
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
  const { id, open, active, trigger, list, touchedRef, setActive, hide } = useMenu()
  const scroller = React.useRef<HTMLDivElement>(null)
  useOnScreen({ open, anchor: trigger, popup: list, clear: true, wide: "least", end: align === "end", tallest: 384 })

  // On the page from opening until it has shrunk away again. Left to CSS,
  // Safari takes a closing popover away at once
  const reduce = useReducedMotion()
  const [shown, setShown] = React.useState(false)
  if (open && !shown) setShown(true)
  function rest() {
    if (open) return
    if (list.current?.matches(":popover-open")) list.current.hidePopover()
    setShown(false)
  }

  // Keeps the option the keys are on in view, without moving the page
  React.useLayoutEffect(() => {
    const box = scroller.current
    if (!open || active === null || !box) return
    const option = box.querySelector<HTMLElement>(`[id="${CSS.escape(optionId(id, active))}"]`)
    if (!option) return
    const top = option.offsetTop - 4
    const bottom = option.offsetTop + option.offsetHeight + 4
    if (top < box.scrollTop) box.scrollTop = top
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight
  }, [open, active, id])

  // A press anywhere else closes it, and still does what it does there
  const close = React.useEffectEvent(hide)
  React.useEffect(() => {
    if (!open) return
    const press = (event: PointerEvent) => {
      const on = event.target as Node
      if (!list.current?.contains(on) && !trigger.current?.contains(on)) close()
    }
    document.addEventListener("pointerdown", press, true)
    return () => document.removeEventListener("pointerdown", press, true)
  }, [open, list, trigger])

  return (
    <motion.div
      ref={list}
      id={`${id}-list`}
      role="listbox"
      popover="manual"
      // Keeps the focus on the button
      onPointerDown={(event) => {
        if (event.pointerType === "mouse") event.preventDefault()
        else touchedRef.current = event.timeStamp
      }}
      onMouseDown={(event) => event.preventDefault()}
      onPointerLeave={(event) => open && event.pointerType === "mouse" && setActive(null)}
      initial={false}
      // Out of its button and back into it. As one `transform`, it runs on the graphics chip
      animate={{ opacity: open ? 1 : 0, transform: open || reduce ? "scale(1, 1)" : "scale(0.92, 0.7)" }}
      transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: open ? 0.12 : 0.16 } }}
      onAnimationComplete={rest}
      className={cn(
        "fixed inset-auto z-50 m-0 min-w-[8rem] flex-col overflow-hidden rounded-xl amhra-ring bg-zinc-950/95 p-0 text-zinc-100 shadow-[0_12px_40px_-12px_var(--amhra-shade),0_0_40px_-18px_rgba(92,225,255,0.4)] backdrop-blur-md [--amhra-ring-opacity:0.5]",
        "will-change-transform open:flex",
        !open && "pointer-events-none",
        className
      )}
    >
      <div ref={scroller} role="presentation" className="relative min-h-0 overflow-y-auto overscroll-contain p-1">
        {/* The lighter background glides to the option under the pointer or keys */}
        {shown && <SlideHighlight selector="[data-highlighted]" />}
        {children}
      </div>
    </motion.div>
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
  const { id, active, slot, pressedRef, touchedRef, setActive, pick } = menu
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
      onClick={() => !disabled && pick(value)}
      className={cn(
        "relative z-10 flex w-full cursor-default select-none items-center rounded-lg py-2 pl-8 pr-2 text-sm text-zinc-300 transition-colors data-highlighted:text-ink aria-selected:text-ink aria-disabled:pointer-events-none aria-disabled:opacity-50",
        className
      )}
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
