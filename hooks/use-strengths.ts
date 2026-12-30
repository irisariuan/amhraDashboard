import { type RefObject, useEffect, useEffectEvent } from "react"
import { waitingFor } from "@/components/dashboard/song/waiting"
import { useGroove } from "@/hooks/use-groove"
import { playbackSeconds } from "@/hooks/use-player"
import type { SongReply } from "@/lib/api/types"
import { BANDS, type Feel, follow, strengthAt } from "@/lib/groove"

/** Seconds each band takes to drift there and back */
export const DRIFT = [17, 23, 13]
/** With nothing to follow, it breathes slowly around this */
export const CALM = 0.42

/**
 * Tells at each frame how strong the bass, the middle and the high sounds of
 * the song are, 0 to 1, while `box` can be seen and it is `on`; `feel` is how readily they move. Never where motion is reduced.
 */
export function useStrengths(box: RefObject<HTMLElement | null>, playerId: string, data: SongReply, on: boolean, onFrame: (strengths: number[], seconds: number) => void, feel: Feel = "calm") {
	const grooveAt = useGroove(playerId, data)
	const wantedAt = useEffectEvent((seconds: number): (number | null)[] => {
		if (data.paused || waitingFor(data)) return DRIFT.map(() => null)
		const ms = playbackSeconds(data, Date.now()) * 1000
		const part = grooveAt(ms)
		return DRIFT.map((drift, band) => (part && strengthAt(part.groove, band, ms - part.from, feel)) ?? CALM + 0.14 * Math.sin((seconds / drift) * 9 + band * 2))
	})
	const tell = useEffectEvent(onFrame)
	const next = useEffectEvent((shown: number, wanted: number, passedMs: number) => follow(shown, wanted, passedMs, feel))
	useEffect(() => {
		const el = box.current
		if (!on || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
		const shown = new Array<number>(BANDS).fill(CALM)
		let frame = 0
		let last = performance.now()
		const step = (now: number) => {
			frame = requestAnimationFrame(step)
			const wanted = wantedAt(now / 1000)
			// Paused or waiting: it dies down, but not out
			for (let band = 0; band < BANDS; band++) shown[band] = next(shown[band], wanted[band] ?? 0.12, Math.min(now - last, 100))
			tell(shown, now / 1000)
			last = now
		}
		// Only while it can be seen; a hidden page gets no frames anyway
		const seen = new IntersectionObserver(([entry]) => {
			cancelAnimationFrame(frame)
			last = performance.now()
			if (entry.isIntersecting) frame = requestAnimationFrame(step)
		})
		seen.observe(el)
		return () => {
			seen.disconnect()
			cancelAnimationFrame(frame)
		}
	}, [box, on])
}
