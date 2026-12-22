import { LegalPage } from "@/components/legal/legal-page"
import { SlideToAgree } from "@/components/legal/slide-to-agree"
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
			tag={LANG_TAGS[t.lang]}
			current="terms"
			labels={{
				updated: t("legal.updated", { date: formatUpdated(t.lang, LANG_TAGS[t.lang]) }),
				translationNote: t.lang !== "en" ? t("terms.translationNote") : undefined,
				contents: t("legal.contents"),
				alsoRead: t("legal.alsoRead"),
				terms: t("auth.terms"),
				privacy: t("auth.privacy"),
			}}
			footer={
				<SlideToAgree
					label={t("legal.slideToAgree")}
					doneLabel={t("terms.agreed")}
					lockedLabel={t("legal.readFirst")}
					percentLabel={t("legal.readPercent")}
					href="/login?checked=true"
				/>
			}
		/>
	)
}
