"use client"
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "framer-motion"
import { type RefObject, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react"
import { coversOf, coverShown, useCoverChoice } from "@/lib/cover-choice"
import { BUT_NEAR_CURSOR, followLight } from "@/lib/cursor-light"
import { giveBack, mayPlay, setRefused, takeVideo, unlockVideos, useRefused } from "@/lib/cover-videos"
import { isKept, keepVideo } from "@/lib/kept-videos"
import { usePlayer } from "@/hooks/use-player"
import { useSmallScreen } from "@/hooks/use-small-screen"
import { waitingFor } from "./waiting"

/** What the page has to know: it fills the screen or is on its way there, is on its way back into the small cover, or is not there */
export type CoverState = "open" | "closing" | null

/** Through the dashboard's server, so Apple never sees the viewer */
const addressOf = (path: string) => `/api/cover/moving?src=${encodeURIComponent(path)}`

/** Between the small cover and the whole screen, still once nothing of it can be seen to move; also how the words beside the cover move over */
export const COVER_SPRING = { type: "spring", visualDuration: 0.65, bounce: 0.12 } as const

/** How long the last song's cover waits for the next song */
const BETWEEN_MS = 4000

const mix = (from: number, to: number, share: number) => from + (to - from) * share

/** Lays the layer's videos and pictures over the part of it that shows: the small cover's place at 0, everything at 1 */
function place(layer: HTMLElement, square: DOMRect | null, radius: number, share: number) {
	const width = layer.clientWidth
	const height = layer.clientHeight
	// With no small cover to grow out of, from the middle
	const from = square ?? new DOMRect(width / 4, height / 4, width / 2, height / 2)
	const left = mix(from.left, 0, share)
	const top = mix(from.top, 0, share)
	const w = Math.max(mix(from.width, width, share), 0)
	const h = Math.max(mix(from.height, height, share), 0)
	layer.style.clipPath = share === 1 ? "" : `inset(${top}px ${width - left - w}px ${height - top - h}px ${left}px round ${Math.max(mix(radius, 0, share), 0)}px)`
	for (const el of layer.querySelectorAll<HTMLVideoElement | HTMLImageElement>("video, img")) {
		const ratio = (el instanceof HTMLVideoElement ? el.videoWidth / el.videoHeight : el.naturalWidth / el.naturalHeight) || 1
		// As large as it is at the end, and scaled from there, which costs no layout on the way
		const full = Math.max(height, width / ratio)
		el.style.width = `${full * ratio}px`
		el.style.height = `${full}px`
		const scale = Math.max(h, w / ratio) / full
		el.style.transform = `translate(${left + (w - full * ratio * scale) / 2}px, ${top + (h - full * scale) / 2}px) scale(${scale})`
	}
}

/** Any tap, wherever on the dashboard, lets all moving covers from then on play. The one that opens the player may be the only one */
export function useUnlockedVideos() {
	const still = useReducedMotion()
	const plays = useCoverChoice() === "full" && !still
	useEffect(() => {
		if (!plays) return
		document.addEventListener("click", unlockVideos, true)
		return () => document.removeEventListener("click", unlockVideos, true)
	}, [plays])
}

/**
 * The playing song's moving album cover, behind the whole page. It grows out of
 * the small cover (`small`) once it moves, and shrinks back into it when the
 * next song has none or another cover is chosen. `onState` hears where it is.
 */
export function MovingCover({ playerId, small, onState }: { playerId: string; small: RefObject<HTMLDivElement | null>; onState: (state: CoverState) => void }) {
	const { data } = usePlayer(playerId)
	const still = useReducedMotion()
	const phone = useSmallScreen()
	const refused = useRefused()
	const [failed, setFailed] = useState<string | null>(null)
	const choice = useCoverChoice()
	const wanted = coverShown(choice, coversOf(data?.songInfo, still)) === "full"
	const cover = wanted && data?.song && !waitingFor(data) ? data.songInfo?.movingCover : null
	const fitting = (from: typeof cover) => (phone ? (from?.tall ?? from?.square) : (from?.square ?? from?.tall))
	const path = fitting(cover)
	// Another song's is tried again: by now it may be allowed. Not while there is none, as the next one's would be fetched ahead
	useEffect(() => {
		if (path) setRefused(false)
	}, [path])
	const own = path && !refused && failed !== path ? path : null
	// The one to be seen; the next song's comes over it only once it moves. Back
	// on the player, the one that was there before is there at once
	const [shown, setShown] = useState(() => (own && isKept(addressOf(own)) ? own : null))
	// Until the next song is there the last one's stays, to go over into its cover. Not for long
	const loading = data && !data.song ? data.loading?.url : null
	const [late, setLate] = useState<string | null>(null)
	useEffect(() => {
		if (!loading) return
		const timer = setTimeout(() => setLate(loading), BETWEEN_MS)
		return () => clearTimeout(timer)
	}, [loading])
	const src = loading && loading !== late && choice === "full" && !refused && !still ? shown : own
	const open = !!src && !!shown

	// The next song's covers are fetched ahead, once this one's is there
	const next = data?.nextSongInfo
	const nextShown = coverShown(choice, coversOf(next, still))
	const nextPath = nextShown === "full" && !refused && (!src || open) ? fitting(next?.movingCover) : null
	const nextCover = nextShown === "original" ? null : next?.coverId
	useEffect(() => {
		if (nextPath) return keepVideo(addressOf(nextPath)).release
	}, [nextPath])
	useEffect(() => {
		if (nextCover) new Image().src = `/api/cover/${nextCover}`
	}, [nextCover])

	// Counts what has got its size since, to be laid out
	const [sized, setSized] = useState(0)
	const layer = useRef<HTMLDivElement>(null)
	const picture = useRef<HTMLImageElement>(null)
	const scrim = useRef<HTMLDivElement>(null)
	/** 0 is the small cover, 1 the whole screen */
	const share = useMotionValue(shown ? 1 : 0)
	const square = useRef<{ rect: DOMRect; radius: number } | null>(null)

	const draw = useEffectEvent(() => {
		const at = share.get()
		const frame = small.current?.querySelector<HTMLElement>("[data-cover-frame]")
		if (frame?.offsetWidth) {
			// While it has a place; it has none once the big one is open. Without its own turns and stretches
			const style = getComputedStyle(frame)
			// Its squircle corners (app/globals.css) say a larger radius than they look
			const radius = parseFloat(style.borderTopLeftRadius) / (parseFloat(style.getPropertyValue("--squircle")) || 1)
			square.current = { rect: frame.getBoundingClientRect(), radius: radius || 0 }
			// The layer lies there instead until it is back
			frame.style.visibility = shown && at > 0.001 ? "hidden" : ""
			small.current?.style.setProperty("--cover-open", String(shown ? Math.min(Math.max(at, 0), 1) : 0))
		}
		if (!layer.current || !shown) return
		// The still cover on top at the small end, so neither end shows a jump
		const now = (frame?.querySelector<HTMLImageElement>('[data-cover="album"] img') ?? frame?.querySelector("img"))?.currentSrc
		if (picture.current) {
			if (now && picture.current.src !== now) picture.current.src = now
			picture.current.style.opacity = String(Math.min(Math.max(1 - at / 0.45, 0), 1))
		}
		if (scrim.current) scrim.current.style.opacity = String(Math.min(Math.max(at, 0), 1))
		place(layer.current, square.current?.rect ?? null, square.current?.radius ?? 0, at)
	})

	const tell = useEffectEvent(onState)
	const gone = useEffectEvent(() => setShown(null))
	// Before the page is painted, and before the small cover gives up its place
	useLayoutEffect(() => {
		draw()
		tell(open ? "open" : shown ? "closing" : null)
	}, [open, shown, sized])
	useEffect(() => () => tell(null), [])

	useEffect(() => {
		if (!shown) return
		// From wherever it is, so a change of songs halfway turns it round
		const moving = animate(share, open ? 1 : 0, { ...COVER_SPRING, ...(open ? {} : { bounce: 0 }), restDelta: 5e-4, restSpeed: 5e-3, onUpdate: () => draw(), onComplete: () => !open && gone() })
		return () => moving.stop()
	}, [open, shown, share])

	useEffect(() => {
		if (!layer.current) return
		const resized = new ResizeObserver(() => draw())
		resized.observe(layer.current)
		return () => resized.disconnect()
	}, [])

	// Brighter and more vivid near the cursor, as all that is colourful here
	useEffect(() => {
		if (shown && layer.current) return followLight(layer.current)
	}, [shown])

	return (
		// As high as the screen without the browser's bars, so it is behind them too
		<div ref={layer} aria-hidden className="pointer-events-none fixed inset-x-0 top-0 h-lvh overflow-hidden">
			<AnimatePresence custom={!!shown}>
				{[...new Set([shown, src])].map(
					path =>
						path && (
							<CoverVideo
								key={path}
								src={addressOf(path)}
								over={!!shown && path !== shown}
								onSize={() => setSized(count => count + 1)}
								onMove={() => setShown(path)}
								onFail={() => {
									setFailed(path)
									if (shown === path) setShown(null)
								}}
							/>
						),
				)}
			</AnimatePresence>
			{shown && (
				<>
					{/* Only to begin and end with. Its address is set as it moves */}
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img ref={picture} alt="" onLoad={() => setSized(count => count + 1)} className="absolute left-0 top-0 max-w-none origin-top-left object-cover" />
					{/* A little of the page's own colour over it, and more where the lists are, for the words on top to stay readable in both themes */}
					<div ref={scrim} style={BUT_NEAR_CURSOR} className="absolute inset-0 bg-page/20">
						<div className="absolute inset-0 bg-linear-to-b from-page/20 via-transparent via-30% to-page/70 lg:bg-linear-to-r lg:from-transparent lg:from-30% lg:via-page/20 lg:via-60% lg:to-page/55" />
					</div>
				</>
			)}
		</div>
	)
}

/** Seconds in which the next song's cover comes over the last one's */
const FADE = 0.8
/** Where it comes from: nearer, and out of focus */
const FAR = { opacity: 0, scale: 1.12, filter: "blur(18px)" }
const NEAR = { opacity: 1, scale: 1, filter: "blur(0px)" }
const FOCUS = { type: "spring", visualDuration: FADE, bounce: 0, opacity: { duration: FADE * 0.75, ease: "easeInOut" } } as const
/** The last one goes out of focus under the next, and stays until that is all there; with none to come, it is gone at once */
const LEAVE = {
	gone: (replaced: boolean) =>
		replaced ? { opacity: 0, scale: 1.06, filter: "blur(18px)", transition: { ...FOCUS, opacity: { duration: 0, delay: FADE * 0.8 } } } : { opacity: 0, transition: { duration: 0 } },
}

/** The video, one of those in lib/cover-videos.ts, put in here while it is needed */
function CoverVideo({ src, over, onSize, onMove, onFail }: { src: string; /** Another is shown, and it fades in over that */ over: boolean; onSize: () => void; onMove: () => void; onFail: () => void }) {
	const box = useRef<HTMLDivElement>(null)
	const [moving, setMoving] = useState(false)
	// Said when it is made: once it moves, it is the one that is shown
	const [fades] = useState(over)
	const fail = useEffectEvent(onFail)
	const size = useEffectEvent(onSize)
	const move = useEffectEvent(() => {
		setMoving(true)
		onMove()
	})

	useEffect(() => {
		if (!box.current) return
		// Safari's word for "mix with whatever else plays". The dashboard has no sound of its own
		const session = (navigator as { audioSession?: { type: string } }).audioSession
		if (session) session.type = "ambient"
		const video = takeVideo()
		video.className = "absolute left-0 top-0 max-w-none origin-top-left object-cover"
		box.current.append(video)
		const events = new AbortController()
		const on = (name: string, listener: () => void) => video.addEventListener(name, listener, { signal: events.signal })
		// One fetched ahead is held on to from the start, or it could be let go of just now
		let kept = isKept(src) ? keepVideo(src) : null
		const play = () => {
			if (!video.src || events.signal.aborted) return
			if (document.hidden) return video.pause()
			// Refused, such as in Low Power Mode: the normal cover stays
			video.play().catch((error: DOMException) => {
				if (events.signal.aborted) return
				if (error.name === "NotAllowedError") setRefused(true)
				else if (error.name !== "AbortError") fail()
			})
		}
		on("loadedmetadata", () => size())
		on("playing", () => video.src && move())
		on("error", () => video.src && fail())
		document.addEventListener("visibilitychange", play, { signal: events.signal })
		mayPlay(video).then(async may => {
			if (events.signal.aborted) return
			if (!may && !document.hidden) return setRefused(true)
			kept ??= keepVideo(src)
			try {
				const address = await kept.address
				if (events.signal.aborted) return
				video.src = address
				play()
			} catch {
				if (!events.signal.aborted) fail()
			}
		})
		return () => {
			events.abort()
			video.remove()
			giveBack(video)
			// Also of a download nobody waits for
			kept?.release()
		}
	}, [src])

	return <motion.div ref={box} initial={fades ? FAR : { opacity: 0 }} animate={moving ? NEAR : fades ? FAR : { opacity: 0 }} variants={LEAVE} exit="gone" transition={fades ? FOCUS : { duration: 0 }} className="absolute inset-0" />
}
