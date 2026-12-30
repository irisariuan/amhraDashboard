import { useCallback, useEffect, useState } from "react"

/** The cursor and what is only for it go this long (ms) after it last moved */
const IDLE_MS = 3000

/**
 * The player alone on the whole screen: whether it is, a way in and out, and
 * whether nobody has moved for a while. Also in the browser's own full screen,
 * where it allows that; it is left with that, or with Escape. Only while `can`.
 */
export function useWholeScreen(can: boolean) {
	const [wanted, setWanted] = useState(false)
	const [idle, setIdle] = useState(false)
	const on = wanted && can

	const enter = useCallback(() => {
		setWanted(true)
		// Refused or not there: then it fills the window alone
		document.documentElement.requestFullscreen?.().catch(() => {})
	}, [])
	const leave = useCallback(() => {
		setWanted(false)
		if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
	}, [])
	// Such as another view, or a window that got too narrow
	useEffect(() => {
		if (on) return leave
	}, [on, leave])

	useEffect(() => {
		if (!on) return
		const events = new AbortController()
		const { signal } = events
		let timer: ReturnType<typeof setTimeout>
		const move = () => {
			setIdle(false)
			clearTimeout(timer)
			timer = setTimeout(() => setIdle(true), IDLE_MS)
		}
		move()
		for (const name of ["pointermove", "pointerdown", "keydown", "focusin"]) window.addEventListener(name, move, { signal, passive: true })
		document.addEventListener("fullscreenchange", () => !document.fullscreenElement && leave(), { signal })
		// The browser takes its own Escape for itself; one that closed a menu is not for this
		window.addEventListener("keydown", event => event.key === "Escape" && !event.defaultPrevented && leave(), { signal })
		return () => {
			events.abort()
			clearTimeout(timer)
			setIdle(false)
		}
	}, [on, leave])

	return { on, idle: on && idle, enter, leave }
}
