"use client"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { ShellSkeleton } from "@/components/dashboard/skeletons"
import { useAccount } from "@/hooks/use-account"

export default function DashboardPage() {
	const { account, isLoading } = useAccount()
	const router = useRouter()

	useEffect(() => {
		if (!isLoading && !account) router.replace("/login")
	}, [isLoading, account, router])

	if (isLoading || !account) return <ShellSkeleton />
	return <DashboardShell account={account} />
}
