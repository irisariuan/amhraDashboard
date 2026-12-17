import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import { Toaster } from "@/components/ui/sonner"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"

const inter = Inter({ subsets: ["latin"] })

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

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	return (
		<html lang="en" suppressHydrationWarning className="dark">
			<body
				className={`${inter.className} bg-zinc-950 text-zinc-100 h-screen supports-[height:100dvh]:h-dvh w-full p-0 m-0`}
			>
				<ThemeProvider
					attribute="class"
					defaultTheme="dark"
					enableSystem
					disableTransitionOnChange
				>
					<main className="h-full w-full">{children}</main>
				</ThemeProvider>
				<Toaster />
			</body>
		</html>
	)
}
