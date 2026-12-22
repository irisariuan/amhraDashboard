import { useSyncExternalStore } from "react"

const PHONE = "(max-width: 639px) and (pointer: coarse)"

function subscribe(changed: () => void) {
	const media = window.matchMedia(PHONE)
	media.addEventListener("change", changed)
	return () => media.removeEventListener("change", changed)
}

/** Whether this is a small screen used with a finger */
export function usePhone() {
	return useSyncExternalStore(
		subscribe,
		() => window.matchMedia(PHONE).matches,
		() => false,
	)
}
