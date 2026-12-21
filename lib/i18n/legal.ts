import type { Lang } from "./config"

/**
 * The shape of the Terms of Service and the Privacy Policy, in each language.
 * A block is a paragraph, a bulleted list, or a table (cards on a phone). Text may hold `[words](/path)`
 * links and `code`, and `{operator}` and `{contact}`, which the page fills in.
 */
export type LegalBlock = string | { list: string[] } | { table: { head: string[]; rows: string[][] } }

export interface LegalDoc {
	title: string
	intro?: string
	/** The short version: a few [title, text] cards under the title */
	highlights?: [title: string, text: string][]
	sections: [heading: string, blocks: LegalBlock[]][]
	closing?: string
	/** Shown for `{operator}` and `{contact}` when the owner has not set them */
	fallback: { operator: string; contact: string }
}

/** When either document last changed; shown at the top of both */
export const LEGAL_UPDATED = "2026-12-21"

/**
 * Who runs this Amhra and how to reach them, from the dashboard's
 * environment: AMHRA_LEGAL_OPERATOR (a name) and AMHRA_LEGAL_CONTACT (an
 * email address or other way to reach them). Read at request time.
 */
export function legalVars(doc: LegalDoc) {
	return {
		operator: process.env.AMHRA_LEGAL_OPERATOR?.trim() || doc.fallback.operator,
		contact: process.env.AMHRA_LEGAL_CONTACT?.trim() || doc.fallback.contact,
	}
}

export function fillVars(text: string, vars: Record<string, string>) {
	return text.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match)
}

export function formatUpdated(_lang: Lang, tag: string) {
	return new Intl.DateTimeFormat(tag, { dateStyle: "long", timeZone: "UTC" }).format(
		new Date(`${LEGAL_UPDATED}T00:00:00Z`),
	)
}
