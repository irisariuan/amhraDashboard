"use client"
import { useEffect, useMemo, useRef, useState } from "react"
import type { MoreRows, TableFilter } from "@/components/ui/data-table"

/** While somebody types, a search waits this long (ms) for the next letter */
const TYPING = 250

const keyOf = (filter: TableFilter) => JSON.stringify([filter.text, Object.entries(filter.picked).sort()])
const NONE = keyOf({ text: "", picked: {} })
const NOTHING: never[] = []

/**
 * Rows that come a part at a time, for `DataTable`'s `more`. `next` says where
 * the rows so far end, null once these are all. Without a search, what `load`
 * brings is handed to `add`, to go after the others. What a search finds
 * beyond them is only kept for that search, and only as long as they end where
 * they did: rows may be cut off or replaced while a search is open. Where `share` can tell how far
 * into them a place is, a progress bar shows it.
 */
export function useMoreRows<Row, Place>({
	next,
	load,
	add,
	share,
	current,
}: {
	next: Place | null
	load: (from: Place, filter: TableFilter, signal: AbortSignal) => Promise<{ rows: Row[]; next: Place | null }>
	/** `from` is where they were asked from. If the rows end elsewhere by now, leave these out */
	add: (rows: Row[], next: Place | null, from: Place) => void
	share?: (place: Place) => number | undefined
	/** A found row as it is by now, or the same one. A new function once some have changed */
	current?: (row: Row) => Row
}): MoreRows<Row> {
	const [found, setFound] = useState<{ key: string; start: Place; rows: Row[]; next: Place | null } | null>(null)
	const [asked, setAsked] = useState<{ key: string; failed: boolean } | null>(null)
	const asking = useRef<AbortController>(undefined)
	useEffect(() => () => asking.current?.abort(), [])

	const rows = useMemo(() => (current ? found?.rows.map(current) : found?.rows), [found, current])
	const foundFor = (key: string) => (key !== NONE && found?.key === key && found.start === next ? found : null)
	const placeOf = (key: string) => {
		const mine = foundFor(key)
		return mine ? mine.next : next
	}

	async function ask(filter: TableFilter) {
		const key = keyOf(filter)
		const from = placeOf(key)
		if (from === null || next === null) return
		const before = foundFor(key)
		asking.current?.abort()
		const { signal } = (asking.current = new AbortController())
		setAsked({ key, failed: false })
		try {
			if (key !== NONE && !before) await new Promise(done => setTimeout(done, TYPING))
			if (signal.aborted) return
			const got = await load(from, filter, signal)
			if (signal.aborted) return
			if (key === NONE) add(got.rows, got.next, from)
			else setFound({ key, start: next, rows: before ? [...before.rows, ...got.rows] : got.rows, next: got.next })
			setAsked(null)
		} catch {
			if (!signal.aborted) setAsked({ key, failed: true })
		}
	}

	return {
		state(filter) {
			const key = keyOf(filter)
			if (asked?.key === key) return asked.failed ? "failed" : "loading"
			return placeOf(key) === null ? "all" : "more"
		},
		found(filter) {
			return (foundFor(keyOf(filter)) && rows) ?? NOTHING
		},
		share(filter) {
			const place = placeOf(keyOf(filter))
			return place === null ? 1 : share?.(place)
		},
		load: filter => void ask(filter),
	}
}
