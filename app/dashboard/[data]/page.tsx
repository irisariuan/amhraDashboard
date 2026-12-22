"use client"
import Link from "next/link"
import { use, useEffect, useState } from "react"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { Spinner } from "@/components/shared/spinner"
import { useAccount } from "@/hooks/use-account"
import { loginAnonymous } from "@/lib/api/auth"
import { useT } from "@/components/i18n/i18n-provider"
import { Empty } from "@/components/ui/empty"
import { Button } from "@/components/ui/button"
import { Link2Off } from "lucide-react"

enum Status {
	Loading = 0,
	Ready = 1,
	Error = 2,
}

type Params = Promise<{ data: string }>

/**
 * Visitor link from the Discord /dashboard command. The URL segment is
 * base64-encoded `{ guildId, auth }`; we validate the token (which stores it as
 * an anonymous session cookie) and then render the player for that one guild.
 */
export default function VisitorPage(props: { params: Params }) {
	const t = useT()
	const params = use(props.params)
	const [status, setStatus] = useState(Status.Loading)
	const [guildId, setGuildId] = useState<string | null>(null)
	const { account, mutate } = useAccount()

	useEffect(() => {
		let guild: string
		let auth: string
		try {
			;({ guildId: guild, auth } = JSON.parse(atob(decodeURI(params.data))))
		} catch {
			setStatus(Status.Error)
			return
		}
		loginAnonymous(auth, guild)
			.then(async ok => {
				if (!ok) return setStatus(Status.Error)
				setGuildId(guild)
				await mutate()
				setStatus(Status.Ready)
			})
			.catch(() => setStatus(Status.Error))
	}, [params.data, mutate])

	if (status === Status.Ready && guildId && account) {
		return <DashboardShell account={account} fixedGuildId={guildId} />
	}
	if (status === Status.Error) {
		return (
			<Empty
				icon={<Link2Off />}
				title={t("visitor.expired")}
				className="h-full justify-center"
				action={
					<Button asChild>
						<Link href="/">{t("visitor.home")}</Link>
					</Button>
				}
			/>
		)
	}
	return (
		<div data-loading className="grid place-items-center h-full">
			<Spinner />
		</div>
	)
}
