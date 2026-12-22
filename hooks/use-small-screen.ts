"use client"
import { useSyncExternalStore } from "react"

const SMALL = "(max-width: 639px)"

function watch(changed: () => void) {
	const query = window.matchMedia(SMALL)
	query.addEventListener("change", changed)
	return () => query.removeEventListener("change", changed)
}

/** Whether the screen is as narrow as a phone's: less than Tailwind's `sm` */
export function useSmallScreen() {
	return useSyncExternalStore(
		watch,
		() => window.matchMedia(SMALL).matches,
		() => false,
	)
}
