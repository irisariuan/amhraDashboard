"use client"
import { useTheme } from "next-themes"
import { type RefObject, useLayoutEffect } from "react"
import { useSmallScreen } from "@/hooks/use-small-screen"
import { showsAs } from "@/hooks/use-word-masks"
import { type LogoLook, logoWidth } from "@/lib/artist-logo"

/**
 * An artist's name in their own lettering, as Apple Music has it. In the words' own
 * colour, unless it has colours itself. As not everyone can read it, a click says the name.
 */
export function ArtistLogo({ ref, look, name }: { ref: RefObject<HTMLButtonElement | null>; look: LogoLook; name: string }) {
	const light = useTheme().resolvedTheme === "light"
	const width = logoWidth(look, useSmallScreen())
	const own = look.colours === "all" || (look.colours === "partly" && !light)
	const mask = `${look.mask} center / 100% 100% no-repeat`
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
			className="amhra-word block max-w-full rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 focus-visible:ring-offset-4 focus-visible:ring-offset-transparent"
			style={{ width: width ?? undefined, aspectRatio: look.ratio }}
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
