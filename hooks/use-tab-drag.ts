import * as React from "react"

import { SPRING, type Box } from "@/components/shared/slide-highlight"

// How far (px) a press moves before it becomes a drag
const DRAG_START = 5
// How far (px) the highlight can be pulled past the ends at most
const LIMIT = 10
// Held this near (px) the end of a row that scrolls, the row goes along, at most this fast (px a frame)
const EDGE = 44
const PACE = 8
// Livelier than the usual one: it swings a little past the tab and back
export const BOUNCE = { ...SPRING, damping: 25 }

/** Follows the finger less and less the further it goes, like Apple's rubber band */
const rubber = (over: number) => Math.sign(over) * (1 - 1 / ((Math.abs(over) * 0.4) / LIMIT + 1)) * LIMIT
const mix = (a: number, b: number, share: number) => a + (b - a) * share

/**
 * Lets the highlight be dragged along the tabs, as in an iOS segmented
 * control. It takes the width of the tab it is over, stretches past the
 * ends, and picks the nearest tab when let go. A mouse can start on any tab;
 * a finger on the chosen one, so the others still scroll a long row. Held
 * near the end of such a row, it scrolls along to the tabs out of sight.
 * Tabs that wrap onto more rows let it be dragged up and down as well.
 * `tabs` finds them in the list, `choose` picks one.
 */
