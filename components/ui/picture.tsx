"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * A picture that fills the box it is in, which has to be positioned and clip
 * what sticks out. Until it has loaded, the box shimmers; without one, or if it
 * does not load, `children` stand in for it.
 */
export function Picture({
  src,
  alt = "",
  lazy,
  onShow,
  className,
  children,
}: {
  src?: string | null
  alt?: string
  /** Fetched only once it is about to be seen */
  lazy?: boolean
  /** Told the picture once it has loaded */
  onShow?: (picture: HTMLImageElement) => void
  className?: string
  children?: React.ReactNode
}) {
  const [broken, setBroken] = React.useState<string | null>(null)
  const [loaded, setLoaded] = React.useState<string | null>(null)
  const image = React.useRef<HTMLImageElement>(null)
  const show = React.useEffectEvent((el: HTMLImageElement) => {
    setLoaded(el.getAttribute("src"))
    onShow?.(el)
  })
  React.useEffect(() => {
    // Done before the page could listen for it
    const el = image.current
    if (el?.complete && el.naturalWidth) show(el)
  }, [src])
  if (!src || broken === src) return children
  return (
    <>
      {loaded !== src && <span aria-hidden className="amhra-shimmer absolute inset-0" />}
      {/* Addresses from Discord and YouTube, so not next/image */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={image}
        src={src}
        alt={alt}
        loading={lazy ? "lazy" : undefined}
        draggable={false}
        onLoad={event => {
          setLoaded(src)
          onShow?.(event.currentTarget)
        }}
        onError={() => setBroken(src)}
        className={cn(
          "h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none",
          loaded !== src && "opacity-0",
          className
        )}
      />
    </>
  )
}
