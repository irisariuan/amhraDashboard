import Link from "next/link"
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
			updated={t("legal.updated", { date: formatUpdated(t.lang, LANG_TAGS[t.lang]) })}
			translationNote={t.lang !== "en" ? t("terms.translationNote") : undefined}
			footer={
				<Link className="w-full bg-zinc-800 p-4 text-center font-bold text-white" href="/">
					{t("legal.back")}
				</Link>
			}
		/>
	)
}
