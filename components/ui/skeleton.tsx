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
        <Spinner decorative white className="h-9 w-9 lg:h-10 lg:w-10" />
      )}
      {!hidden && <span className="sr-only">{t("common.loading")}</span>}
    </div>
  )
}

export { Skeleton }
