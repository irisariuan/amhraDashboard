import { cn } from "@/lib/utils"
import { Spinner } from "@/components/shared/spinner"

/**
 * A box held for content that is still loading: the icon's colours drift
 * and blend behind it (a mesh gradient), with Amhra's loading animation in
 * the middle.
 */
function Skeleton({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "amhra-mesh-soft grid place-items-center overflow-hidden rounded-xl border border-white/5 bg-white/[0.02]",
        className
      )}
      aria-hidden
      {...props}
    >
      {children ?? (
        <Spinner decorative className="h-8 w-8 lg:h-8 lg:w-8" />
      )}
    </div>
  )
}

export { Skeleton }
