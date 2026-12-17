"use client"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { getCurrentAccount } from "@/lib/api/auth"
import { useT } from "@/components/i18n/i18n-provider"

export default function Home() {
	const t = useT()
	const router = useRouter()

	useEffect(() => {
		getCurrentAccount().then(account => {
			router.push(account ? "/dashboard" : "/login")
		})
	}, [router])

	return (
		<div className="w-full h-full flex flex-col items-center justify-center">
			<Link href="/login" className="text-white underline">
				{t("home.continue")}
			</Link>
		</div>
	)
}
