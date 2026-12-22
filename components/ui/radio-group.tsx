"use client"

import * as React from "react"

import { MeshEdge } from "@/components/shared/mesh-seed"
import { SlideHighlight } from "@/components/shared/slide-highlight"
import { Radio } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"

const Group = React.createContext<{ name: string; value: string; pick: (value: string) => void; disabled?: boolean } | null>(null)

/** One choice out of a few, each on a card; the coloured card glides to the picked one. */
export function RadioGroup({
  value,
  onValueChange,
  disabled,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "onChange"> & {
  value: string
  onValueChange: (value: string) => void
  disabled?: boolean
}) {
  const name = React.useId()
  const picked = React.Children.toArray(children).find(
    (child): child is React.ReactElement<{ value?: string; disabled?: boolean }> =>
      React.isValidElement<{ value?: string }>(child) && child.props.value === value,
  )
  return (
    <Group.Provider value={{ name, value, pick: onValueChange, disabled }}>
      <div role="radiogroup" className={cn("relative grid gap-2", className)} {...props}>
        <SlideHighlight
          selector='[data-state="checked"]'
          className={cn(
            "rounded-xl",
            // A group that cannot be changed shows its choice in gray
            disabled || picked?.props.disabled
              ? "border border-ink/25 bg-ink/5"
              : "overflow-hidden bg-transparent shadow-[0_0_20px_-8px_rgba(163,92,255,0.7)]",
          )}
        >
          {!(disabled || picked?.props.disabled) && <MeshEdge className="rounded-[calc(var(--radius-xl)-1px)]" />}
        </SlideHighlight>
        {children}
      </div>
    </Group.Provider>
  )
}

export function RadioItem({
  value,
  description,
  disabled,
  className,
  children,
}: {
  value: string
  description?: React.ReactNode
  disabled?: boolean
  className?: string
  children: React.ReactNode
}) {
  const group = React.useContext(Group)
  if (!group) throw new Error("RadioItem belongs inside a RadioGroup")
  const checked = group.value === value
  const off = disabled || group.disabled
  return (
    <label
      data-rubber="whole"
      data-state={checked ? "checked" : "unchecked"}
      className={cn(
        "relative z-10 flex cursor-pointer gap-3 rounded-xl border border-ink/10 p-3 transition-colors duration-150",
        checked ? "border-transparent" : "hover:bg-ink/5",
        off && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <Radio
        name={group.name}
        value={value}
        checked={checked}
        disabled={off}
        onChange={() => group.pick(value)}
        className="mt-0.5"
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{children}</span>
        {description && <span className="block text-xs text-zinc-500">{description}</span>}
      </span>
    </label>
  )
}
