import Image from "next/image"
import Link from "next/link"
import type { ReactNode } from "react"
import { LanguagePicker } from "@/components/i18n/language-picker"
import { fillVars, type LegalBlock, type LegalDoc, legalVars } from "@/lib/i18n/legal"
import { cn } from "@/lib/utils"

type Vars = Record<string, string>

/** `[words](href)`, `code` and **bold** inside a line of legal text */
function Inline({ text, vars }: { text: string; vars: Vars }) {
	const filled = fillVars(text, vars)
	const parts: ReactNode[] = []
	const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/g
	let last = 0
	for (const match of filled.matchAll(pattern)) {
		const at = match.index ?? 0
		if (at > last) parts.push(filled.slice(last, at))
		const [, words, href, code, bold] = match
		if (bold !== undefined) {
			parts.push(
				<strong key={at} className="font-semibold text-zinc-50">
					{bold}
				</strong>,
			)
		} else if (code !== undefined) {
			parts.push(
				<code key={at} className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[0.85em] text-zinc-100">
					{code}
				</code>,
			)
		} else if (href?.startsWith("/")) {
			parts.push(
				<Link key={at} href={href} className="text-indigo-400 underline underline-offset-2 hover:text-indigo-300">
					{words}
				</Link>,
			)
		} else {
			parts.push(
				<a
					key={at}
					href={href}
					className="text-indigo-400 underline underline-offset-2 hover:text-indigo-300"
					target="_blank"
					rel="noreferrer"
				>
					{words}
				</a>,
			)
		}
		last = at + match[0].length
	}
	if (last < filled.length) parts.push(filled.slice(last))
	return <>{parts}</>
}

/** On, Off, Always: a small colored pill; anything else plain */
function DefaultPill({ value }: { value: string }) {
	if (value === "–") return <span className="text-zinc-600">–</span>
	// "Off" gray, "always" amber, anything else (on) green
	const tone = /^(off|オフ|꺼짐|關閉)$/i.test(value)
		? "bg-zinc-700/60 text-zinc-300"
		: /^(always|常に|항상|一律)$/i.test(value)
			? "bg-amber-500/15 text-amber-300"
			: "bg-emerald-500/15 text-emerald-300"
	return (
		<span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-semibold", tone)}>
			{value}
		</span>
	)
}

