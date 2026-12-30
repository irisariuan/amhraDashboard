import { Big_Shoulders, Chiron_GoRound_TC, Fraunces, Grenze_Gotisch, Kapakana, Oxanium, Unbounded, Zen_Maru_Gothic } from "next/font/google"
import localFont from "next/font/local"

// Allo has Latin and Cyrillic letters only. The others are its rounded match
// for Japanese, Traditional Chinese and Korean, which also turn up in song
// titles whatever the language. A browser only gets the parts of them a page
// needs, so they are not loaded ahead. Which goes first is in amhra-ui.css,
// as Japanese and Chinese write some of the same characters differently.

const allo = localFont({
	src: "../node_modules/allo-font/fonts/webfonts/AlloVariableFriendly.woff2",
	weight: "100 900",
	variable: "--font-allo",
})

const japanese = Zen_Maru_Gothic({
	// Its Medium is as strong as Allo's regular
	weight: ["500", "700"],
	preload: false,
	adjustFontFallback: false,
	variable: "--font-ja",
})

const chinese = Chiron_GoRound_TC({
	preload: false,
	adjustFontFallback: false,
	variable: "--font-zh",
})

const korean = localFont({
	src: [
		{ path: "../node_modules/@kfonts/nanum-square-round/NanumSquareRoundR.woff2", weight: "400" },
		{ path: "../node_modules/@kfonts/nanum-square-round/NanumSquareRoundB.woff2", weight: "700" },
	],
	declarations: [{ prop: "unicode-range", value: "U+1100-11FF, U+3130-318F, U+AC00-D7A3" }],
	preload: false,
	adjustFontFallback: false,
	variable: "--font-ko",
})

// For a song's title beside its artist's logo (lib/title-font.ts). All variable,
// and only fetched once a title uses them.
const serif = Fraunces({ subsets: ["latin"], preload: false, adjustFontFallback: false, style: ["normal", "italic"], axes: ["opsz"], variable: "--font-serif" })
const tall = Big_Shoulders({ subsets: ["latin"], preload: false, adjustFontFallback: false, axes: ["opsz"], variable: "--font-tall" })
const wide = Unbounded({ subsets: ["latin"], preload: false, adjustFontFallback: false, variable: "--font-wide" })
const angular = Oxanium({ subsets: ["latin"], preload: false, adjustFontFallback: false, variable: "--font-angular" })
const gothic = Grenze_Gotisch({ subsets: ["latin"], preload: false, adjustFontFallback: false, variable: "--font-gothic" })
const calligraphy = Kapakana({ subsets: ["latin"], preload: false, adjustFontFallback: false, variable: "--font-calligraphy" })
// Briem Hand, which this Next.js does not know as one of Google's yet
const handwriting = localFont({
	src: "../node_modules/@fontsource-variable/briem-hand/files/briem-hand-latin-wght-normal.woff2",
	weight: "100 900",
	preload: false,
	adjustFontFallback: false,
	variable: "--font-handwriting",
})
const handwritingMore = localFont({
	src: "../node_modules/@fontsource-variable/briem-hand/files/briem-hand-latin-ext-wght-normal.woff2",
	weight: "100 900",
	declarations: [{ prop: "unicode-range", value: "U+0100-024F, U+1E00-1EFF" }],
	preload: false,
	adjustFontFallback: false,
	variable: "--font-handwriting-more",
})

/** Classes that make all of them known to the page */
export const FONTS = [allo, japanese, chinese, korean, serif, tall, wide, angular, gothic, calligraphy, handwriting, handwritingMore].map((font) => font.variable).join(" ")
