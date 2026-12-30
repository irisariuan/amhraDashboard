"use client"
import { useSyncExternalStore } from "react"

function fits(asked: string) {
	return {
		watch: (changed: () => void) => {
			const query = window.matchMedia(asked)
			query.addEventListener("change", changed)
			return () => query.removeEventListener("change", changed)
		},
		now: () => window.matchMedia(asked).matches,
	}
}
const SMALL = fits("(max-width: 639px)")
const WIDE = fits("(min-width: 1024px)")
const LOW = fits("(min-width: 640px) and (max-width: 1023.98px) and (max-height: 499.98px)")
const no = () => false

/** Whether the screen is as narrow as a phone's: less than Tailwind's `sm` */
export function useSmallScreen() {
	return useSyncExternalStore(SMALL.watch, SMALL.now, no)
}

/** Whether it is as wide as a computer's: at least Tailwind's `lg` */
export function useWideScreen() {
	return useSyncExternalStore(WIDE.watch, WIDE.now, no)
}

/** Whether it is that of a phone held sideways: `low` in app/globals.css */
export function useLowScreen() {
	return useSyncExternalStore(LOW.watch, LOW.now, no)
}