function Block({ block, vars }: { block: LegalBlock; vars: Vars }) {
	if (typeof block === "string") {
		return (
			<p className="my-3 leading-7 text-zinc-300">
				<Inline text={block} vars={vars} />
			</p>
		)
	}
	if ("list" in block) {
		return (
			<ul className="my-3 flex flex-col gap-2 leading-7 text-zinc-300">
				{block.list.map((item) => (
					<li key={item} className="flex gap-3">
						<span className="mt-[0.7rem] size-1.5 shrink-0 rounded-full bg-indigo-400" />
						<span>
							<Inline text={item} vars={vars} />
						</span>
					</li>
				))}
			</ul>
		)
	}
	const { head, rows } = block.table
	return (
		<>
			{/* Wide screens: a table */}
			<div className="my-4 hidden overflow-hidden rounded-xl border border-white/10 sm:block">
				<table className="w-full text-left text-sm">
					<thead className="bg-white/5 text-xs uppercase tracking-wide text-zinc-400">
						<tr>
							{head.map((cell, index) => (
								<th key={cell} className={cn("px-4 py-3 font-semibold", index > 0 && "whitespace-nowrap")}>
									{cell}
								</th>
							))}
						</tr>
					</thead>
					<tbody className="divide-y divide-white/5">
						{rows.map(([what = "", byDefault = "", keep = ""]) => (
							<tr key={what} className="align-top">
								<td className="px-4 py-3 leading-6 text-zinc-300">
									<Inline text={what} vars={vars} />
								</td>
								<td className="px-4 py-3">
									<DefaultPill value={byDefault} />
								</td>
								<td className="w-44 px-4 py-3 leading-6 text-zinc-200">{keep}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			{/* Phones: one card per row */}
			<div className="my-4 flex flex-col gap-2 sm:hidden">
				{rows.map(([what = "", byDefault = "", keep = ""]) => (
					<div key={what} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
						<p className="text-sm leading-6 text-zinc-300">
							<Inline text={what} vars={vars} />
						</p>
						<div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-400">
							<span className="flex items-center gap-1.5">
								{head[1]} <DefaultPill value={byDefault} />
							</span>
							<span>
								{head[2]} <span className="font-medium text-zinc-200">{keep}</span>
							</span>
						</div>
					</div>
				))}
			</div>
		</>
	)
}

const sectionId = (index: number) => `section-${index + 1}`

export interface LegalLabels {
	updated: string
	translationNote?: string
	glance: string
	contents: string
	terms: string
	privacy: string
}

/**
 * The Terms of Service or the Privacy Policy as one long page: a bar with
 * the Terms/Privacy switch and language, the title and the short version,
 * then the sections with a contents list beside them (folded above them on
 * a phone). `footer`, if any, stays pinned to the bottom.
 */
export function LegalPage({
	doc,
	current,
	labels,
	footer,
}: {
	doc: LegalDoc
	current: "terms" | "privacy"
	labels: LegalLabels
	footer?: ReactNode
}) {
	const vars = legalVars(doc)
	const tabs = [
		{ id: "terms", href: "/terms", label: labels.terms },
		{ id: "privacy", href: "/privacy", label: labels.privacy },
	] as const
	const contents = (
		<ol className="flex flex-col gap-0.5 text-sm">
			{doc.sections.map(([heading], index) => (
				<li key={heading}>
					<a
						href={`#${sectionId(index)}`}
						className="block rounded-md px-2 py-1.5 text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
					>
						{heading}
					</a>
				</li>
			))}
		</ol>
	)

	return (
		<div className="h-full overflow-y-auto scroll-smooth">
			<header className="sticky top-0 z-20 border-b border-white/10 bg-zinc-950/80 backdrop-blur pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
				<div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
					<Link href="/" className="flex shrink-0 items-center gap-2 font-extrabold">
						<Image src="/amhra-icon-colored.svg" alt="" width={28} height={28} unoptimized />
						<span className="hidden sm:inline">Amhra</span>
					</Link>
					<nav className="mx-auto flex rounded-full border border-white/10 bg-white/5 p-1 text-sm">
						{tabs.map((tab) => (
							<Link
								key={tab.id}
								href={tab.href}
								aria-current={tab.id === current ? "page" : undefined}
								className={cn(
									"rounded-full px-3 py-1.5 font-medium whitespace-nowrap transition-colors sm:px-4",
									tab.id === current ? "bg-indigo-500 text-white" : "text-zinc-400 hover:text-zinc-100",
								)}
							>
								{tab.label}
							</Link>
						))}
					</nav>
					<LanguagePicker className="shrink-0" />
				</div>
			</header>

			<div className="mx-auto max-w-6xl px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
				{/* Title and the short version */}
				<div className="pt-10 pb-8 sm:pt-14">
					<h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">{doc.title}</h1>
					<p className="mt-3 text-sm text-zinc-500">{labels.updated}</p>
					{labels.translationNote && (
						<p className="mt-1 text-sm text-zinc-500">{labels.translationNote}</p>
					)}
					{doc.intro && (
						<p className="mt-5 max-w-3xl text-lg leading-8 text-zinc-300">
							<Inline text={doc.intro} vars={vars} />
						</p>
					)}
					{doc.highlights && (
						<section aria-label={labels.glance} className="mt-8">
							<h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-indigo-400">
								{labels.glance}
							</h2>
							<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
								{doc.highlights.map(([title, text]) => (
									<div
										key={title}
										className="rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.02] p-3 sm:p-4"
									>
										<p className="text-sm font-semibold text-zinc-50 sm:text-base">{title}</p>
										<p className="mt-1 text-xs leading-5 text-zinc-400 sm:text-sm sm:leading-6">
											<Inline text={text} vars={vars} />
										</p>
									</div>
								))}
							</div>
						</section>
					)}
				</div>

				<div className="flex gap-12 border-t border-white/10 pt-8 pb-24 lg:pb-32">
					{/* Contents: beside the text on wide screens */}
					<aside className="hidden w-60 shrink-0 lg:block">
						<div className="sticky top-20">
							<p className="mb-2 px-2 text-xs font-semibold uppercase tracking-widest text-zinc-500">
								{labels.contents}
							</p>
							{contents}
						</div>
					</aside>

					<article className="min-w-0 max-w-3xl flex-1">
						{/* Contents: folded above the text on phones and tablets */}
						<details className="mb-6 rounded-xl border border-white/10 bg-white/[0.03] lg:hidden">
							<summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-zinc-300">
								{labels.contents}
							</summary>
							<div className="px-2 pb-3">{contents}</div>
						</details>

						{doc.sections.map(([heading, blocks], index) => (
							<section key={heading} id={sectionId(index)} className="scroll-mt-20 py-4">
								<h2 className="mb-1 text-xl font-bold text-zinc-50 sm:text-2xl">{heading}</h2>
								{blocks.map((block, blockIndex) => (
									<Block key={blockIndex} block={block} vars={vars} />
								))}
							</section>
						))}

						{doc.closing && (
							<p className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-zinc-300">
								<Inline text={doc.closing} vars={vars} />
							</p>
						)}
					</article>
				</div>
			</div>

			{footer && (
				<div className="sticky bottom-0 z-20 border-t border-white/10 bg-zinc-950/85 backdrop-blur pb-[env(safe-area-inset-bottom)]">
					<div className="mx-auto flex max-w-6xl justify-end px-4 py-3">{footer}</div>
				</div>
			)}
		</div>
	)
}
