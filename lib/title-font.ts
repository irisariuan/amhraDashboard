"use client"
import { type CSSProperties, useEffect, useState } from "react"
import type { ArtistLogo } from "@/lib/api/types"

/** The kinds of font the bot's model picks from (amhra lib/logoFontPlan.ts), as app/fonts.ts has them, and how large each has to be to look as large as Allo. A `hand` leans and joins as it is. One newer than this dashboard is Allo */
const FAMILIES: Record<string, { font: string; size?: number; hand?: boolean; thinnest?: number }> = {
	serif: { font: "var(--font-serif)" },
	tall: { font: "var(--font-tall)", size: 1.15 },
	wide: { font: "var(--font-wide)", size: 0.8 },
	angular: { font: "var(--font-angular)" },
	gothic: { font: "var(--font-gothic)", size: 1.1 },
	// Its fine lines are lost over a cover: the font ends at 400, and asked for more, the browser thickens it
	calligraphy: { font: "var(--font-calligraphy)", size: 1.35, hand: true, thinnest: 600 },
	handwriting: { font: "var(--font-handwriting), var(--font-handwriting-more)", size: 1.1, hand: true },
}
/** Thinner than this, nobody can read it over a cover */
const THINNEST = 300
/** Less is as good as upright (degrees): browsers know only one angle to lean at */
const LEANS = 5

type Font = NonNullable<ArtistLogo["font"]>

/** For letters the font lacks, the page's own follow */
function lookOf({ family, weight, slant, spacing }: Font) {
	const { font, size = 1, hand, thinnest = THINNEST }: (typeof FAMILIES)[string] = FAMILIES[family] ?? { font: "var(--font-allo)" }
	return {
		fontFamily: `${font}, var(--page-fonts)`,
		fontSize: `${size}em`,
		fontWeight: Math.max(weight, thinnest),
		fontStyle: slant >= LEANS && !hand ? "italic" : "normal",
		// Gaps would tear joined letters apart
		letterSpacing: hand ? "normal" : `${spacing - (family === "plain" ? 0.025 : 0.01)}em`,
	} satisfies CSSProperties
}

/** Fetches what `title` needs of its font, as it is not fetched ahead */
async function load(font: Font, title: string) {
	const { fontFamily, fontWeight, fontStyle } = lookOf(font)
	const name = /^var\((.+?)\)/.exec(fontFamily)?.[1] ?? ""
	const own = getComputedStyle(document.documentElement).getPropertyValue(name)
	await document.fonts.load(`${fontStyle} ${fontWeight} 1em ${own}`, title)
}

interface Titled {
	title: string
	font: Font
}
const keyOf = ({ title, font }: Titled) => JSON.stringify([title, font.family, font.weight, font.slant, font.spacing])

/** How a song's title looks beside its artist's logo, once that font is there; until then it stays as titles are. The `next` one's is fetched ahead */
export function useTitleFont(now: Titled | null, next: Titled | null) {
	const [ready, setReady] = useState<readonly string[]>([])
	const wanted = [now, next].flatMap(one => (one ? [keyOf(one)] : [])).join("\n")
	useEffect(() => {
		for (const one of [now, next]) if (one) void load(one.font, one.title).catch(() => {}).then(() => setReady(last => [...new Set([...last, keyOf(one)])].slice(-6)))
		// The bot sends them anew each time
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [wanted])
	return now && ready.includes(keyOf(now)) ? { key: keyOf(now), look: lookOf(now.font) } : null
}
