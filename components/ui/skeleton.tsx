import { cn } from "@/lib/utils"
import { Spinner } from "@/components/shared/spinner"

/**
 * A box held for content that is still loading: a soft rainbow light sweeps
 * across it and Amhra's loading animation sits in the middle.
 */
function Skeleton({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "amhra-shimmer grid place-items-center overflow-hidden rounded-xl border border-white/5",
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
