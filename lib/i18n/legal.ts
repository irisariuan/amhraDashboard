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
	sections: [heading: string, blocks: LegalBlock[]][]
	closing?: string
	/** Shown for `{operator}` and `{contact}` when the owner has not set them */
	fallback: { operator: string; contact: string }
	/** How `{countryNote}` names the server's country, `{name}` filled in, e.g. " ({name})". Empty when no country is set. */
	countryNote: string
}

/** When either document last changed; shown at the top of both */
export const LEGAL_UPDATED = "2026-12-21"

/**
 * Who runs this Amhra, how to reach them and where its server is, from the
 * dashboard's environment: AMHRA_LEGAL_OPERATOR (a name), AMHRA_LEGAL_CONTACT
 * (an email address or other way to reach them) and AMHRA_LEGAL_COUNTRY (the
 * two-letter code of the country the bot's server is in, such as JP; the
 * pages name it in the reader's language). Read at request time.
 */
export function legalVars(doc: LegalDoc, tag: string) {
	return {
		operator: process.env.AMHRA_LEGAL_OPERATOR?.trim() || doc.fallback.operator,
		contact: process.env.AMHRA_LEGAL_CONTACT?.trim() || doc.fallback.contact,
		countryNote: countryNote(doc, tag, process.env.AMHRA_LEGAL_COUNTRY),
	}
}

export function countryNote(doc: LegalDoc, tag: string, code: string | undefined) {
	const region = code?.trim().toUpperCase()
	if (!region || !/^[A-Z]{2}$/.test(region)) return ""
	let name: string | undefined
	try {
		name = new Intl.DisplayNames([tag], { type: "region" }).of(region)
	} catch {
		name = undefined
	}
	return doc.countryNote.replace("{name}", name || region)
}

export function fillVars(text: string, vars: Record<string, string>) {
	return text.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match)
}

export function formatUpdated(_lang: Lang, tag: string) {
	return new Intl.DateTimeFormat(tag, { dateStyle: "long", timeZone: "UTC" }).format(
		new Date(`${LEGAL_UPDATED}T00:00:00Z`),
	)
}