export function useTabDrag(tabs: string, choose: (tab: HTMLElement) => void) {
  const [held, setHeld] = React.useState<Box | null>(null)
  const drag = React.useRef<{
    id: number
    list: HTMLElement
    /** Where the pointer was pressed, and is now, on screen */
    from: number
    x: number
    fromY: number
    y: number
    offset: number
    offsetY: number
    /** On more than one row, so it can go up and down too */
    rows: boolean
    moved: boolean
    /** Stops all that goes on while it is held */
    stop: AbortController
  } | null>(null)
  const under = React.useRef<HTMLElement | null>(null)
  React.useEffect(() => () => drag.current?.stop.abort(), [])

  const cover = (tab: HTMLElement | null) => {
    under.current?.removeAttribute("data-under")
    tab?.setAttribute("data-under", "")
    under.current = tab
  }
  const tabsOf = (list: HTMLElement) =>
    Array.from(list.querySelectorAll<HTMLElement>(`${tabs}:not([disabled])`)).map((el) => ({
      el,
      x: el.offsetLeft,
      width: el.offsetWidth,
      middle: el.offsetLeft + el.offsetWidth / 2,
      y: el.offsetTop,
      height: el.offsetHeight,
    }))
  type Tab = ReturnType<typeof tabsOf>[number]
  /** The tabs row by row, more than one where they wrap */
  const rowsOf = (list: HTMLElement) => {
    const rows: { tabs: Tab[]; y: number; height: number; middle: number }[] = []
    for (const tab of tabsOf(list)) {
      const row = rows.at(-1)
      if (row && tab.y < row.y + row.height / 2) row.tabs.push(tab)
      else rows.push({ tabs: [tab], y: tab.y, height: tab.height, middle: tab.y + tab.height / 2 })
    }
    return rows
  }
  // Where that is in the list, scrolled along with it
  const place = (list: HTMLElement, x: number) =>
    x - list.getBoundingClientRect().left - list.clientLeft + list.scrollLeft
  const placeY = (list: HTMLElement, y: number) =>
    y - list.getBoundingClientRect().top - list.clientTop + list.scrollTop

  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    // The focus ring is for the keyboard; some browsers also show it after a press
    event.currentTarget.setAttribute("data-pressed", "")
    const pressed = (event.target as HTMLElement).closest<HTMLElement>(tabs)
    if (event.button !== 0 || drag.current || !pressed) return
    if (event.pointerType !== "mouse" && pressed.dataset.state !== "active" && pressed.dataset.state !== "checked") return
    const list = event.currentTarget
    const stop = new AbortController()
    const rows = rowsOf(list).length > 1
    if (rows) {
      // Dragged down in a sheet, it would pull the sheet down instead
      pressed.setAttribute("data-no-pull", "")
      stop.signal.addEventListener("abort", () => pressed.removeAttribute("data-no-pull"))
    }
    drag.current = {
      id: event.pointerId,
      list,
      from: event.clientX,
      x: event.clientX,
      fromY: event.clientY,
      y: event.clientY,
      offset: place(list, event.clientX) - (pressed.offsetLeft + pressed.offsetWidth / 2),
      offsetY: placeY(list, event.clientY) - (pressed.offsetTop + pressed.offsetHeight / 2),
      rows,
      moved: false,
      stop,
    }
    // An iPhone asks only at the first move whether it may scroll the row
    const { clientX, clientY } = event
    let sideways: boolean | undefined
    list.addEventListener(
      "touchmove",
      (move: TouchEvent) => {
        const touch = move.touches[0]
        sideways ??= rows || Math.abs(touch.clientX - clientX) >= Math.abs(touch.clientY - clientY)
        if (sideways && move.cancelable) move.preventDefault()
      },
      { passive: false, signal: stop.signal }
    )
  }
  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const now = drag.current
    if (!now || now.id !== event.pointerId) return
    now.x = event.clientX
    now.y = event.clientY
    if (!now.moved) {
      if (Math.hypot(now.x - now.from, now.rows ? now.y - now.fromY : 0) < DRAG_START) return
      now.moved = true
      now.list.setPointerCapture(event.pointerId)
      along()
    }
    follow()
  }
  /** Near an end of the row, it scrolls on to the tabs there */
  const along = () => {
    const now = drag.current
    if (!now) return
    const { list, x, from } = now
    const { left, right } = list.getBoundingClientRect()
    // Pressed near an end already, it goes that way only once pulled that way
    const into = x < from ? Math.min(x - left - EDGE, 0) : Math.max(x - right + EDGE, 0)
    // The highlight pulled past the last tab makes the row longer: no further than the tab
    const last = tabsOf(list).at(-1)
    const most = last ? last.x + last.width + parseFloat(getComputedStyle(list).paddingRight) - list.clientWidth : 0
    const was = list.scrollLeft
    const to = Math.min(Math.max(was + Math.max(-1, Math.min(into / EDGE, 1)) * PACE, 0), Math.max(most, 0))
    if (into && list.scrollWidth > list.clientWidth) list.scrollLeft = to
    if (list.scrollLeft !== was) follow()
    const frame = requestAnimationFrame(along)
    now.stop.signal.onabort = () => cancelAnimationFrame(frame)
  }
  /** Where the highlight is in one row when it is wanted there */
  const spotIn = (all: Tab[], wanted: number) => {
    const middle = Math.min(Math.max(wanted, all[0].middle), all[all.length - 1].middle)
    // Between two tabs its width is between theirs
    const next = Math.max(all.findIndex((tab) => tab.middle >= middle), 0)
    const a = all[Math.max(next - 1, 0)]
    const b = all[next]
    const share = b.middle > a.middle ? (middle - a.middle) / (b.middle - a.middle) : 1
    return { middle, width: mix(a.width, b.width, share), el: (share < 0.5 ? a : b).el }
  }
  /** The highlight goes where the pointer is */
  const follow = () => {
    const now = drag.current
    const rows = now ? rowsOf(now.list) : []
    if (!now || rows.length === 0) return
    const wanted = place(now.list, now.x) - now.offset
    const first = rows[0].middle
    const last = rows[rows.length - 1].middle
    // On a single row it stays at its height
    const wantedY = now.rows ? placeY(now.list, now.y) - now.offsetY : first
    const middleY = Math.min(Math.max(wantedY, first), last)
    const next = Math.max(rows.findIndex((row) => row.middle >= middleY), 0)
    const a = rows[Math.max(next - 1, 0)]
    const b = rows[next]
    const share = b.middle > a.middle ? (middleY - a.middle) / (b.middle - a.middle) : 1
    // Between two rows it is between where it would be in each
    const above = spotIn(a.tabs, wanted)
    const below = spotIn(b.tabs, wanted)
    const middle = mix(above.middle, below.middle, share)
    const over = rubber(wanted - middle)
    const overY = rubber(wantedY - middleY)
    // Pulled past an end it gets longer and thinner, as rubber does
    const width = mix(above.width, below.width, share) + Math.abs(over) * 0.5 - Math.abs(overY) * 0.22
    const height = mix(a.height, b.height, share) + Math.abs(overY) * 0.5 - Math.abs(over) * 0.22
    setHeld({ x: middle + over - width / 2, y: middleY + overY - height / 2, width, height })
    cover((share < 0.5 ? above : below).el)
  }
  /** Scrolls the row until all of the tab is in sight */
  const show = (list: HTMLElement, tab: HTMLElement) => {
    const beside = parseFloat(getComputedStyle(list).paddingLeft)
    const least = tab.offsetLeft + tab.offsetWidth + beside - list.clientWidth
    const left = Math.min(Math.max(list.scrollLeft, least), tab.offsetLeft - beside)
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (Math.abs(left - list.scrollLeft) >= 1) list.scrollTo({ left, behavior: still ? "auto" : "smooth" })
  }
  const end = (event: React.PointerEvent<HTMLElement>, pick: boolean) => {
    const now = drag.current
    if (!now || now.id !== event.pointerId) return
    drag.current = null
    now.stop.abort()
    const tab = under.current
    cover(null)
    setHeld(null)
    if (!pick || !now.moved || !tab) return
    choose(tab)
    show(now.list, tab)
  }
  return {
    held,
    handlers: {
      onKeyDownCapture: (event: React.KeyboardEvent<HTMLElement>) => event.currentTarget.removeAttribute("data-pressed"),
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: React.PointerEvent<HTMLElement>) => end(event, true),
      onPointerCancel: (event: React.PointerEvent<HTMLElement>) => end(event, false),
      // A touch first belongs to the tab; losing that on the way is no end
      onLostPointerCapture: (event: React.PointerEvent<HTMLElement>) => {
        if (event.target === event.currentTarget) end(event, false)
      },
    },
  }
}
