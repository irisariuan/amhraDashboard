"use client"
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from "react"
import { cn } from "@/lib/utils"

/** How fast words run (px a second), how long they stand at their start (ms), and what is between their end and their start again (px) */
const SPEED = 32
const STAND = 2500
const GAP = 48

/**
 * Words that run through sideways, over and over, if they are too long for their
 * place. If not, and for those who want less motion, they look as `className` says:
 * by default one line that ends in dots.
 *
 * `text` is what the children say. If that is a link, it needs it as `data-text` as well. Anything else that changes their size goes in `look`.
 * hooks/use-word-masks.ts and morph.tsx know it by `data-runs`.
 */
export function Marquee({ text, look, className = "truncate", children }: { text: string; look?: unknown; className?: string; children?: ReactNode }) {
	const place = useRef<HTMLSpanElement>(null)
	const words = useRef<HTMLSpanElement>(null)

	useLayoutEffect(() => {
		const [box, line] = [place.current, words.current]
		if (!box || !line) return
		const calm = matchMedia("(prefers-reduced-motion: reduce)")
		let run: Animation | undefined
		let way = 0
		const measure = () => {
			// As it looks without running
			box.removeAttribute("data-runs")
			// A pixel more may be only rounding
			const long = !calm.matches && (box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + box.clientHeight / 4)
			if (long) box.dataset.runs = ""
			const next = long ? (line.offsetWidth + GAP) / 2 : 0
			if (next === way) return
			way = next
			// Tells hooks/use-word-masks.ts, as the box may be as large as before
			box.dataset.way = String(way)
			run?.cancel()
			run = undefined
			if (!way) return
			const duration = STAND + (way / SPEED) * 1000
			run = line.animate([{ translate: "0" }, { translate: "0", offset: STAND / duration }, { translate: `${-way}px` }], { duration, iterations: Infinity })
		}
		measure()
		const resized = new ResizeObserver(measure)
		resized.observe(box)
		calm.addEventListener("change", measure)
		let here = true
		document.fonts?.ready.then(() => here && measure())
		// It waits for a mouse that wants to press it
		const events = new AbortController()
		box.addEventListener("pointerenter", ({ pointerType }) => pointerType === "mouse" && run?.pause(), { signal: events.signal })
		box.addEventListener("pointerleave", () => run?.play(), { signal: events.signal })
		return () => {
			here = false
			events.abort()
			resized.disconnect()
			calm.removeEventListener("change", measure)
			run?.cancel()
		}
	}, [text, look])

	return (
		<span ref={place} className={cn("amhra-marquee block", className)}>
			<span ref={words} data-text={text} style={{ "--gap": `${GAP}px` } as CSSProperties}>
				{children ?? text}
			</span>
		</span>
	)
}

/** How far words in `el` have run (px, from 0 down), and how far they do until they start again. Null if they stand still */
export function runOf(el: Element) {
	const line = el.querySelector<HTMLElement>("[data-runs] > *")
	return line && { line, at: runsAt(line), way: (line.offsetWidth + GAP) / 2 }
}

export const runsAt = (line: Element) => parseFloat(getComputedStyle(line).translate) || 0
