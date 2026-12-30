import { useCallback, useEffect, useRef, useState } from "react"

/** The cursor and what is only for it go this long (ms) after it last moved */
const IDLE_MS = 3000
/** The cursor stays this long (ms) beside the lists before everything makes room for the cover */
const STAY_MS = 2500
/** `view` goes on this far (px) below the sidebar and the playback bar */
const BELOW = { left: 64, bottom: 32 }
/** While one of these is there, someone is busy with it */
const OPEN = "[role=dialog], [data-radix-popper-content-wrapper], [aria-haspopup][aria-expanded=true]"
const TYPING = "input, textarea, select, [contenteditable=true]"

/**
 * The song alone, with what is around it hidden: whether it is, a way in and
 * out, and whether nobody has moved for a while. Only while `can`.
 *
 * - By its button, until Escape or the other button. The controls stay while
 *   someone moves.
 * - By itself (`resting`), while the mouse stays on the empty side of `view`, the
 *   left half, controls and all. Only `overCover`, as there is a side without
 *   anything only then. Back at once as the mouse leaves that side, or on a key.
 */
export function useSongAlone(can: boolean, overCover: boolean) {
	const [wanted, setWanted] = useState(false)
	const [rested, setRested] = useState(false)
	const [idle, setIdle] = useState(false)
	const asked = wanted && can
	const resting = rested && can && overCover && !asked
	const on = asked || resting

	const enter = useCallback(() => setWanted(true), [])
	const leave = useCallback(() => setWanted(false), [])
	// The button that was pressed goes away, so the focus goes on to the one that takes its place
	const way = useRef<HTMLButtonElement>(null)
	const exit = useRef<HTMLButtonElement>(null)
	const view = useRef<HTMLElement>(null)
	useEffect(() => {
		if (!asked) return
		const from = way.current
		if (document.activeElement === document.body || document.activeElement === from) exit.current?.focus({ preventScroll: true })
		return () => {
			if (document.activeElement === document.body) from?.focus({ preventScroll: true })
		}
	}, [asked])
	// Such as another view, or a window that got too narrow
	useEffect(() => {
		if (asked) return leave
	}, [asked, leave])

	useEffect(() => {
		if (!can || !overCover || asked) return
		const events = new AbortController()
		const { signal } = events
		let timer: ReturnType<typeof setTimeout> | undefined
		const back = () => {
			clearTimeout(timer)
			timer = undefined
			setRested(false)
		}
		const rest = () => {
			// Not under the hands of someone who types or has a menu open: later, if the mouse is still there
			if (document.querySelector(OPEN) || document.activeElement?.matches(TYPING)) timer = setTimeout(rest, STAY_MS)
			else setRested(true)
		}
		window.addEventListener(
			"pointermove",
			({ pointerType, buttons, clientX, clientY, target }) => {
				const box = view.current?.getBoundingClientRect()
				if (pointerType !== "mouse" || !box) return
				const beside = clientX > Math.max(box.left, 0) + BELOW.left && clientX < box.left + box.width / 2 && clientY > box.top && clientY < box.bottom - BELOW.bottom
				// What can be pressed there is no empty place, but no reason to come back either
				const busy = buttons !== 0 || (target instanceof Element && target.closest("a, button, input, [role=slider]"))
				if (!beside) back()
				else if (busy) {
					clearTimeout(timer)
					timer = undefined
				} else timer ??= setTimeout(rest, STAY_MS)
			},
			{ signal, passive: true },
		)
		window.addEventListener("keydown", back, { signal })
		window.addEventListener("blur", back, { signal })
		document.documentElement.addEventListener("pointerleave", back, { signal })
		return () => {
			events.abort()
			back()
		}
	}, [can, overCover, asked])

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

	return { on, asked, resting, idle: on && idle, enter, leave, way, exit, view }
}
