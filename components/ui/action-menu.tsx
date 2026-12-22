"use client"

import * as React from "react"
import { MoreHorizontal } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { Button, type ButtonProps } from "@/components/ui/button"
import { MENU_LINE, MenuPanel } from "@/components/ui/menu-panel"
import { Sheet, SheetClose, SheetContent } from "@/components/ui/sheet"
import { usePhone } from "@/hooks/use-phone"
import { useNoScroll, useSlidePick } from "@/hooks/use-slide-pick"
import { cn } from "@/lib/utils"

/*
  Menus of things to do with something: `ActionMenu` is a button with three
  dots, `ActionArea` opens the same menu on a right-click or a long press
  (everything else has the one of components/shared/page-menu.tsx). On phones the menu comes up as a sheet from the bottom.
*/

export interface Action {
  label: string
  icon?: React.ReactNode
  /** At the end of the line, such as its keys */
  hint?: string
  run: () => void
  /** Red, for what cannot be undone */
  danger?: boolean
  disabled?: boolean
  /** A line above it, to set it apart */
  apart?: boolean
}

// A finger held this long (ms) without moving further than this (px) is a long press
export const HOLD = 450
export const STILL = 8

/** The actions, as a popup at `anchor` or, on phones, a sheet */
export function Actions({
  title,
  actions,
  open,
  onClose,
  anchor,
  back,
  end,
  id,
  sliding,
  active,
  setActive,
  list,
  run,
  still,
}: {
  title: string
  actions: Action[]
  open: boolean
  onClose: () => void
  anchor: React.RefObject<HTMLElement | null>
  /** Gets the focus back */
  back: () => void
  end?: boolean
  /** The focus, and with it what is selected, stays where it is; always a popup */
  still?: boolean
} & Pick<ReturnType<typeof useActions>, "id" | "sliding" | "active" | "setActive" | "list" | "run">) {
  const phone = usePhone() && !still
  // Its keys only work with the focus in it
  React.useEffect(() => {
    if (open && !phone && !still) list.current?.focus({ preventScroll: true })
  }, [open, phone, still, list])
  const word = React.useRef({ text: "", at: 0 })

  const usable = actions.flatMap((action, i) => (action.disabled ? [] : [String(i)]))
  function onKeyDown(event: React.KeyboardEvent | KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const at = active === null ? -1 : usable.indexOf(active)
    const to = {
      ArrowDown: at + 1 >= usable.length ? 0 : at + 1,
      ArrowUp: at <= 0 ? usable.length - 1 : at - 1,
      Home: 0,
      End: usable.length - 1,
    }[event.key]
    if (to !== undefined) setActive(usable[to] ?? null)
    else if (event.key === "Enter" || event.key === " ") {
      if (active !== null) run(active)
      back()
    } else if (event.key === "Escape" || event.key === "Tab") {
      onClose()
      back()
    } else if (event.key.length === 1) {
      // A letter jumps to the next action that starts with it
      const now = performance.now()
      const text = (now - word.current.at < 700 ? word.current.text : "") + event.key.toLowerCase()
      word.current = { text, at: now }
      const from = text.length > 1 ? Math.max(at, 0) : at + 1
      const match = [...usable.slice(from), ...usable.slice(0, from)].find((i) => actions[Number(i)].label.toLowerCase().startsWith(text))
      if (match) setActive(match)
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  const onKey = React.useEffectEvent(onKeyDown)
  React.useEffect(() => {
    if (!open || !still) return
    // Before what has the focus hears of it
    const key = (event: KeyboardEvent) => onKey(event)
    window.addEventListener("keydown", key, true)
    return () => window.removeEventListener("keydown", key, true)
  }, [open, still])

  if (phone)
    return (
      <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
        <SheetContent
          title={title}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            back()
          }}
        >
          <ul className="-mx-2 pb-1">
            {actions.map((action, i) => (
              <li key={i} className={cn(action.apart && i > 0 && "mt-2 border-t border-ink/10 pt-2")}>
                <SheetClose
                  disabled={action.disabled}
                  onClick={action.run}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base transition-colors active:bg-ink/10 focus-visible:bg-ink/10 focus-visible:outline-hidden disabled:opacity-50 [&_svg]:h-5 [&_svg]:w-5",
                    action.danger ? "text-red-300" : "text-zinc-100 [&_svg]:text-zinc-400"
                  )}
                >
                  {action.icon}
                  {action.label}
                </SheetClose>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    )

  return (
    <MenuPanel
      open={open}
      anchor={anchor}
      panel={list}
      onClose={onClose}
      slidingRef={sliding.slidingRef}
      activeId={active === null ? undefined : `${id}-${active}`}
      end={end}
      id={id}
      role="menu"
      tabIndex={-1}
      aria-label={title}
      aria-activedescendant={active === null ? undefined : `${id}-${active}`}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) onClose()
      }}
      onPointerDown={(event) => event.button === 0 && sliding.slide(event)}
      onPointerLeave={(event) => open && event.pointerType === "mouse" && setActive(null)}
      onContextMenu={(event) => event.preventDefault()}
      data-page-menu={still || undefined}
      className="pointer-events-auto min-w-[11rem]"
    >
      {actions.map((action, i) => (
        <React.Fragment key={i}>
          {action.apart && i > 0 && <div role="separator" className="mx-2 my-1 h-px bg-ink/10" />}
          <div
            id={`${id}-${i}`}
            role="menuitem"
            data-value={i}
            aria-disabled={action.disabled || undefined}
            data-highlighted={active === String(i) || undefined}
            onPointerMove={(event) => {
              if (event.pointerType === "mouse" && active !== String(i)) setActive(action.disabled ? null : String(i))
            }}
            onClick={() => {
              if (sliding.justSlid() || action.disabled) return
              run(String(i))
              back()
            }}
            className={cn(
              MENU_LINE,
              "gap-2.5 whitespace-nowrap pl-2.5 pr-4 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
              action.danger ? "text-red-300 data-highlighted:text-red-200" : "[&_svg]:text-zinc-400"
            )}
          >
            {action.icon}
            {action.label}
            {action.hint && <span className="ml-auto pl-6 text-xs text-zinc-500">{action.hint}</span>}
          </div>
        </React.Fragment>
      ))}
    </MenuPanel>
  )
}

