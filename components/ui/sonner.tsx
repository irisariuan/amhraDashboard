"use client"

import * as React from "react"
import { Toaster as Sonner } from "sonner"

import { useT } from "@/components/i18n/i18n-provider"
import { motionBlur } from "@/components/shared/motion-blur"
import { useToastSwipe } from "@/hooks/use-toast-swipe"
import { fitIphone } from "@/lib/iphone"

type ToasterProps = React.ComponentProps<typeof Sonner>

// Toasts in Amhra's look: dark glass with the icon's rainbow as a soft glow.
// They can be swiped away, or closed with the button a mouse or the keyboard finds
const Toaster = ({ ...props }: ToasterProps) => {
  const t = useT()
  useToastSwipe()
  React.useEffect(fitIphone, [])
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
      // Its colours below follow the theme by themselves
      theme="dark"
      className="toaster group"
      closeButton
      // Its own swipe knows no touchpad and no spring
      swipeDirections={[]}
      style={
        {
          "--normal-bg": "color-mix(in srgb, var(--color-zinc-950) 95%, transparent)",
          "--normal-border": "color-mix(in srgb, var(--color-ink) 10%, transparent)",
          "--normal-text": "var(--color-zinc-100)",
          "--border-radius": "var(--radius-xl)",
        } as React.CSSProperties
      }
      toastOptions={{
        closeButtonAriaLabel: t("common.close"),
        classNames: {
          toast:
            "group toast select-none group-[.toaster]:rounded-xl group-[.toaster]:border-ink/10 group-[.toaster]:bg-zinc-950/95 group-[.toaster]:text-zinc-100 group-[.toaster]:shadow-[0_12px_40px_-12px_var(--amhra-shade),0_0_36px_-16px_rgba(92,225,255,0.45)] group-[.toaster]:backdrop-blur-md",
          // Hidden for touch, which swipes, but still there for screen readers
          closeButton: "amhra-toast-close",
          description: "group-[.toast]:text-zinc-400!",
          actionButton:
            "group-[.toast]:rounded-md group-[.toast]:bg-ink/10 group-[.toast]:text-zinc-50",
          cancelButton:
            "group-[.toast]:rounded-md group-[.toast]:bg-ink/5 group-[.toast]:text-zinc-400",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
