"use client"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { FaDiscord } from "react-icons/fa"
import { KeyRound, LogOut, Unlink } from "lucide-react"
import { notify, retry } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import { Avatar } from "@/components/ui/avatar"
import { Card, PageHeader } from "@/components/ui/card"
import { addPasskey, logout, unlinkDiscord } from "@/lib/api/auth"
import type { Account } from "@/lib/api/types"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey } from "@/lib/i18n/translate"

const DISCORD_LINK = process.env.NEXT_PUBLIC_INVITE_LINK

/** Account management: passkeys, Discord link, sign out. */
export function AccountView({ account }: { account: Account }) {
	const t = useT()
	const router = useRouter()
	const [busy, setBusy] = useState(false)

	async function handleAddPasskey() {
		setBusy(true)
		try {
			if (await addPasskey()) {
				notify.success(t("account.passkeyAdded"), { description: t("account.passkeyAddedHint"), icon: <KeyRound /> })
			} else {
				notify.error(t("account.passkeyFailed"), { description: t("toast.refused"), action: retry(t, () => void handleAddPasskey()) })
			}
		} catch {
			notify.info(t("auth.registerCancelled"), { description: t("auth.cancelledHint"), icon: <KeyRound /> })
		} finally {
			setBusy(false)
		}
	}

	async function handleSignOut() {
		await logout()
		router.push("/login")
	}

	return (
		<div className="mx-auto w-full max-w-2xl">
			<PageHeader title={t("nav.account")} />
			<Card>
				<div className="flex items-center gap-3">
					<Avatar name={account.displayName ?? t("account.webAccount")} size="lg" />
					<div className="min-w-0">
						<p className="truncate font-semibold">{account.displayName ?? t("account.webAccount")}</p>
						<div className="mt-1 flex flex-wrap gap-2">
							<Pill plain>{t(`account.type.${account.type}` as MessageKey)}</Pill>
							{account.isAdmin && <Pill tone="info">{t("account.admin")}</Pill>}
						</div>
					</div>
				</div>
				<p className="mt-4 break-all font-mono text-xs text-zinc-500">{account.id}</p>
			</Card>

			<div className="mt-6 grid gap-3 sm:grid-cols-2">
				<Button variant="outline" onClick={handleAddPasskey} loading={busy} icon={<KeyRound aria-hidden className="h-4 w-4" />}>
					{t("account.addPasskey")}
				</Button>
				{DISCORD_LINK && (
					<Button className="bg-discord text-white hover:bg-discord-dark" asChild>
						<a href="/discord">
							<FaDiscord aria-hidden /> {t("account.linkDiscord")}
						</a>
					</Button>
				)}
				<Button
					variant="outline"
					onClick={async () => {
						if (await unlinkDiscord()) {
							notify.success(t("account.unlinked"), {
								description: t("account.unlinkedHint"),
								icon: <Unlink />,
								action: DISCORD_LINK
									? {
											label: t("account.linkDiscord"),
											icon: <FaDiscord />,
											// Leads out to Discord, so it is no page for the router
											// eslint-disable-next-line @next/next/no-location-assign-relative-destination
											run: () => window.location.assign("/discord"),
										}
									: undefined,
							})
						} else notify.info(t("account.nothingToUnlink"), { description: t("account.nothingToUnlinkHint"), icon: <Unlink /> })
					}}
				>
					<Unlink aria-hidden className="h-4 w-4" />
					{t("account.unlinkDiscord")}
				</Button>
				<Button variant="destructive" onClick={handleSignOut}>
					<LogOut aria-hidden className="h-4 w-4" />
					{t("account.signOut")}
				</Button>
			</div>
		</div>
	)
}
