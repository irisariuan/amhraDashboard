"use client"

import { useRef } from "react"

import { cn } from "@/lib/utils"
import { useLoadingEnd } from "@/components/shared/loading-end"
import { Spinner } from "@/components/shared/spinner"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { useT } from "@/components/i18n/i18n-provider"

/**
 * A box held for content that is still loading: the icon's colours drift
 * and blend behind it (a mesh gradient), with Amhra's loading animation in
 * the middle. It tells screen readers "Loading…" once; when several sit
 * side by side, pass aria-hidden to all but one so it is not repeated. When
 * the content takes its place, the colours run out to its border; when it takes
 * the place of content, they come in from there.
 */
function Skeleton({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const t = useT()
  const hidden = props["aria-hidden"] === true || props["aria-hidden"] === "true"
  const box = useRef<HTMLDivElement>(null)
  useLoadingEnd(box)
  return (
    <div
      ref={box}
      className={cn(
        "relative isolate grid place-items-center overflow-hidden rounded-xl",
        className
      )}
      data-loading
      role={hidden ? undefined : "status"}
      {...props}
    >
      <MeshCanvas className="-z-10" />
      {children ?? (
        // White with a soft shadow, so it stands out on the bright mesh
        <span data-loading-icon className="grid">
          <Spinner decorative white className="h-9 w-9 lg:h-10 lg:w-10" />
        </span>
      )}
      {!hidden && <span className="sr-only">{t("common.loading")}</span>}
    </div>
  )
}

/**
 * Holds the page while it loads, drawn in the shape of what will come: the
 * same frames and spacing, words that are known already, and a `Bone` for
 * everything else. Amhra's loading animation sits in the middle of the part
 * that shows, and the page flies in through it. Screen readers only hear
 * "Loading…", once: with several on one page, all but one are `quiet`.
 */
function SkeletonView({
  className,
  icon = true,
  fill,
  quiet,
  children,
}: {
  /** The layout of the content that comes */
  className?: string
  /** False when one of the children holds the loading animation itself */
  icon?: boolean
  /** Exactly as high as what it is in, for a layout that fills it */
  fill?: boolean
  quiet?: boolean
  children: React.ReactNode
}) {
  const t = useT()
  const view = useRef<HTMLDivElement>(null)
  useLoadingEnd(view)
  return (
    <div ref={view} data-loading className={cn("relative min-w-0", fill ? "h-full" : "min-h-full")}>
      {!quiet && (
        <span role="status" className="sr-only">
          {t("common.loading")}
        </span>
      )}
      <div inert className={className}>
        {children}
      </div>
      {icon && (
        <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          {/* In view on a long page too, wherever it is scrolled to */}
          <span data-loading-icon className="sticky bottom-[40%] top-[40%] grid">
            <Spinner decorative />
          </span>
        </div>
      )}
    </div>
  )
}

/** One thing that is not known yet, in the size and corners that `className` gives it */
function Bone({ className }: { className?: string }) {
  return <span className={cn("amhra-bone block shrink-0 rounded-lg", className)} />
}

/** A line of text that is not known yet: as tall as a real line of the text size in `className` */
function BoneText({ className }: { className?: string }) {
  return (
    <span className={cn("flex h-[1lh] max-w-full items-center", className)}>
      <span className="amhra-bone h-[0.7em] w-full rounded" />
    </span>
  )
}

export { Bone, BoneText, Skeleton, SkeletonView }
