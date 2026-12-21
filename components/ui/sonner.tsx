"use client"

import * as React from "react"
import { Toaster as Sonner } from "sonner"

import { motionBlur } from "@/components/shared/motion-blur"

type ToasterProps = React.ComponentProps<typeof Sonner>

// Toasts in Amhra's look: dark glass with the icon's rainbow as a soft glow
const Toaster = ({ ...props }: ToasterProps) => {
  // Toasts slide by CSS, so watch them for a blur along the way: they start
  // to move when they appear or one of these marks changes
  React.useEffect(() => {
    const look = () =>
      document.querySelectorAll<HTMLElement>("[data-sonner-toast]").forEach(motionBlur)
    const changes = new MutationObserver((list) => {
      if (list.some(({ target }) => (target as Element).closest?.("[data-sonner-toaster]"))) look()
    })
    changes.observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ["data-mounted", "data-removed", "data-expanded", "data-front"],
    })
    return () => changes.disconnect()
  }, [])
  return (
    <Sonner
      // The dashboard is always dark (the <html> tag carries "dark")
      theme="dark"
      className="toaster group"
      style={
        {
          "--normal-bg": "rgb(9 9 11 / 0.95)",
          "--normal-border": "rgb(255 255 255 / 0.1)",
          "--normal-text": "#f4f4f5",
          "--border-radius": "0.75rem",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:rounded-xl group-[.toaster]:border-white/10 group-[.toaster]:bg-zinc-950/95 group-[.toaster]:text-zinc-100 group-[.toaster]:shadow-[0_12px_40px_-12px_rgba(0,0,0,0.8),0_0_36px_-16px_rgba(92,225,255,0.45)] group-[.toaster]:backdrop-blur-md",
          description: "group-[.toast]:text-zinc-400",
          actionButton:
            "group-[.toast]:rounded-md group-[.toast]:bg-white/10 group-[.toast]:text-zinc-50",
          cancelButton:
            "group-[.toast]:rounded-md group-[.toast]:bg-white/5 group-[.toast]:text-zinc-400",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
