"use client"
import { Spinner } from "@/components/shared/spinner"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey } from "@/lib/i18n/translate"
import type { SongReply } from "@/lib/api/types"
import { cn } from "@/lib/utils"

const STAGES: Record<string, MessageKey> = {
	asking: "player.loading.asking",
	held: "player.loading.held",
	otherWay: "player.loading.otherWay",
	browser: "player.loading.browser",
	downloading: "player.loading.downloading",
}

/** What the player waits for before it goes on, if it does. A step newer than this dashboard is just loading */
export function waitingFor(data: SongReply): MessageKey | null {
	if (data.loading) return STAGES[data.loading.stage ?? ""] ?? "common.loading"
	return data.stalled ? "player.stalled" : null
}

/** That a song is loading, or stands still until its audio comes. `short` leaves only the loader on a phone */
export function Waiting({ data, short, className }: { data: SongReply; short?: boolean; className?: string }) {
	const t = useT()
	const text = waitingFor(data)
	return (
		// Always there, as screen readers only read out changes within it
		<div role="status" className={cn("flex min-w-0 items-center gap-2 text-sm text-zinc-300 empty:hidden", className)}>
			{text && (
				<>
					<Spinner decorative className="h-5 w-5 lg:h-5 lg:w-5" />
					<span className={cn("min-w-0", short && "truncate max-sm:sr-only")}>{t(text)}</span>
				</>
			)}
		</div>
	)
}
