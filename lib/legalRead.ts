import { useSyncExternalStore } from "react"

/** The two documents someone must read before they can agree */
export type LegalDocName = "terms" | "privacy"

/**
 * Which documents this browser has read to the end, kept in localStorage.
 * Not tied to an account: it is asked for before signing in.
 */
const key = (doc: LegalDocName) => `amhra-read-${doc}`

/** Also remembered here, for browsers that block localStorage */
const readNow = new Set<LegalDocName>()
const listeners = new Set<() => void>()

function hasRead(doc: LegalDocName) {
	if (readNow.has(doc)) return true
	try {
		return localStorage.getItem(key(doc)) !== null
	} catch {
		return false
	}
}

export function markRead(doc: LegalDocName) {
	readNow.add(doc)
	try {
		localStorage.setItem(key(doc), new Date().toISOString())
	} catch {
		// Blocked or full: remembered until the page is reloaded
	}
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	// Read in another tab
	window.addEventListener("storage", listener)
	return () => {
		listeners.delete(listener)
		window.removeEventListener("storage", listener)
	}
}

/** Whether this browser has read `doc` to the end; false while rendering on the server */
export function useHasRead(doc: LegalDocName) {
	return useSyncExternalStore(
		subscribe,
		() => hasRead(doc),
		() => false,
	)
}

/** Where sign-in was heading when it sent someone off to read, for this tab */
const NEXT_KEY = "amhra-login-next"

export function rememberNext(next: string) {
	try {
		sessionStorage.setItem(NEXT_KEY, next)
	} catch {
		// Blocked: sign-in then goes to the dashboard
	}
}

/** `href` (the sign-in page) with that place put back */
export function withNext(href: string) {
	try {
		const next = sessionStorage.getItem(NEXT_KEY)
		if (next) return `${href}${href.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}`
	} catch {
		// Blocked: nothing was remembered
	}
	return href
}
