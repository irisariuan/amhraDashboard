"use client"

import * as React from "react"
import { ClipboardPaste, Palette, Copy, Shuffle } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"

import { useT } from "@/components/i18n/i18n-provider"
import { Moving } from "@/components/shared/motion-blur"
import { SlideHighlight, SPRING } from "@/components/shared/slide-highlight"
import { FIELD, Input } from "@/components/ui/input"
import { useContextActions } from "@/hooks/use-context-actions"
import { useCopyOut } from "@/hooks/use-copy-out"
import { useOnScreen } from "@/hooks/use-on-screen"
import { notify } from "@/components/ui/toast"
import { cn } from "@/lib/utils"

/** Hue 0 to 360, saturation and brightness 0 to 1 */
type Hsv = [number, number, number]

function toHex([h, s, v]: Hsv) {
  const part = (n: number) => {
    const k = (n + h / 60) % 6
    const c = v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
    return Math.round(c * 255).toString(16).padStart(2, "0")
  }
  return `#${part(5)}${part(3)}${part(1)}`
}

function toHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, max === 0 ? 0 : d / max, max]
}

/** "#abc", "abc" or "#aabbcc" as "#aabbcc", or null */
function readHex(text: string): string | null {
  const digits = text.trim().replace(/^#/, "").toLowerCase()
  if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`
  if (/^[0-9a-f]{3}$/.test(digits)) return `#${[...digits].map((d) => d + d).join("")}`
  return null
}

// The colours of the icon and the mesh, and two grays
const SWATCHES = ["#ff6a3d", "#ffe66d", "#96f1dc", "#5ce1ff", "#4754e5", "#a35cff", "#d03c79", "#ffffff"]
const FOLLOW = { type: "spring", stiffness: 1600, damping: 76, mass: 0.8 } as const
const limit = (n: number) => Math.min(Math.max(n, 0), 1)

/** Amhra's colour field, for <input type="color">: the value is "#rrggbb" */
export function ColorInput({
  value,
  onChange,
  disabled,
  id,
  className,
  "aria-label": ariaLabel,
}: {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  id?: string
  className?: string
  "aria-label"?: string
}) {
  const t = useT()
  const reduce = useReducedMotion()
  const panelId = React.useId()
  const hex = readHex(value) ?? "#000000"
  const [open, setOpen] = React.useState(false)
  const [held, setHeld] = React.useState(false)
  const [typed, setTyped] = React.useState<string | null>(null)
  // Gray has no hue of its own, so the picked one is kept beside the value
  const [kept, setKept] = React.useState<Hsv>(() => toHsv(hex))
  const hsv = toHex(kept) === hex ? kept : toHsv(hex)
  const [h, s, v] = hsv

  const root = React.useRef<HTMLDivElement>(null)
  const trigger = React.useRef<HTMLButtonElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const area = React.useRef<HTMLDivElement>(null)
  useOnScreen({ open, anchor: trigger, popup: panel })

  React.useEffect(() => {
    if (!open) return
    area.current?.focus()
    const press = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", press)
    return () => document.removeEventListener("pointerdown", press)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  function put(next: Hsv) {
    setKept(next)
    setTyped(null)
    const to = toHex(next)
    if (to !== hex) onChange(to)
  }

  const copyOut = useCopyOut()
  useContextActions(root, () => {
    const rgb = `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(", ")})`
    const paste = async () => {
      const text = await navigator.clipboard.readText().catch(() => null)
      if (text === null) return void notify.info(t("menu.cantPaste"), { description: t("menu.pasteBlocked", { keys: /Mac|iP(hone|ad)/.test(navigator.platform) ? "⌘V" : "Ctrl+V" }), icon: <ClipboardPaste /> })
      const found = readHex(text)
      if (found) put(toHsv(found))
      else notify.info(t("menu.noColor"), { description: t("menu.noColorHint"), icon: <Palette /> })
    }
    return [
      ...[hex.toUpperCase(), rgb].map((text) => ({ label: t("menu.copyThis", { text }), icon: <Copy />, run: () => copyOut(text) })),
      { label: t("menu.pasteColor"), icon: <ClipboardPaste />, disabled, run: () => void paste() },
      { label: t("menu.randomColor"), icon: <Shuffle />, disabled, run: () => put([Math.random() * 360, 0.45 + Math.random() * 0.5, 0.75 + Math.random() * 0.25]) },
    ]
  })

  function follow(event: React.PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    put([h, limit((event.clientX - box.left) / box.width), 1 - limit((event.clientY - box.top) / box.height)])
  }

  return (
    <div
      ref={root}
      className={cn("relative", className)}
      onBlur={(event) => {
        if (open && event.relatedTarget && !root.current?.contains(event.relatedTarget as Node)) setOpen(false)
      }}
    >
      <button
        ref={trigger}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel}, ${hex}` : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-state={open ? "open" : "closed"}
        onClick={() => (open ? close() : setOpen(true))}
        className={cn(FIELD, "flex h-10 items-center gap-2.5 text-left data-[state=open]:border-transparent")}
      >
        <span
          aria-hidden
          className="size-5 shrink-0 rounded-md border border-ink/25"
          style={{ background: hex }}
        />
        <span className="font-mono text-sm uppercase">{hex}</span>
      </button>
      <AnimatePresence>
        {open && (
          <Moving
            ref={panel}
            id={panelId}
            popover="manual"
            role="dialog"
            // So that a click on its background does not focus what lies around it, which would close it
            tabIndex={-1}
            aria-label={ariaLabel ?? t("color.dialog")}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return
              event.preventDefault()
              event.stopPropagation()
              close()
            }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: 0.12 } }}
            className="fixed inset-auto z-50 m-0 w-64 space-y-3 overflow-y-auto overscroll-contain rounded-xl border border-ink/10 bg-zinc-950/95 p-3 text-zinc-100 shadow-[0_18px_48px_-12px_var(--amhra-shade),0_0_30px_-12px_rgba(92,225,255,0.35)] outline-hidden backdrop-blur-md"
          >
            {/* Stronger to the right, brighter to the top */}
            <div
              ref={area}
              role="slider"
              tabIndex={0}
              aria-label={t("color.shade")}
              data-rubber="edges"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(s * 100)}
              aria-valuetext={`${Math.round(s * 100)}%, ${Math.round(v * 100)}%`}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.currentTarget.setPointerCapture(event.pointerId)
                setHeld(true)
                follow(event)
              }}
              onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && follow(event)}
              onLostPointerCapture={() => setHeld(false)}
              onKeyDown={(event) => {
                const by = event.shiftKey ? 0.1 : 0.01
                const [x, y] =
                  { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[event.key] ?? [0, 0]
                if (!x && !y) return
                event.preventDefault()
                put([h, limit(s + x), limit(v + y)])
              }}
              className="relative h-36 cursor-crosshair touch-none rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"
              style={{
                background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${h} 100% 50%)`,
              }}
            >
              <motion.span
                aria-hidden
                initial={false}
                animate={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, scale: held ? 1.3 : 1 }}
                transition={reduce ? { duration: 0 } : { ...(held ? FOLLOW : SPRING), scale: SPRING }}
                className="pointer-events-none absolute -ml-2 -mt-2 size-4 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35),0_2px_6px_rgb(0_0_0/0.5)]"
                style={{ backgroundColor: hex }}
              />
            </div>
            <input
              type="range"
              data-hue
              min={0}
              max={360}
              value={Math.round(h)}
              aria-label={t("color.hue")}
              onChange={(event) => put([Number(event.target.value), s, v])}
              className="amhra-range block w-full"
            />
            <div className="relative flex justify-between">
              <SlideHighlight
                selector='[aria-pressed="true"]'
                className="rounded-full bg-transparent shadow-[0_0_0_2px_var(--color-zinc-950),0_0_0_4px_var(--color-ink)]"
              />
              {SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={swatch}
                  aria-pressed={swatch === hex}
                  onClick={() => put(toHsv(swatch))}
                  className="relative z-10 size-6 rounded-full shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-ink)_20%,transparent)] transition-[scale] duration-150 hover:scale-110 active:scale-95 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 motion-reduce:transition-none"
                  style={{ background: swatch }}
                />
              ))}
            </div>
            <Input
              aria-label={t("color.hex")}
              spellCheck={false}
              autoComplete="off"
              maxLength={7}
              value={typed ?? hex}
              onChange={(event) => {
                setTyped(event.target.value)
                // Three digits may be the start of six, so those wait
                const whole = event.target.value.replace("#", "").length === 6 && readHex(event.target.value)
                if (whole && whole !== hex) onChange(whole)
              }}
              onBlur={() => {
                const next = typed === null ? null : readHex(typed)
                setTyped(null)
                if (next && next !== hex) onChange(next)
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return
                // Not the form around it
                event.preventDefault()
                close()
              }}
              className="h-9 font-mono uppercase"
            />
          </Moving>
        )}
      </AnimatePresence>
    </div>
  )
}
