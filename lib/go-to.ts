import { useEffect, useEffectEvent } from "react"

/** Places in the dashboard that a toast can lead to */
export type Place = "account" | "tracks" | "scheduled"

const EVENT = "amhra:go-to"

/** Opens a place from anywhere, such as from a toast's button */
export function goTo(place: Place) {
	window.dispatchEvent(new CustomEvent<Place>(EVENT, { detail: place }))
}

/** For what holds those places: hears when one is to be opened */
export function useGoTo(open: (place: Place) => void) {
	const heard = useEffectEvent(open)
	useEffect(() => {
		const go = (event: Event) => heard((event as CustomEvent<Place>).detail)
		window.addEventListener(EVENT, go)
		return () => window.removeEventListener(EVENT, go)
	}, [])
}