export function useActions(actions: Action[]) {
  const id = React.useId()
  const list = React.useRef<HTMLDivElement>(null)
  const [open, setOpen] = React.useState(false)
  const [active, setActive] = React.useState<string | null>(null)
  const run = (at: string) => {
    setOpen(false)
    const action = actions[Number(at)]
    if (action && !action.disabled) action.run()
  }
  const sliding = useSlidePick({ list, setActive, pick: run })
  return {
    id,
    list,
    open,
    active,
    setActive,
    run,
    sliding,
    show: (first?: boolean) => {
      const next = actions.findIndex((action) => !action.disabled)
      setActive(first && next >= 0 ? String(next) : null)
      setOpen(true)
    },
    hide: () => setOpen(false),
  }
}

/** A button with three dots that opens a menu. Hold it and slide to pick in one go */
export function ActionMenu({
  actions,
  title,
  children,
  ...props
}: Omit<ButtonProps, "title" | "onClick"> & {
  actions: Action[]
  /** What the actions are for, such as the song's name */
  title: string
}) {
  const t = useT()
  const phone = usePhone()
  const button = React.useRef<HTMLButtonElement>(null)
  const menu = useActions(actions)
  // The press already opened or closed it, so the click after it does nothing
  const handled = React.useRef(false)
  useNoScroll(button, menu.sliding.slidingRef)
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("common.moreActions")}
        {...props}
        ref={button}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-controls={menu.id}
        data-state={menu.open ? "open" : "closed"}
        className={cn("select-none [-webkit-touch-callout:none]", props.className)}
        onPointerDown={(event) => {
          handled.current = false
          if (event.button !== 0 || phone) return
          if (menu.open) {
            handled.current = true
            menu.hide()
            return
          }
          const mouse = event.pointerType === "mouse"
          if (mouse) {
            // Keeps the focus from coming back here from the menu
            event.preventDefault()
            handled.current = true
            menu.show()
          }
          menu.sliding.slide(event, () => {
            if (mouse) return
            handled.current = true
            menu.show()
          })
        }}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          const done = handled.current
          handled.current = false
          // A press that was let go elsewhere had no click; a click without a press comes from the keyboard
          if (done && event.detail > 0) return
          if (menu.open) menu.hide()
          else menu.show(event.detail === 0)
        }}
      >
        {children ?? <MoreHorizontal aria-hidden className="h-4 w-4" />}
      </Button>
      <Actions {...menu} title={title} actions={actions} onClose={menu.hide} anchor={button} back={() => button.current?.focus()} end />
    </>
  )
}

