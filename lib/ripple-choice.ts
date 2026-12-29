import { useSyncExternalStore } from "react"

/** Whether this browser wants ripples on the full-screen cover, kept in localStorage. On unless turned off */
const KEY = "amhra-ripples"
/** Also remembered here, for browsers that block localStorage */
let picked: boolean | null = null
const listeners = new Set<() => void>()

function wanted() {
	if (picked !== null) return picked
	try {
		return localStorage.getItem(KEY) !== "off"
	} catch {
		return true
	}
}

export function chooseRipples(on: boolean) {
	picked = on
	try {
		localStorage.setItem(KEY, on ? "on" : "off")
	} catch {
		// Blocked or full: remembered until the page is reloaded
	}
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	// Chosen in another tab
	const elsewhere = (event: StorageEvent) => {
		if (event.key !== KEY && event.key !== null) return
		picked = null
		listener()
	}
	listeners.add(listener)
	window.addEventListener("storage", elsewhere)
	return () => {
		listeners.delete(listener)
		window.removeEventListener("storage", elsewhere)
	}
}

export const useRipples = () => useSyncExternalStore(subscribe, wanted, () => true)
