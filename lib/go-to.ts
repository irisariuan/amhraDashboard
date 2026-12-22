import { useEffect, useEffectEvent } from "react"

/** Places in the dashboard that a toast can lead to */
export type Place = "account" | "tracks" | "scheduled"

const EVENT = "amhra:go-to"
/** Waits this long (ms) for a page that still has to load */
const PATIENCE = 10_000

let wanted: { place: Place; since: number } | null = null

/** Opens a place from anywhere, such as from a toast's button */
export function goTo(place: Place) {
	wanted = { place, since: Date.now() }
	window.dispatchEvent(new Event(EVENT))
}

/**
 * For what holds those places: hears when one is to be opened, also if that was
 * just before it appeared. `open` returns whether it got there
 */
export function useGoTo(open: (place: Place) => boolean) {
	const heard = useEffectEvent(() => {
		if (wanted && Date.now() - wanted.since < PATIENCE && open(wanted.place)) wanted = null
	})
	useEffect(() => {
		const go = () => heard()
		go()
		window.addEventListener(EVENT, go)
		return () => window.removeEventListener(EVENT, go)
	}, [])
}
