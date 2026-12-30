import { useSyncExternalStore } from "react"

/** Whether what is known of the playing song is open: its (i) opens it, and a double tap on the moving cover */
let open = false
const listeners = new Set<() => void>()

export const isAboutOpen = () => open

export function openAbout(now: boolean) {
	if (open === now) return
	open = now
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => void listeners.delete(listener)
}

export const useAboutOpen = () => useSyncExternalStore(subscribe, isAboutOpen, () => false)
