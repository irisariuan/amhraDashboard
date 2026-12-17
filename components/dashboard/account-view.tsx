"use client"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { FaDiscord } from "react-icons/fa"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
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
			if (await addPasskey()) toast(t("account.passkeyAdded"))
			else toast(t("account.passkeyFailed"))
		} catch {
			toast(t("auth.registerCancelled"))
		} finally {
			setBusy(false)
		}
	}

	async function handleSignOut() {
		await logout()
		router.push("/login")
	}

	return (
		<div className="mx-auto w-full max-w-lg sm:mx-0">
			<h2 className="text-2xl font-bold mb-4 sm:mb-6">{t("nav.account")}</h2>
			<div className="rounded-xl border border-white/10 p-5 flex flex-col gap-4">
				<div className="flex items-center gap-3">
					<div aria-hidden className="h-12 w-12 shrink-0 rounded-full bg-indigo-500/20 grid place-items-center text-indigo-300 font-bold">
						{(account.displayName ?? "A").slice(0, 1).toUpperCase()}
					</div>
					<div className="min-w-0">
						<p className="truncate font-semibold">
							{account.displayName ?? t("account.webAccount")}
						</p>
						<div className="flex gap-2 mt-1">
							<Badge variant="secondary">{t(`account.type.${account.type}` as MessageKey)}</Badge>
							{account.isAdmin && <Badge>{t("account.admin")}</Badge>}
						</div>
					</div>
				</div>
				<p className="text-xs text-zinc-500 font-mono break-all">
					{account.id}
				</p>
			</div>

			<div className="mt-6 flex flex-col gap-3">
				<Button variant="secondary" onClick={handleAddPasskey} disabled={busy}>
					{t("account.addPasskey")}
				</Button>
				{DISCORD_LINK && (
					<Button
						variant="secondary"
						className="bg-discord hover:bg-discord-dark text-white"
						asChild
					>
						<a href="/discord">
							<FaDiscord className="mr-2" /> {t("account.linkDiscord")}
						</a>
					</Button>
				)}
				<Button
					variant="ghost"
					className="text-zinc-400"
					onClick={async () => {
						if (await unlinkDiscord()) toast(t("account.unlinked"))
						else toast(t("account.nothingToUnlink"))
					}}
				>
					{t("account.unlinkDiscord")}
				</Button>
				<Button variant="destructive" onClick={handleSignOut}>
					{t("account.signOut")}
				</Button>
			</div>
		</div>
	)
}
