import Link from "next/link"
import type { ReactNode } from "react"
import { IoIosArrowForward } from "react-icons/io"
import { serverT } from "@/lib/i18n/server"
import { TERMS } from "@/lib/i18n/terms"

function SectionTitle({ children }: { children: ReactNode }) {
	return <h2 className="text-xl font-bold my-4">{children}</h2>
}

export default async function TermPage() {
	const t = await serverT()
	const terms = TERMS[t.lang]
	return (
		<div className="p-2 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] h-full flex items-center justify-center">
			<div className="w-full lg:w-1/3 overflow-auto h-full sm:h-2/3 dark:bg-neutral-900 bg-white rounded-xl flex flex-col shadow-lg">
				<div className="p-6">
					<h1 className="text-3xl font-extrabold">{terms.title}</h1>
					{t.lang !== "en" && (
						<p className="mt-3 text-sm text-zinc-400">{t("terms.translationNote")}</p>
					)}
					{terms.sections.map(([heading, body]) => (
						<section key={heading}>
							<SectionTitle>{heading}</SectionTitle>
							<p>{body}</p>
						</section>
					))}
					<div className="w-full h-0.5 bg-white my-2" />
					<p>{terms.closing}</p>
				</div>
				<Link className="w-full bg-blue-500 p-4" href="/login?checked=true">
					<div className="flex items-center justify-center">
						<span className="font-bold text-2xl text-white">{t("terms.agree")}</span>
						<IoIosArrowForward className="text-2xl text-white" />
					</div>
				</Link>
			</div>
		</div>
	)
}
