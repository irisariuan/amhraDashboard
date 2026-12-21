import { LegalPage } from "@/components/legal/legal-page"
import { LANG_TAGS } from "@/lib/i18n/config"
import { formatUpdated } from "@/lib/i18n/legal"
import { PRIVACY_POLICY } from "@/lib/i18n/privacyPolicy"
import { serverT } from "@/lib/i18n/server"

export const metadata = { title: "Privacy Policy · Amhra" }

export default async function PrivacyPolicyPage() {
	const t = await serverT()
	return (
		<LegalPage
			doc={PRIVACY_POLICY[t.lang]}
			tag={LANG_TAGS[t.lang]}
			current="privacy"
			labels={{
				updated: t("legal.updated", { date: formatUpdated(t.lang, LANG_TAGS[t.lang]) }),
				translationNote: t.lang !== "en" ? t("terms.translationNote") : undefined,
				contents: t("legal.contents"),
				alsoRead: t("legal.alsoRead"),
				terms: t("auth.terms"),
				privacy: t("auth.privacy"),
			}}
		/>
	)
}
