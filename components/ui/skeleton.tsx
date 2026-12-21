"use client"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/shared/spinner"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { useT } from "@/components/i18n/i18n-provider"

/**
 * A box held for content that is still loading: the icon's colours drift
 * and blend behind it (a mesh gradient), with Amhra's loading animation in
 * the middle. It tells screen readers "Loading…" once; when several sit
 * side by side, pass aria-hidden to all but one so it is not repeated.
 */
function Skeleton({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const t = useT()
  const hidden = props["aria-hidden"] === true || props["aria-hidden"] === "true"
  return (
    <div
      className={cn(
        "relative isolate grid place-items-center overflow-hidden rounded-xl border border-white/5 bg-white/[0.02]",
        className
      )}
      role={hidden ? undefined : "status"}
      {...props}
    >
      <MeshCanvas className="-z-10 opacity-60" />
      {children ?? (
        // A dark disc behind the loader, so it stands out from the bright mesh
        <span className="grid place-items-center rounded-full bg-zinc-950/75 p-2.5 shadow-lg backdrop-blur-sm">
          <Spinner decorative className="h-8 w-8 lg:h-8 lg:w-8" />
        </span>
      )}
      {!hidden && <span className="sr-only">{t("common.loading")}</span>}
    </div>
  )
}

export { Skeleton }
