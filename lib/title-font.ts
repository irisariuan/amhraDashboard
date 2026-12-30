"use client"
import { type CSSProperties, useEffect, useState } from "react"
import type { TitleFont } from "@/lib/api/types"

type Added = NonNullable<TitleFont["added"]>

/** How a font is set. Its name is only for whoever picks one */
interface Family {
	name: string
	font: string
	/** How large it has to be to look as large as Allo */
	size?: number
	/** It leans or joins as it is, or has gaps of its own: neither is changed */
	hand?: boolean
	/** The weights it can have. Thinner than 300 nobody can read it over a cover */
	weights?: readonly [number, number]
}

/** The kinds of font the bot's model picks from (amhra lib/logoFontPlan.ts), as app/fonts.ts has them. One newer than this dashboard is Allo */
export const FAMILIES: Record<string, Family> = {
	plain: { name: "Allo", font: "var(--font-allo)" },
	serif: { name: "Fraunces", font: "var(--font-serif)" },
	fashion: { name: "Bodoni Moda", font: "var(--font-fashion)", size: 1.05, weights: [400, 900] },
	capitals: { name: "Cinzel", font: "var(--font-capitals)", size: 0.95, weights: [400, 900] },
	slab: { name: "Roboto Slab", font: "var(--font-slab)" },
	typewriter: { name: "Special Elite", font: "var(--font-typewriter)", weights: [400, 400] },
	tall: { name: "Big Shoulders", font: "var(--font-tall)", size: 1.15 },
	wide: { name: "Unbounded", font: "var(--font-wide)", size: 0.8 },
	angular: { name: "Oxanium", font: "var(--font-angular)", weights: [300, 800] },
	pixel: { name: "Pixelify Sans", font: "var(--font-pixel)", size: 1.05, hand: true, weights: [400, 700] },
	rounded: { name: "Comfortaa", font: "var(--font-rounded)", size: 0.95, weights: [300, 700] },
	bubbly: { name: "Fredoka", font: "var(--font-bubbly)", size: 1.05, weights: [300, 700] },
	deco: { name: "Limelight", font: "var(--font-deco)", hand: true, weights: [400, 400] },
	neon: { name: "Monoton", font: "var(--font-neon)", size: 0.95, hand: true, weights: [400, 400] },
	retro: { name: "Shrikhand", font: "var(--font-retro)", hand: true, weights: [400, 400] },
	gothic: { name: "Grenze Gotisch", font: "var(--font-gothic)", size: 1.1 },
	metal: { name: "Metal Mania", font: "var(--font-metal)", size: 1.15, hand: true, weights: [400, 400] },
	marker: { name: "Permanent Marker", font: "var(--font-marker)", hand: true, weights: [400, 400] },
	// Its fine lines are lost over a cover: the font ends at 400, and asked for more, the browser thickens it
	calligraphy: { name: "Kapakana", font: "var(--font-calligraphy)", size: 1.35, hand: true, weights: [600, 600] },
	handwriting: { name: "Briem Hand", font: "var(--font-handwriting), var(--font-handwriting-more)", size: 1.1, hand: true },
}
const WEIGHTS = [300, 900] as const
/** Less is as good as upright (degrees): browsers know only one angle to lean at */
export const LEANS = 5

/** How large a font that an admin added has to be, by its name in style sheets, once it is there */
const sizes = new Map<string, number>()

/** What can be changed of a font: one that an admin added comes from the bot with its style sheet */
export function familyOf({ family, added }: Pick<TitleFont, "family" | "added">): Required<Omit<Family, "name">> {
	if (added) {
		const [from, to] = [added.weights[0] ?? 400, added.weights.at(-1) ?? 400]
		return { font: `"amhra-${added.id}"`, size: sizes.get(added.id) ?? 1, hand: added.hand, weights: [Math.min(Math.max(from, WEIGHTS[0]), to), to] }
	}
	return { size: 1, hand: false, weights: WEIGHTS, ...(FAMILIES[family] ?? FAMILIES.plain) }
}

/** For letters the font lacks, the page's own follow */
export function lookOf(set: TitleFont) {
	const { font, size, hand, weights: [thinnest, thickest] } = familyOf(set)
	return {
		fontFamily: `${font}, var(--page-fonts)`,
		fontSize: `${size}em`,
		fontWeight: Math.min(Math.max(set.weight, thinnest), thickest),
		fontStyle: set.slant >= LEANS && !hand ? "italic" : "normal",
		// Gaps would tear joined letters apart
		letterSpacing: hand ? "normal" : `${set.spacing - (set.family === "plain" ? 0.025 : 0.01)}em`,
	} satisfies CSSProperties
}

/** The style sheets of added fonts that are on the page */
const sheets = new Map<string, Promise<void>>()

/** Has the page know an added font: its style sheet and files come from the bot, not from Google */
function sheetOf({ id, version }: Added): Promise<void> {
	const href = `/api/fonts/${encodeURIComponent(id)}/${encodeURIComponent(version)}/font.css`
	const known = sheets.get(href)
	if (known) return known
	const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href })
	const there = new Promise<void>((resolve, reject) => {
		link.onload = () => resolve()
		link.onerror = () => {
			// Tried again the next time
			sheets.delete(href)
			link.remove()
			reject(new Error("no style sheet"))
		}
	})
	sheets.set(href, there)
	document.head.append(link)
	return there
}

/** How large it has to be for its small letters to be as high as Allo's */
function measure(id: string) {
	const ctx = document.createElement("canvas").getContext("2d")
	if (!ctx) return
	const allo = getComputedStyle(document.documentElement).getPropertyValue("--font-allo")
	const [own, usual] = [`"amhra-${id}"`, allo].map(font => {
		ctx.font = `400 100px ${font}`
		return ctx.measureText("xno").actualBoundingBoxAscent
	})
	if (own && usual) sizes.set(id, Math.round(Math.min(Math.max(usual / own, 0.75), 1.4) * 100) / 100)
}

/** Fetches what `title` needs of its font, as it is not fetched ahead */
export async function loadFont(font: TitleFont, title: string) {
	const { added } = font
	if (added) await sheetOf(added)
	const { fontFamily, fontWeight, fontStyle } = lookOf(font)
	const name = /^var\((.+?)\)/.exec(fontFamily)?.[1]
	const own = name ? getComputedStyle(document.documentElement).getPropertyValue(name) : familyOf(font).font
	await document.fonts.load(`${fontStyle} ${fontWeight} 1em ${own}`, title)
	if (added && !sizes.has(added.id)) {
		await document.fonts.load(`400 1em ${own}`, "xno")
		measure(added.id)
	}
}

interface Titled {
	title: string
	font: TitleFont
}
const keyOf = ({ title, font }: Titled) => JSON.stringify([title, font.family, font.weight, font.slant, font.spacing])

/** How a song's title looks beside its artist's logo, once that font is there; until then it stays as titles are. The `next` one's is fetched ahead */
export function useTitleFont(now: Titled | null, next: Titled | null) {
	const [ready, setReady] = useState<readonly string[]>([])
	const wanted = [now, next].flatMap(one => (one ? [keyOf(one)] : [])).join("\n")
	useEffect(() => {
		for (const one of [now, next]) if (one) void loadFont(one.font, one.title).catch(() => {}).then(() => setReady(last => [...new Set([...last, keyOf(one)])].slice(-6)))
		// The bot sends them anew each time
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [wanted])
	return now && ready.includes(keyOf(now)) ? { key: keyOf(now), look: lookOf(now.font) } : null
}
