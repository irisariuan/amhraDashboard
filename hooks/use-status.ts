"use client"
import useSWR from "swr"
import { getStatus } from "@/lib/api/status"

/** The admin overview, refreshed every 10 seconds while open. */
export function useStatus() {
	return useSWR("/api/admin/status", getStatus, {
		refreshInterval: 10_000,
		shouldRetryOnError: true,
	})
}
