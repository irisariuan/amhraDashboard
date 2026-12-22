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
  className,
  children,
}: {
  src?: string | null
  alt?: string
  /** Fetched only once it is about to be seen */
  lazy?: boolean
  className?: string
  children?: React.ReactNode
}) {
  const [broken, setBroken] = React.useState<string | null>(null)
  const [loaded, setLoaded] = React.useState<string | null>(null)
  const image = React.useCallback((el: HTMLImageElement | null) => {
    // Done before the page could listen for it
    if (el?.complete && el.naturalWidth) setLoaded(el.getAttribute("src"))
  }, [])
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
        onLoad={() => setLoaded(src)}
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
