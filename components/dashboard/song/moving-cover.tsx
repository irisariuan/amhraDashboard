"use client"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { usePlayer } from "@/hooks/use-player"
import { useSmallScreen } from "@/hooks/use-small-screen"

/** Browsers' own switch for people who pay for their data; not in Safari or Firefox */
const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true

/**
 * The playing song's moving album cover, behind the whole page. `onShow` hears
 * whether there is one to see: false until it moves, and when it cannot.
 */
export function MovingCover({ playerId, onShow }: { playerId: string; onShow: (shown: boolean) => void }) {
	const { data } = usePlayer(playerId)
	const still = useReducedMotion()
	const small = useSmallScreen()
	const [failed, setFailed] = useState<string | null>(null)
	const cover = data?.song ? data.songInfo?.movingCover : null
	const path = small ? (cover?.tall ?? cover?.square) : (cover?.square ?? cover?.tall)
	const src = path && !still && failed !== path && !savesData() ? path : null

	const show = useEffectEvent(onShow)
	useEffect(() => {
		if (!src) show(false)
	}, [src])
	useEffect(() => () => show(false), [])

	return (
		// As high as the screen without the browser's bars, so it is behind them too
		<div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 h-lvh overflow-hidden">
			<AnimatePresence>
				{src && (
					<CoverVideo
						key={src}
						src={`/api/cover/moving?src=${encodeURIComponent(src)}`}
						onMove={() => onShow(true)}
						onFail={() => {
							setFailed(src)
							onShow(false)
						}}
					/>
				)}
			</AnimatePresence>
		</div>
	)
}

/**
 * The video. It must never get in the way of one the person is watching, in
 * picture-in-picture or another app: it has no sound, says so before it loads,
 * and cannot be put in picture-in-picture or sent to a TV itself.
 */
function CoverVideo({ src, onMove, onFail }: { src: string; onMove: () => void; onFail: () => void }) {
	const ref = useRef<HTMLVideoElement>(null)
	const [moving, setMoving] = useState(false)
	const fail = useEffectEvent(onFail)

	useEffect(() => {
		const video = ref.current
		if (!video) return
		// Safari's word for "mix with whatever else plays". The dashboard has no sound of its own
		const session = (navigator as { audioSession?: { type: string } }).audioSession
		if (session) session.type = "ambient"
		// React sets only the property, but iPhones go by the attribute, and it has to be there first
		video.defaultMuted = true
		video.muted = true
		video.src = src
		const play = () => {
			if (document.hidden) return video.pause()
			// Refused, such as in Low Power Mode: the normal cover stays
			video.play().catch((error: DOMException) => {
				if (error.name !== "AbortError") fail()
			})
		}
		play()
		document.addEventListener("visibilitychange", play)
		return () => {
			document.removeEventListener("visibilitychange", play)
			// Let go of the download and the decoder at once
			video.pause()
			video.removeAttribute("src")
			video.load()
		}
	}, [src])

	return (
		<motion.div initial={{ opacity: 0 }} animate={{ opacity: moving ? 1 : 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }} className="absolute inset-0">
			<video
				ref={ref}
				muted
				loop
				playsInline
				disablePictureInPicture
				disableRemotePlayback
				preload="auto"
				tabIndex={-1}
				onPlaying={() => {
					setMoving(true)
					onMove()
				}}
				onError={onFail}
				className="h-full w-full object-cover"
			/>
			{/* The page's own colour over it, for the words on top to stay readable in both themes */}
			<div className="absolute inset-0 bg-page/60" />
			<div className="absolute inset-0 bg-linear-to-b from-page/50 via-transparent to-page/70 lg:bg-linear-to-r lg:from-transparent lg:via-page/10 lg:to-page/50" />
		</motion.div>
	)
}
