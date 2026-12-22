import { isValidElement, type ReactNode } from "react"

// Props with words that a part shows, or says when it is pointed at
const SAID = ["title", "name", "label", "alt", "aria-label"] as const

/**
 * The words in what a row shows, to search through. Reads what is handed to a
 * part, not what the part itself makes of it.
 */
export function wordsOf(node: ReactNode): string {
	if (typeof node === "string" || typeof node === "number") return String(node)
	if (Array.isArray(node)) return node.map(wordsOf).filter(Boolean).join(" ")
	if (!isValidElement<Record<string, unknown>>(node)) return ""
	const { props } = node
	// A button is for doing something, its words are the same in every row
	if (node.type === "button" || "onClick" in props) return ""
	const said = SAID.map((key) => props[key]).filter((words): words is string => typeof words === "string")
	return [...said, wordsOf(props.children as ReactNode)].filter(Boolean).join(" ")
}

/** The words in a row's own data, for one drawn by a part of its own. Links and ids are not words */
export function wordsIn(data: unknown): string {
	if (typeof data === "number") return String(data)
	if (typeof data === "string") return /^https?:|^[\w-]*\d[\w-]{15,}$/.test(data) ? "" : data
	if (!data || typeof data !== "object") return ""
	return Object.values(data).map(wordsIn).filter(Boolean).join(" ")
}
