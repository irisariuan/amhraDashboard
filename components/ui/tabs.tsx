"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"
import { SlideHighlight } from "@/components/shared/slide-highlight"
import { BOUNCE, useTabDrag } from "@/hooks/use-tab-drag"

const Tabs = TabsPrimitive.Root

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, children, ...props }, ref) => {
  // Radix picks a tab when it gets the focus
  const { held, handlers } = useTabDrag('[role="tab"]', (tab) => tab.focus({ preventScroll: true }))
  return (
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        "group/tabs relative inline-flex h-10 select-none items-center justify-center gap-1 rounded-xl border border-ink/5 bg-panel p-1 text-zinc-400",
        className
      )}
      {...props}
      {...handlers}
    >
      {/* The chosen tab's background glides to the next one, rainbow edge and all */}
      <SlideHighlight
        selector='[role="tab"][data-state="active"]'
        className="amhra-ring rounded-(--radius-inside) bg-zinc-950 shadow-[0_0_18px_-8px_rgb(from_var(--amhra-shine)_r_g_b/0.6)] [--amhra-ring-opacity:0.9]"
        held={held}
        spring={BOUNCE}
      />
      {children}
    </TabsPrimitive.List>
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "relative z-10 inline-flex items-center justify-center whitespace-nowrap rounded-(--radius-inside) px-3 py-1.5 text-sm font-medium transition-colors hover:text-zinc-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:touch-pan-y data-[state=active]:text-ink data-[under]:text-ink group-data-pressed/tabs:focus-visible:ring-0",
      className
    )}
    {...props}
  />
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/50",
      className
    )}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
