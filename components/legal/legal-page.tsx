import Link from "next/link"
import type { ReactNode } from "react"
import { LanguagePicker } from "@/components/i18n/language-picker"
import { fillVars, type LegalBlock, type LegalDoc, legalVars } from "@/lib/i18n/legal"

/** `[words](href)`, `code` and **bold** inside a line of legal text */
function Inline({ text }: { text: string }) {
	const parts: ReactNode[] = []
	const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/g
	let last = 0
	for (const match of text.matchAll(pattern)) {
		const at = match.index ?? 0
		if (at > last) parts.push(text.slice(last, at))
		const [, words, href, code, bold] = match
		if (bold !== undefined) {
			parts.push(
				<strong key={at} className="font-semibold">
					{bold}
				</strong>,
			)
		} else if (code !== undefined) {
			parts.push(
				<code key={at} className="rounded bg-white/10 px-1 py-0.5 text-[0.9em]">
					{code}
				</code>,
			)
		} else if (href?.startsWith("/")) {
			parts.push(
				<Link key={at} href={href} className="text-indigo-400 underline">
					{words}
				</Link>,
			)
		} else {
			parts.push(
				<a key={at} href={href} className="text-indigo-400 underline" target="_blank" rel="noreferrer">
					{words}
				</a>,
			)
		}
		last = at + match[0].length
	}
	if (last < text.length) parts.push(text.slice(last))
	return <>{parts}</>
}

function Block({ block, vars }: { block: LegalBlock; vars: Record<string, string> }) {
	if (typeof block === "string") {
		return (
			<p className="my-2 leading-relaxed">
				<Inline text={fillVars(block, vars)} />
			</p>
		)
	}
	return (
		<ul className="my-2 flex list-disc flex-col gap-2 pl-5 leading-relaxed">
			{block.list.map((item) => (
				<li key={item}>
					<Inline text={fillVars(item, vars)} />
				</li>
			))}
		</ul>
	)
}

/**
 * The Terms of Service or the Privacy Policy: a scrolling card with the
 * document, and `footer` (a button or link) pinned under it.
 */
export function LegalPage({
	doc,
	updated,
	translationNote,
	footer,
}: {
	doc: LegalDoc
	updated: string
	translationNote?: string
	footer: ReactNode
}) {
	const vars = legalVars(doc)
	return (
		<div className="flex h-full flex-col items-center gap-3 p-2 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] sm:p-6">
			<LanguagePicker className="self-end" />
			<div className="flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-lg dark:bg-neutral-900">
				<article className="min-h-0 flex-1 overflow-auto p-6">
					<h1 className="text-3xl font-extrabold">{doc.title}</h1>
					<p className="mt-2 text-sm text-zinc-400">{updated}</p>
					{translationNote && <p className="mt-2 text-sm text-zinc-400">{translationNote}</p>}
					{doc.intro && <Block block={doc.intro} vars={vars} />}
					{doc.sections.map(([heading, blocks]) => (
						<section key={heading}>
							<h2 className="mt-6 mb-2 text-xl font-bold">{heading}</h2>
							{blocks.map((block, index) => (
								<Block key={index} block={block} vars={vars} />
							))}
						</section>
					))}
					{doc.closing && (
						<>
							<div className="my-4 h-px w-full bg-zinc-300 dark:bg-white/20" />
							<p className="leading-relaxed">{fillVars(doc.closing, vars)}</p>
						</>
					)}
				</article>
				{footer}
			</div>
		</div>
	)
}
