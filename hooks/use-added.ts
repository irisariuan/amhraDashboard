"use client"
import { useState } from "react"

/**
 * Finds the row that was just added, for a table to show its page. Call
 * `showAdded` once it is saved, from the function that began before: it
 * still holds the IDs from then, and `added` is the first that is not among them.
 */
export function useAdded(ids: string[]) {
	const [before, setBefore] = useState<string[] | null>(null)
	return {
		added: before ? ids.find(id => !before.includes(id)) : undefined,
		showAdded: () => setBefore(ids),
	}
}
