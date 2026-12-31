"use client"
import { AnimatePresence, motion } from "framer-motion"
import { useTheme } from "next-themes"
import { type RefObject, useLayoutEffect } from "react"
import { showsAs } from "@/hooks/use-word-masks"
import { type LogoLook, type LogoPlace, logoWidth } from "@/lib/artist-logo"
import { cn } from "@/lib/utils"

/**
 * An artist's name in their own lettering, as Apple Music has it. In the words' own
 * colour, unless it has colours itself. As not everyone can read it, a click says the name.
 */
export function ArtistLogo({ ref, look, name, place, className }: { ref: RefObject<HTMLButtonElement | null>; look: LogoLook; name: string; place: LogoPlace; className?: string }) {
	const light = useTheme().resolvedTheme === "light"
	const width = logoWidth(look, place) ?? 0
	const own = look.colours === "all" || (look.colours === "partly" && !light)
	const mask = `${look.mixed ? look.gray[light ? "light" : "dark"] : look.mask} center / 100% 100% no-repeat`
	// Its glow has its shape
	useLayoutEffect(() => showsAs(ref.current, look.shape), [ref, look])
	return (
		<button
			ref={ref}
			type="button"
			data-words="logo"
			data-tells=""
			title={name}
			aria-label={name}
			className={cn("amhra-word block max-w-full rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 focus-visible:ring-offset-4 focus-visible:ring-offset-transparent", className)}
			// Morph (components/shared/morph.tsx) goes by the size of letters
			style={{ width, fontSize: width / 10, aspectRatio: look.ratio }}
		>
			{own ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={look.src} alt="" draggable={false} className="block h-full w-full" />
			) : (
				<span className="block h-full w-full bg-zinc-100 transition-colors duration-500 motion-reduce:transition-none" style={{ mask, WebkitMask: mask }} />
			)}
		</button>
	)
}

/** The same as a faint print in shades of the page's own colour behind the words beside a square cover, where there is no room for it by itself: right of the cover (now-playing.tsx), which would hide a part of it. The name is there in words */
export function LogoBehind({ look }: { look: LogoLook | null }) {
	const theme = useTheme().resolvedTheme === "light" ? "light" : "dark"
	const print = look?.gray[theme]
	return (
		<AnimatePresence initial={false}>
			{look && (
				<motion.div
					key={look.src}
					aria-hidden
					data-logo-behind
					data-shades={look.shades || undefined}
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.5 }}
					className="amhra-logo-behind pointer-events-none absolute -inset-y-2 left-28 right-0 -z-20 sm:left-36 low:left-31"
					style={{ maskImage: print, WebkitMaskImage: print }}
				/>
			)}
		</AnimatePresence>
	)
}
