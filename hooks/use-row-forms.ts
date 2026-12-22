"use client"
import { useState } from "react"

/** What was typed in one row's form, by field */
export type Draft = Map<string, unknown>

/**
 * Which rows of a table are being edited. Each keeps what was typed in its
 * form here, as the form itself is gone while its row is on another page.
 */
export function useRowForms() {
	const [open, setOpen] = useState<ReadonlyMap<string, Draft>>(new Map())
	return {
		draftOf: (id: string) => open.get(id),
		edit: (id: string) => setOpen(now => new Map(now).set(id, new Map())),
		/** Only that row's: another may have been opened while it was saved */
		close: (id: string) =>
			setOpen(now => {
				const next = new Map(now)
				next.delete(id)
				return next
			}),
	}
}

/** `useState` for a field of a row's form, kept in its draft too */
export function useDraft<Value>(draft: Draft | undefined, field: string, initial: Value) {
	const [value, setValue] = useState(() => (draft?.has(field) ? (draft.get(field) as Value) : initial))
	const change = (next: Value) => {
		draft?.set(field, next)
		setValue(next)
	}
	return [value, change] as const
}
