"use client"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/shared/spinner"
import { useMeshSeed } from "@/components/shared/mesh-seed"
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
  const mesh = useMeshSeed<HTMLDivElement>()
  const hidden = props["aria-hidden"] === true || props["aria-hidden"] === "true"
  return (
    <div
      ref={mesh}
      className={cn(
        "amhra-mesh-soft grid place-items-center overflow-hidden rounded-xl border border-white/5 bg-white/[0.02]",
        className
      )}
      role={hidden ? undefined : "status"}
      {...props}
    >
      {children ?? (
        <Spinner decorative className="h-8 w-8 lg:h-8 lg:w-8" />
      )}
      {!hidden && <span className="sr-only">{t("common.loading")}</span>}
    </div>
  )
}

export { Skeleton }
