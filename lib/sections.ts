/** A part of a list, table or menu with a heading of its own */
export interface Section {
	key: string
	title: string
}

export interface Part<Item> {
	/** None for those that stand before the first heading */
	section?: Section
	items: Item[]
}

/** The items by section, in the order in which each comes up. Those without one are first */
export function bySection<Item>(items: Item[], sectionOf: (item: Item) => Section | undefined): Part<Item>[] {
	const parts = new Map<string | undefined, Part<Item>>([[undefined, { items: [] }]])
	for (const item of items) {
		const section = sectionOf(item)
		const part = parts.get(section?.key)
		if (part) part.items.push(item)
		else parts.set(section?.key, { section, items: [item] })
	}
	return [...parts.values()].filter(part => part.items.length > 0)
}
