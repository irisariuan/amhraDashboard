"use client"
import { AnimatePresence, animate, cancelFrame, frame as frames, motion, useIsPresent, useMotionValue, useReducedMotion } from "framer-motion"
import { type RefObject, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react"
import { coversOf, coverShown, useCoverChoice } from "@/lib/cover-choice"
import { BUT_NEAR_CURSOR, followLight } from "@/lib/cursor-light"
import { setCoverFrame } from "@/lib/cover-frame"
import { albumCoversOf, movingCoversOf, turnCover, useTurned } from "@/lib/cover-turn"
import { giveBack, mayPlay, setRefused, takeVideo, unlockVideos, useRefused } from "@/lib/cover-videos"
import type { MovingCover as MovingCoverOf } from "@/lib/api/types"
import { isKept, keepVideo } from "@/lib/kept-videos"
import { isAboutOpen, openAbout } from "@/lib/song-about"
import { useRipples } from "@/lib/ripple-choice"
import { watchPointer } from "@/lib/pointer-place"
import { getRipple, type Spot, Water } from "@/lib/ripple"
import { usePlayer } from "@/hooks/use-player"
import { useSmallScreen } from "@/hooks/use-small-screen"
import { waitingFor } from "./waiting"

/** What the page has to know: it fills the screen or is on its way there, is on its way back into the small cover, or is not there */
export type CoverState = "open" | "closing" | null

/** Through the dashboard's server, so Apple never sees the viewer */
const addressOf = (path: string) => `/api/cover/moving?src=${encodeURIComponent(path)}`

/** Between the small cover and the whole screen, still once nothing of it can be seen to move; also how the words beside the cover move over */
export const COVER_SPRING = { type: "spring", visualDuration: 0.65, bounce: 0.12 } as const

/** A device that takes longer than this for each of so many frames goes without the ripples */
const SLOW_MS = 70
const SLOW_FRAMES = 24

/** How long the last song's cover waits for the next song */
const BETWEEN_MS = 4000

/** A cover that is larger than the screen leans to the cursor: this much of what is cut off there comes into view */
const LEAN = 0.5
const LEAN_SPRING = { type: "spring", stiffness: 55, damping: 15, restDelta: 1e-3 } as const
/** A finger pulls it along like a rubber band: at first by this much of its way, then less and less, and never past the cover's edge */
const PULL = 0.55
const LET_GO = { type: "spring", stiffness: 170, damping: 24, restDelta: 1e-3 } as const
const stretch = (way: number, most: number) => (most < 1 ? 0 : Math.sign(way) * (1 - 1 / ((Math.abs(way) * PULL) / most + 1)))
/** How far a finger has gone for that */
const wayTo = (share: number, most: number) => ((Math.sign(share) * most) / PULL) * (1 / (1 - Math.min(Math.abs(share), 0.99)) - 1)

const mix = (from: number, to: number, share: number) => from + (to - from) * share

/** The part of the layer that shows: the small cover's place at 0, everything at 1 */
function spotAt(layer: HTMLElement, square: DOMRect | null, share: number, lean: Spot["lean"]): Spot {
	const width = layer.clientWidth
	const height = layer.clientHeight
	// With no small cover to grow out of, from the middle
	const from = square ?? new DOMRect(width / 4, height / 4, width / 2, height / 2)
	const open = Math.min(Math.max(share, 0), 1)
	return { lean: { x: lean.x * open, y: lean.y * open }, left: mix(from.left, 0, share), top: mix(from.top, 0, share), width: Math.max(mix(from.width, width, share), 0), height: Math.max(mix(from.height, height, share), 0) }
}

/** Lays the layer's videos and pictures over that part */
function place(layer: HTMLElement, square: DOMRect | null, radius: number, share: number, lean: Spot["lean"]) {
	const width = layer.clientWidth
	const height = layer.clientHeight
	const { left, top, width: w, height: h, lean: to } = spotAt(layer, square, share, lean)
	layer.style.clipPath = share === 1 ? "" : `inset(${top}px ${width - left - w}px ${height - top - h}px ${left}px round ${Math.max(mix(radius, 0, share), 0)}px)`
	for (const el of layer.querySelectorAll<HTMLVideoElement | HTMLImageElement>("video, img")) {
		const ratio = (el instanceof HTMLVideoElement ? el.videoWidth / el.videoHeight : el.naturalWidth / el.naturalHeight) || 1
		// As large as it is at the end, and scaled from there, which costs no layout on the way
		const full = Math.max(height, width / ratio)
		el.style.width = `${full * ratio}px`
		el.style.height = `${full}px`
		const scale = Math.max(h, w / ratio) / full
		// What is cut off on each side is half of what is too much
		const [x, y] = [((w - full * ratio * scale) / 2) * (1 + to.x), ((h - full * scale) / 2) * (1 + to.y)]
		el.style.transform = `translate(${left + x}px, ${top + y}px) scale(${scale})`
	}
}

/** A video as it looks just now, on its way in or out too, see FAR and LEAVE. What the browser moves by itself is not in its own style */
function lookOf(video: HTMLVideoElement) {
	const { opacity, transform } = video.parentElement ? getComputedStyle(video.parentElement) : { opacity: 1, transform: "none" }
	return { source: video, opacity: Number(opacity), scale: new DOMMatrix(transform).a }
}

/** Two taps within this time (ms) and distance (px) are a double tap */
const DOUBLE_MS = 280
const DOUBLE_PX = 40

/** What lies over the cover in the player and is clicked for itself */
const THINGS = "a, button, input, select, textarea, label, h2, p, li, span, img, [role=slider], .bg-panel, .bg-ink\\/5"

/** Whether a click there is one on the cover */
function isBare(target: EventTarget | null, main: HTMLElement) {
	if (!(target instanceof Element) || [...target.childNodes].some(node => node instanceof Text && node.data.trim())) return false
	const thing = target.closest(THINGS)
	return !thing || !main.contains(thing)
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
	const info = wanted && data?.song && !waitingFor(data) ? data.songInfo : null
	const movingCovers = movingCoversOf(info)
	const turned = useTurned(info, "full", movingCovers)
	const fitting = (from: MovingCoverOf | null | undefined) => (phone ? (from?.tall ?? from?.square) : (from?.square ?? from?.tall))
	// The usual one instead of another edition's that cannot be played
	const path = fitting(turned) !== failed ? fitting(turned) : fitting(movingCovers[0])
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

	// A click on it goes to the next one, if the album has more. A double tap opens what is known of the song
	const turns = open && movingCovers.length > 1
	const turn = useEffectEvent(() => info && turns && turnCover(info, "full"))
	useEffect(() => {
		// The view alone: the page's own <main> has the sidebar and the playback bar in it too
		const main = open && document.querySelector<HTMLElement>("main[data-view]")
		if (!main) return
		const events = new AbortController()
		let down = { x: 0, y: 0, at: 0, touch: false, closes: false }
		/** A tap that may still become a double one */
		let first: { x: number; y: number; at: number; timer: ReturnType<typeof setTimeout> } | null = null
		const near = (tap: { x: number; y: number }) => Math.hypot(down.x - tap.x, down.y - tap.y) < DOUBLE_PX
		/** It was only one */
		const single = () => {
			if (!first) return
			clearTimeout(first.timer)
			first = null
			turn()
		}
		const { signal } = events
		// Else phones zoom in on a double tap
		main.style.touchAction = "manipulation"
		main.addEventListener(
			"pointerdown",
			({ target, clientX, clientY, pointerType, timeStamp }) => {
				down = { x: clientX, y: clientY, at: timeStamp, touch: pointerType === "touch", closes: isAboutOpen() }
				if (!first) return
				// Already as the finger comes down, as a busy phone may be late with the click
				if (near(first) && isBare(target, main)) clearTimeout(first.timer)
				else single()
			},
			{ signal },
		)
		// It scrolls instead
		main.addEventListener("pointercancel", single, { signal })
		main.addEventListener("pointermove", ({ target }) => void (main.style.cursor = turns && isBare(target, main) ? "pointer" : ""), { signal })
		main.addEventListener(
			"click",
			({ target, clientX, clientY }) => {
				// Not a drag, such as to select words
				if (Math.hypot(clientX - down.x, clientY - down.y) >= 8 || !isBare(target, main)) return
				if (!down.touch) return void turn()
				// It only closes what a double tap opened
				if (down.closes) return
				const double = first && down.at - first.at < DOUBLE_MS && near(first)
				if (double) {
					first = null
					openAbout(true)
					return
				}
				single()
				first = { x: down.x, y: down.y, at: down.at, timer: setTimeout(single, DOUBLE_MS) }
			},
			{ signal },
		)
		return () => {
			events.abort()
			if (first) clearTimeout(first.timer)
			main.style.cursor = main.style.touchAction = ""
		}
	}, [open, turns])

	// The one that a click goes to is fetched ahead too, or it would come only seconds later
	const following = turns && turned ? fitting(movingCovers[(movingCovers.indexOf(turned) + 1) % movingCovers.length]) : null
	useEffect(() => {
		if (following) return keepVideo(addressOf(following)).release
	}, [following])

	// The next song's covers are fetched ahead, once this one's is there
	const next = data?.nextSongInfo
	const nextTurned = useTurned(next, "full", movingCoversOf(next))
	const nextStill = useTurned(next, "album", albumCoversOf(next))
	const nextShown = coverShown(choice, coversOf(next, still))
	const nextPath = nextShown === "full" && !refused && (!src || open) ? fitting(nextTurned) : null
	const nextCover = nextShown === "original" ? null : nextStill
	useEffect(() => {
		if (nextPath) return keepVideo(addressOf(nextPath)).release
	}, [nextPath])
	useEffect(() => {
		if (nextCover) new Image().src = nextCover
	}, [nextCover])

	// Counts what has got its size since, to be laid out
	const [sized, setSized] = useState(0)
	const layer = useRef<HTMLDivElement>(null)
	const picture = useRef<HTMLImageElement>(null)
	const scrim = useRef<HTMLDivElement>(null)
	/** 0 is the small cover, 1 the whole screen */
	const share = useMotionValue(shown ? 1 : 0)
	const leanX = useMotionValue(0)
	const leanY = useMotionValue(0)
	const leanNow = () => ({ x: leanX.get(), y: leanY.get() })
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
		place(layer.current, square.current?.rect ?? null, square.current?.radius ?? 0, at, leanNow())
	})

	const tell = useEffectEvent(onState)
	const gone = useEffectEvent(() => setShown(null))
	// Before the page is painted, and before the small cover gives up its place
	useLayoutEffect(() => {
		draw()
		tell(open ? "open" : shown ? "closing" : null)
	}, [open, shown, sized])
	useEffect(
		() => () => {
			tell(null)
			setCoverFrame(null)
		},
		[],
	)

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

	const there = !!shown
	useEffect(() => {
		if (!there) return
		// Once a frame, for both
		const redraw = () => draw()
		const lean = () => frames.render(redraw)
		const stops = [leanX.on("change", lean), leanY.on("change", lean)]
		const leanTo = (x: number, y: number, how: typeof LEAN_SPRING | typeof LET_GO) => {
			animate(leanX, x, how)
			animate(leanY, y, how)
		}
		/** Where the finger would have come down if the cover had been in its middle, and how much of that is cut off on each side */
		let pull: { x: number; y: number; mostX: number; mostY: number } | null = null
		let finger = false
		const unwatch = watchPointer(place => {
			// Fingers pull it, see below. Here one is only let go of whose part of the page went away under it
			if (place?.finger) return void (finger = true)
			const lifted = finger && !place
			finger = false
			if (lifted) {
				if (pull) leanTo(0, 0, LET_GO)
				pull = null
				return
			}
			const box = layer.current?.getBoundingClientRect()
			const to = (at: number, size: number) => Math.min(Math.max((at / size) * 2 - 1, -1), 1) * LEAN
			if (!place || !box) leanTo(0, 0, LEAN_SPRING)
			else leanTo(to(place.x - box.left, box.width), to(place.y - box.top, box.height), LEAN_SPRING)
		})
		const touches = new AbortController()
		const on = { passive: true, signal: touches.signal }
		window.addEventListener(
			"touchstart",
			({ touches: [{ clientX, clientY }] }) => {
				const video = layer.current?.querySelector("video")
				if (!layer.current || !video?.videoWidth) return
				const { clientWidth: width, clientHeight: height } = layer.current
				const ratio = video.videoWidth / video.videoHeight
				const full = Math.max(height, width / ratio)
				const [mostX, mostY] = [(full * ratio - width) / 2, (full - height) / 2]
				// Caught on its way back it goes on from there
				leanX.stop()
				leanY.stop()
				pull = { x: clientX + wayTo(leanX.get(), mostX), y: clientY + wayTo(leanY.get(), mostY), mostX, mostY }
			},
			on,
		)
		window.addEventListener(
			"touchmove",
			({ touches: [{ clientX, clientY }] }) => {
				if (!pull) return
				// It goes along with the finger, so what comes into view is on the other side
				leanX.set(stretch(pull.x - clientX, pull.mostX))
				leanY.set(stretch(pull.y - clientY, pull.mostY))
			},
			on,
		)
		for (const end of ["touchend", "touchcancel"] as const)
			window.addEventListener(
				end,
				event => {
					if (event.touches.length) return
					pull = null
					leanTo(0, 0, LET_GO)
				},
				on,
			)
		return () => {
			unwatch()
			touches.abort()
			leanX.stop()
			leanY.stop()
			for (const stop of stops) stop()
			cancelFrame(redraw)
			leanX.jump(0)
			leanY.jump(0)
		}
	}, [there, leanX, leanY])

	const ripples = useRipples() && !!shown
	// The cursor or a finger stirs it like water: as much as it is fast, and then it settles.
	// A canvas over the video, only while there is something to see
	const dry = useEffectEvent((canvas: HTMLCanvasElement) => {
		canvas.remove()
		layer.current?.removeAttribute("data-covered")
	})
	const rippled = useEffectEvent((canvas: HTMLCanvasElement, water: Water) => {
		if (!layer.current) return false
		const videos = [...layer.current.querySelectorAll("video")].filter(video => video.readyState >= 2)
		const over = picture.current
		const opacity = Number(over?.style.opacity || 0)
		let above = over && opacity > 0 ? { source: over as HTMLImageElement | HTMLVideoElement, opacity, scale: 1 } : null
		if (above && !(over?.complete && over.naturalWidth)) return false
		if (videos.length === 2) {
			// The next cover comes in through the waves
			if (above) return false
			above = lookOf(videos[1])
		} else if (videos.length !== 1) return false
		const { clientWidth, clientHeight } = layer.current
		if (!getRipple()?.draw(clientWidth, clientHeight, spotAt(layer.current, square.current?.rect ?? null, share.get(), leanNow()), { ...lookOf(videos[0]), opacity: 1 }, above, water)) return false
		canvas.style.opacity = String(water.strength)
		if (!canvas.isConnected) scrim.current?.before(canvas)
		// Nothing of the videos under it is seen then, so blurring them as they change would be for nothing
		layer.current.toggleAttribute("data-covered", water.strength === 1)
		return true
	})
	useEffect(() => {
		if (!ripples) return
		const canvas = getRipple()?.canvas
		if (!canvas) return
		canvas.className = "absolute inset-0 h-full w-full"
		const water = new Water()
		let slow = 0
		let last = 0
		let running = false
		let seen = 0
		const stop = () => {
			running = false
			cancelFrame(step)
			dry(canvas)
		}
		const step = ({ timestamp }: { timestamp: number }) => {
			const delta = Math.max(timestamp - last, 1)
			last = timestamp
			slow = delta > SLOW_MS ? slow + 1 : 0
			if (slow >= SLOW_FRAMES) {
				stop()
				events.abort()
			} else if (!water.flow(delta)) stop()
			else if (!rippled(canvas, water)) dry(canvas)
		}
		const events = new AbortController()
		const on = { passive: true, signal: events.signal }
		const start = () => {
			if (running) return
			running = true
			slow = 0
			last = performance.now()
			// After the cover is laid out, in the same frame
			frames.postRender(step, true)
		}
		const stir = ({ clientX, clientY }: MouseEvent | Touch, at: number, down = false) => {
			if (!layer.current) return
			const box = layer.current.getBoundingClientRect()
			const [x, y] = [clientX - box.left, clientY - box.top]
			// Back after a while: it did not come from where it was
			const back = at - seen > 100
			seen = at
			water.fit(layer.current.clientWidth, layer.current.clientHeight)
			if (down || back) water.enter(x, y)
			if (down) water.drop(x, y)
			else if (back) return
			else water.follow(x, y)
			start()
		}
		window.addEventListener("pointermove", event => event.pointerType !== "touch" && stir(event, event.timeStamp), on)
		window.addEventListener("pointerdown", event => event.pointerType !== "touch" && event.button === 0 && stir(event, event.timeStamp, true), on)
		// Of a finger that scrolls the page there are no pointer events, but these. The first finger alone
		window.addEventListener("touchstart", event => event.touches.length === 1 && stir(event.touches[0], event.timeStamp, true), on)
		window.addEventListener("touchmove", event => event.touches.length === 1 && stir(event.touches[0], event.timeStamp), on)
		return () => {
			events.abort()
			stop()
		}
	}, [ripples])

	// Brighter and more vivid near the cursor, as all that is colourful here
	useEffect(() => {
		if (shown && layer.current) return followLight(layer.current)
	}, [shown])

	return (
		// As high as the screen without the browser's bars, so it is behind them too
		<div ref={layer} aria-hidden className="pointer-events-none fixed inset-x-0 top-0 h-lvh overflow-hidden data-covered:*:filter-none!">
			<AnimatePresence custom={!!shown}>
				{[...new Set([shown, src])].map(
					path =>
						path && (
							<CoverVideo
								key={path}
								src={addressOf(path)}
								over={!!shown && path !== shown}
								onSize={() => setSized(count => count + 1)}
								onMove={video => {
									setShown(path)
									setCoverFrame(path, video)
								}}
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
					{/* A little of the page's own colour over it, for the words on top to stay readable in both themes. On wide screens more and more towards the lists; else those bring their own (song-dashboard.tsx) */}
					<div ref={scrim} style={BUT_NEAR_CURSOR} className="absolute inset-0 bg-page/20">
						<div className="absolute inset-0 bg-linear-to-b from-page/20 via-transparent via-30% to-page/25 lg:bg-linear-to-r lg:from-transparent lg:from-30% lg:via-veil/55 lg:via-60% lg:to-veil/80 in-[.light]:lg:via-veil/15 in-[.light]:lg:to-veil/40 transition-opacity duration-500 in-data-lists-away:opacity-0" />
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
function CoverVideo({ src, over, onSize, onMove, onFail }: { src: string; /** Another is shown, and it fades in over that */ over: boolean; onSize: () => void; onMove: (video: HTMLVideoElement) => void; onFail: () => void }) {
	const box = useRef<HTMLDivElement>(null)
	const [moving, setMoving] = useState(false)
	// Said when it is made: once it moves, it is the one that is shown
	const [fades] = useState(over)
	const fail = useEffectEvent(onFail)
	const size = useEffectEvent(onSize)
	// While it goes, it still plays, and may start over: that does not make it the one that is shown
	const present = useIsPresent()
	const move = useEffectEvent((video: HTMLVideoElement) => {
		setMoving(true)
		if (present) onMove(video)
	})
	// Wanted again before it was gone
	const back = useEffectEvent(() => {
		const video = box.current?.querySelector("video")
		if (video && moving) onMove(video)
	})
	useEffect(() => {
		if (present) back()
	}, [present])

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
		on("playing", () => video.src && move(video))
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
