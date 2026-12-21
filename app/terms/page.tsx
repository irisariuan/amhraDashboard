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
			updated={t("legal.updated", { date: formatUpdated(t.lang, LANG_TAGS[t.lang]) })}
			translationNote={t.lang !== "en" ? t("terms.translationNote") : undefined}
			footer={
				<Link className="w-full bg-blue-500 p-4" href="/login?checked=true">
					<div className="flex items-center justify-center">
						<span className="font-bold text-2xl text-white">{t("terms.agree")}</span>
						<IoIosArrowForward className="text-2xl text-white" />
					</div>
				</Link>
			}
		/>
	)
}
