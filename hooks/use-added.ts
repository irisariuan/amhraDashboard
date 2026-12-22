"use client"
import { useState } from "react"

/**
 * Finds the row that was just added, for a table to show its page. Call
 * `showAdded` once it is saved and in the list, from the function that began
 * before: it still holds the IDs from then, and `added` is the first that is
 * not among them.
 */
export function useAdded(ids: string[]) {
	const [before, setBefore] = useState<string[] | null>(null)
	const [added, setAdded] = useState<string>()
	// Looked up only once: a later row may be somebody else's
	if (before) {
		setBefore(null)
		setAdded(ids.find(id => !before.includes(id)))
	}
	return { added, showAdded: () => setBefore(ids) }
}
