import { useCallback, useEffect, useRef, useState } from "react"

/** The cursor and what is only for it go this long (ms) after it last moved */
const IDLE_MS = 3000

/**
 * The song alone, with everything around it hidden but the controls: whether it
 * is, a way in and out, and whether nobody has moved for a while. Escape leaves
 * it too. Only while `can`.
 */
export function useSongAlone(can: boolean) {
	const [wanted, setWanted] = useState(false)
	const [idle, setIdle] = useState(false)
	const on = wanted && can

	const enter = useCallback(() => setWanted(true), [])
	const leave = useCallback(() => setWanted(false), [])
	// The button that was pressed goes away, so the focus goes on to the one that takes its place
	const way = useRef<HTMLButtonElement>(null)
	const exit = useRef<HTMLButtonElement>(null)
	useEffect(() => {
		if (!on) return
		const from = way.current
		if (document.activeElement === document.body || document.activeElement === from) exit.current?.focus({ preventScroll: true })
		return () => {
			if (document.activeElement === document.body) from?.focus({ preventScroll: true })
		}
	}, [on])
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
		// One that closed a menu is not for this
		window.addEventListener("keydown", event => event.key === "Escape" && !event.defaultPrevented && leave(), { signal })
		return () => {
			events.abort()
			clearTimeout(timer)
			setIdle(false)
		}
	}, [on, leave])

	return { on, idle: on && idle, enter, leave, way, exit }
}
