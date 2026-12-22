"use client"
import Image from "next/image"
import Link from "next/link"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { LanguagePicker } from "@/components/i18n/language-picker"
import { ThemeSwitch } from "@/components/shared/theme-switch"
import { useT } from "@/components/i18n/i18n-provider"
import { Spinner } from "@/components/shared/spinner"
import { Button } from "@/components/ui/button"
import { useAccount } from "@/hooks/use-account"
import { Notice } from "@/components/ui/notice"

/**
 * The help page, linked from the privacy policy and the sign-in page.
 * Signed in, it is the dashboard opened on the Help tab, where tickets are
 * opened and answered. Otherwise it says what tickets are for and asks them
 * to sign in, coming back here after.
 */
export default function HelpPage() {
	const t = useT()
	const { account, isLoading } = useAccount()

	if (isLoading) {
		return (
			<div className="grid h-full place-items-center">
				<Spinner />
			</div>
		)
	}
	if (account?.type === "web") return <DashboardShell account={account} initialView="help" />

	return (
		<div className="flex min-h-full w-full items-center justify-center p-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
			<div className="flex w-full max-w-md flex-col gap-3">
				<div className="flex gap-2 self-end">
					<ThemeSwitch />
					<LanguagePicker />
				</div>
				<div className="flex flex-col gap-5 rounded-2xl border border-ink/10 bg-zinc-900 p-6 shadow-2xl sm:p-8">
					<div className="flex items-center gap-3">
						<Image src="/amhra-icon-colored.svg" unoptimized alt={t("common.amhraIcon")} width={40} height={40} />
						<h1 className="text-2xl font-extrabold">{t("helpPage.title")}</h1>
					</div>
					<p className="text-sm text-zinc-300">{t("helpPage.intro")}</p>
					<ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-zinc-400">
						<li>{t("helpPage.what.help")}</li>
						<li>{t("helpPage.what.bug")}</li>
						<li>{t("helpPage.what.privacy")}</li>
					</ul>
					{account?.type === "anonymous" && (
						<Notice tone="warning">{t("helpPage.visitor")}</Notice>
					)}
					<Button asChild className="h-11">
						<Link href="/login?next=/help">{t("helpPage.signIn")}</Link>
					</Button>
					<p className="text-xs text-zinc-500">{t("helpPage.signInHint")}</p>
					<p className="text-xs text-zinc-500">{t("helpPage.privacyNow")}</p>
				</div>
			</div>
		</div>
	)
}
