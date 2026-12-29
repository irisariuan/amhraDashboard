import type { Metadata, Viewport } from "next"
import { LoadingCursor } from "@/components/shared/loading-cursor"
import { PageMenu } from "@/components/shared/page-menu"
import { EdgeGlow } from "@/components/shared/edge-glow"
import { TouchSelection } from "@/components/shared/touch-selection"
import { IconPress } from "@/components/shared/icon-press"
import { RubberPull } from "@/components/shared/rubber-pull"
import { GlowCaret } from "@/components/shared/glow-caret"
import { GlowSelection } from "@/components/shared/glow-selection"
import { PlaceholderSlide } from "@/components/shared/placeholder-slide"
import { Tooltips } from "@/components/ui/tooltip"
import { Toaster } from "@/components/ui/sonner"
import { FONTS } from "./fonts"
import "./globals.css"
import "./amhra-ui.css"
import { ThemeProvider } from "@/components/theme-provider"
import { I18nProvider } from "@/components/i18n/i18n-provider"
import { LANG_TAGS } from "@/lib/i18n/config"
import { requestLang } from "@/lib/i18n/server"

export const metadata: Metadata = {
	title: "Amhra Dashboard",
	description: "Customize your Amhra!",
	icons: {
		// Sharp vector icon first; the PNG is for browsers without SVG icons
		icon: [
			{ url: "/amhra-icon-colored.svg", type: "image/svg+xml" },
			{ url: "/amhra-icon.png", type: "image/png", sizes: "512x512" },
		],
		apple: "/apple-icon.png",
		// One-colour outline for Safari pinned tabs
		other: [{ rel: "mask-icon", url: "/amhra-icon.svg", color: "#ff6a3d" }],
	},
}

// Fills the whole phone screen, notch included; the playback bar pads itself
// clear of the home indicator with env(safe-area-inset-bottom)
export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
	viewportFit: "cover",
	themeColor: "#09090b",
}

export default async function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const lang = await requestLang()
	return (
		<html lang={LANG_TAGS[lang]} suppressHydrationWarning className={`${FONTS} dark`}>
			<body
				className="bg-page text-zinc-100 h-screen supports-[height:100dvh]:h-dvh w-full p-0 m-0"
			>
				<ThemeProvider
					attribute="class"
					defaultTheme="dark"
					enableSystem
					disableTransitionOnChange
				>
					<I18nProvider initialLang={lang}>
						<main className="h-full w-full">{children}</main>
						<LoadingCursor />
						<PageMenu />
						<TouchSelection />
						<Toaster />
					</I18nProvider>
				</ThemeProvider>
				<GlowCaret />
				<GlowSelection />
				<EdgeGlow />
				<RubberPull />
				<IconPress />
				<PlaceholderSlide />
				<Tooltips />
			</body>
		</html>
	)
}
