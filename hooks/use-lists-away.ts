import { useCallback, useEffect, useRef, useState } from "react"

/** The mouse stays this long (ms) beside the lists before they make room for the cover */
const STAY_MS = 2500
/** While one of these is there, someone is busy with it */
const OPEN = "[role=dialog], [data-radix-popper-content-wrapper], [aria-haspopup][aria-expanded=true], [data-look-editor]"
const TYPING = "input, textarea, select, [contenteditable=true]"

/**
 * Whether the lists beside the song (search, queue, radio picks...) are out of
 * view. Only while `can`.
 *
 * - By their button, until it is pressed again, or Escape.
 * - By themselves, while the mouse stays beside them, on the left half of `view`.
 *   Only `overCover`, as that side is empty only then. Back as the mouse goes to
 *   where they were, or on a key. The bars around are no reason for either.
 */
export function useListsAway(can: boolean, overCover: boolean) {
	const [wanted, setWanted] = useState(false)
	const [rested, setRested] = useState(false)
	const asked = wanted && can
	const away = asked || (rested && can && overCover)
	const view = useRef<HTMLElement>(null)
	/** What had the focus in the lists as they went by themselves */
	const place = useRef<HTMLElement>(null)
	const toggle = useCallback(() => {
		setWanted(!away)
		setRested(false)
	}, [away])

	useEffect(() => {
		if (!asked) return
		// One that closed a menu is not for this
		const key = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && setWanted(false)
		window.addEventListener("keydown", key)
		return () => {
			window.removeEventListener("keydown", key)
			// Such as another view, or a window that got too narrow
			setWanted(false)
		}
	}, [asked])

	useEffect(() => {
		if (!can || !overCover || asked) return
		const events = new AbortController()
		const { signal } = events
		let timer: ReturnType<typeof setTimeout> | undefined
		const wait = () => {
			clearTimeout(timer)
			timer = undefined
		}
		const back = () => {
			wait()
			setRested(false)
		}
		const rest = () => {
			// Not under the hands of someone who types or has a menu open: later, if the mouse is still there
			if (document.querySelector(OPEN) || document.activeElement?.matches(TYPING)) timer = setTimeout(rest, STAY_MS)
			else {
				const at = document.activeElement
				place.current = at instanceof HTMLElement && at.closest("[data-song-lists]") ? at : null
				setRested(true)
			}
		}
		window.addEventListener(
			"pointermove",
			({ pointerType, buttons, clientX, clientY, target }) => {
				const box = view.current?.getBoundingClientRect()
				if (pointerType !== "mouse" || !box) return
				const inside = clientX > box.left && clientX < box.right && clientY > box.top && clientY < box.bottom
				if (inside && clientX > box.left + box.width / 2) back()
				// Something is held, or the mouse is on what can be pressed: that is no empty place
				else if (!inside || buttons || (target instanceof Element && target.closest("a, button, input, [role=slider]"))) wait()
				else timer ??= setTimeout(rest, STAY_MS)
			},
			{ signal, passive: true },
		)
		// Not the key that presses their button: that one shows them itself
		const key = ({ key, target }: KeyboardEvent) => {
			if (!((key === "Enter" || key === " ") && target instanceof Element && target.closest("[data-lists-button]"))) back()
		}
		window.addEventListener("keydown", key, { signal })
		window.addEventListener("blur", wait, { signal })
		document.documentElement.addEventListener("pointerleave", wait, { signal })
		return () => {
			events.abort()
			back()
		}
	}, [can, overCover, asked])

	// Out of view they lose the focus, so whoever goes on with the keyboard gets their place back
	useEffect(() => {
		if (rested) return
		if (document.activeElement === document.body) place.current?.focus({ preventScroll: true })
		place.current = null
	}, [rested])

	return { away, toggle, view }
}
