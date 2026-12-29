/** What a row is sorted by. Without one, it goes to the end, whichever way round */
export type SortValue = string | number | null | undefined

/** Something the rows of a table or list can be sorted by */
export interface SortBy<Row> {
	id: string
	label: string
	value: (row: Row) => SortValue
}

export interface Sorted {
	id: string
	/** 1 goes up (A to Z, small to large), -1 down */
	way: 1 | -1
}

// A dash stands for nothing in a cell
const isEmpty = (value: SortValue) => value === null || value === undefined || value === "" || value === "—"

/** Numbers and times start with the largest or latest, words with A */
export function firstWay<Row>(rows: Row[], { value }: SortBy<Row>): Sorted["way"] {
	return typeof rows.map(value).find(one => !isEmpty(one)) === "number" ? -1 : 1
}

/** The rows in order. Those that are equal stay as they were; the rows given are left alone */
export function sortRows<Row>(rows: Row[], { value }: SortBy<Row>, way: Sorted["way"], lang: string): Row[] {
	// "Build 9" before "Build 10"
	const words = new Intl.Collator(lang, { numeric: true, sensitivity: "base" })
	return rows
		.map(row => {
			const by = value(row)
			return { row, by: typeof by === "string" ? by.trim() : by }
		})
		.sort((a, b) => {
			if (isEmpty(a.by) || isEmpty(b.by)) return Number(isEmpty(a.by)) - Number(isEmpty(b.by))
			if (typeof a.by === "number" && typeof b.by === "number") return a.by === b.by ? 0 : a.by < b.by ? -way : way
			return way * words.compare(String(a.by), String(b.by))
		})
		.map(({ row }) => row)
}
