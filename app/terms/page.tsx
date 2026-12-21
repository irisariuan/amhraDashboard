import Link from "next/link"
import { IoIosArrowForward } from "react-icons/io"
import { LegalPage } from "@/components/legal/legal-page"
import { LANG_TAGS } from "@/lib/i18n/config"
import { formatUpdated } from "@/lib/i18n/legal"
import { serverT } from "@/lib/i18n/server"
import { TERMS } from "@/lib/i18n/terms"

export const metadata = { title: "Terms of Service · Amhra" }

export default async function TermPage() {
	const t = await serverT()
	return (
		<LegalPage
			doc={TERMS[t.lang]}
			current="terms"
			labels={{
				updated: t("legal.updated", { date: formatUpdated(t.lang, LANG_TAGS[t.lang]) }),
				translationNote: t.lang !== "en" ? t("terms.translationNote") : undefined,
				glance: t("legal.glance"),
				contents: t("legal.contents"),
				terms: t("legal.tabTerms"),
				privacy: t("legal.tabPrivacy"),
			}}
			footer={
				<Link
					className="flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-indigo-500 px-6 font-semibold text-white hover:bg-indigo-400 sm:w-auto"
					href="/login?checked=true"
				>
					{t("legal.agreeContinue")}
					<IoIosArrowForward className="text-lg" />
				</Link>
			}
		/>
	)
}
