"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

const SIZES = {
  xs: { box: "h-5 w-5 text-[9px]", dot: "h-2 w-2 ring-2", corner: "rounded-md" },
  sm: { box: "h-6 w-6 text-[10px]", dot: "h-2 w-2 ring-2", corner: "rounded-md" },
  md: { box: "h-9 w-9 text-xs", dot: "h-2.5 w-2.5 ring-2", corner: "rounded-lg" },
  lg: { box: "h-12 w-12 text-sm", dot: "h-3 w-3 ring-[3px]", corner: "rounded-xl" },
}

const STATUS = {
  online: "bg-emerald-400",
  idle: "bg-amber-400",
  dnd: "bg-red-400",
  invisible: "bg-zinc-500",
}
export type AvatarStatus = keyof typeof STATUS

/** The first letters of up to two words; whole characters, also of emoji */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = (word: string) => Array.from(word)[0] ?? ""
  return (words.length > 1 ? first(words[0]) + first(words[1]) : Array.from(words[0] ?? "?").slice(0, 2).join("")).toUpperCase()
}

// Each name keeps its own part of the colours
function place(name: string) {
  let sum = 7
  for (const letter of name) sum = (sum * 31 + letter.codePointAt(0)!) % 9973
  return `${sum % 100}% ${Math.floor(sum / 100)}%`
}

/**
 * The picture of a person, a bot or a server. Without one, or if it does not
 * load, the first letters of the name stand on Amhra's colours.
 */
export function Avatar({
  src,
  name,
  size = "md",
  square,
  status,
  statusLabel,
  className,
}: {
  src?: string | null
  name: string
  size?: keyof typeof SIZES
  /** For servers and bots, to tell them from people */
  square?: boolean
  status?: AvatarStatus
  /** The status in words; the colour alone says too little */
  statusLabel?: string
  className?: string
}) {
  const [broken, setBroken] = React.useState<string | null>(null)
  const [loaded, setLoaded] = React.useState<string | null>(null)
  const { box, dot, corner } = SIZES[size]
  const round = square ? corner : "rounded-full"
  const image = React.useCallback((el: HTMLImageElement | null) => {
    // Loaded before the page could listen for it
    if (el?.complete && el.naturalWidth) setLoaded(el.getAttribute("src"))
  }, [])
  const picture = src && broken !== src
  return (
    <span className={cn("relative inline-block shrink-0 select-none", box, className)}>
      <span aria-hidden className={cn("relative grid h-full w-full place-items-center overflow-hidden", round)}>
        {picture ? (
          <>
            {loaded !== src && <span className="amhra-shimmer absolute inset-0" />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={image}
              src={src}
              alt=""
              draggable={false}
              onLoad={() => setLoaded(src)}
              onError={() => setBroken(src)}
              className={cn(
                "h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none",
                loaded !== src && "opacity-0"
              )}
            />
          </>
        ) : (
          <>
            <span className="amhra-static-mesh absolute inset-0" style={{ backgroundPosition: place(name) }} />
            <span className="relative font-semibold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.55)]">{initials(name)}</span>
          </>
        )}
      </span>
      {status && (
        <span
          role={statusLabel ? "img" : undefined}
          aria-label={statusLabel}
          title={statusLabel}
          aria-hidden={statusLabel ? undefined : true}
          className={cn(
            "absolute -bottom-0.5 -right-0.5 rounded-full ring-[var(--amhra-surface)] transition-colors duration-200",
            dot,
            STATUS[status]
          )}
        />
      )}
    </span>
  )
}

/** Avatars that lie over each other, with a count of those that do not fit */
export function AvatarGroup({
  people,
  most = 4,
  size = "md",
  className,
}: {
  people: { src?: string | null; name: string }[]
  most?: number
  size?: keyof typeof SIZES
  className?: string
}) {
  // One more takes no more room than a "+1"
  const shown = people.length <= most + 1 ? people : people.slice(0, most)
  const more = people.length - shown.length
  return (
    <span
      role="img"
      aria-label={people.map((person) => person.name).join(", ")}
      className={cn("inline-flex", size === "xs" || size === "sm" ? "-space-x-1.5" : "-space-x-2.5", className)}
    >
      {shown.map((person, i) => (
        <span
          key={i}
          title={person.name}
          className="relative rounded-full ring-2 ring-[var(--amhra-surface)] transition-[translate] duration-200 hover:z-10 hover:-translate-y-0.5 motion-reduce:transition-none"
        >
          <Avatar {...person} size={size} className="block" />
        </span>
      ))}
      {more > 0 && (
        <span
          title={people.slice(most).map((person) => person.name).join("\n")}
          className={cn(
            "relative grid place-items-center rounded-full bg-zinc-800 font-semibold tabular-nums text-zinc-300 ring-2 ring-[var(--amhra-surface)]",
            SIZES[size].box
          )}
        >
          +{more}
        </span>
      )}
    </span>
  )
}