/** Opens the menu where it is right-clicked or held. Give the same actions a visible button too */
export function ActionArea({
  actions,
  title,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & { actions: Action[]; title: string }) {
  const area = React.useRef<HTMLDivElement>(null)
  const point = React.useRef<HTMLSpanElement>(null)
  const from = React.useRef<Element | null>(null)
  const menu = useActions(actions)
  const [at, setAt] = React.useState({ x: 0, y: 0 })
  const held = React.useRef(false)

  function openAt(x: number, y: number) {
    const box = area.current!.getBoundingClientRect()
    from.current = document.activeElement
    setAt({ x: x - box.left, y: y - box.top })
    menu.show()
  }

  // iPhones report no long press, so it is timed here
  const longPress = React.useEffectEvent(openAt)
  React.useEffect(() => {
    const el = area.current
    if (!el) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let start = { x: 0, y: 0 }
    const stop = () => clearTimeout(timer)
    const down = (event: PointerEvent) => {
      stop()
      held.current = false
      if (event.pointerType === "mouse" || (event.target as Element).closest("[popover], input, textarea, [data-no-hold]")) return
      start = { x: event.clientX, y: event.clientY }
      timer = setTimeout(() => {
        held.current = true
        longPress(start.x, start.y)
      }, HOLD)
    }
    const move = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > STILL) stop()
    }
    // Letting go after it opened follows no link and presses no button
    const click = (event: MouseEvent) => {
      if (!held.current || (event.target as Element).closest("[popover]")) return
      held.current = false
      event.preventDefault()
      event.stopPropagation()
    }
    el.addEventListener("pointerdown", down)
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", stop)
    el.addEventListener("pointercancel", stop)
    el.addEventListener("click", click, true)
    return () => {
      stop()
      el.removeEventListener("pointerdown", down)
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerup", stop)
      el.removeEventListener("pointercancel", stop)
      el.removeEventListener("click", click, true)
    }
  }, [])

  return (
    <div
      {...props}
      ref={area}
      data-hold=""
      className={cn("relative [-webkit-touch-callout:none] pointer-coarse:select-none", className)}
      onContextMenu={(event) => {
        if (event.defaultPrevented || (event.target as Element).closest("[popover], input, textarea")) return
        event.preventDefault()
        // Android sends this on a long press too, which has opened it already
        if (held.current || menu.open) return
        const { clientX, clientY } = event
        const box = area.current!.getBoundingClientRect()
        // The menu key on a keyboard gives no place
        openAt(clientX || box.left + 24, clientY || box.top + 24)
      }}
    >
      {children}
      <span ref={point} aria-hidden className="pointer-events-none absolute h-0 w-0" style={{ left: at.x, top: at.y }} />
      <Actions
        {...menu}
        title={title}
        actions={actions}
        onClose={menu.hide}
        anchor={point}
        back={() => (from.current as HTMLElement | null)?.focus?.({ preventScroll: true })}
      />
    </div>
  )
}
