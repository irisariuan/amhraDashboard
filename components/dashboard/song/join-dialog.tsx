"use client"
import { useState } from "react"
import { UsersRound, Volume2 } from "lucide-react"
import type { JoinableChannel } from "@/lib/api/join"
import type { JoinTarget } from "@/hooks/use-join"
import { useT } from "@/components/i18n/i18n-provider"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Empty } from "@/components/ui/empty"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/** Picks a voice channel to send a bot to, among those of one server at a time */
export function JoinDialog({
	open,
	onOpenChange,
	channels,
	joining,
	onJoin,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	channels: JoinableChannel[]
	/** The channel a bot is on its way to */
	joining: string | null
	/** Answers whether a bot got in */
	onJoin: (channel: JoinTarget) => Promise<boolean>
}) {
	const t = useT()
	const [picked, setPicked] = useState<string | null>(null)
	const servers = new Map(channels.map(({ guildId, guildName }) => [guildId, guildName]))
	// Theirs is first in the list, and so is its server
	const server = picked && servers.has(picked) ? picked : channels[0]?.guildId
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="max-w-md"
				// Not in the search box, which would bring up a phone's keyboard
				onOpenAutoFocus={event => {
					event.preventDefault()
					;(event.target as HTMLElement).focus()
				}}
			>
				<DialogHeader>
					<DialogTitle className="pr-8 max-sm:pl-8">{t("join.title")}</DialogTitle>
					<DialogDescription>{t("join.body")}</DialogDescription>
				</DialogHeader>
				{server && servers.size > 1 && (
					<Select value={server} onValueChange={setPicked}>
						<SelectTrigger aria-label={t("join.server")}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{[...servers].map(([id, name]) => (
								<SelectItem key={id} value={id}>
									{name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
				{channels.length === 0 ? (
					<Empty small icon={<Volume2 />} title={t("join.none")} />
				) : (
					<DataTable
						// Each server has its own search and pages
						key={server}
						rows={channels.filter(({ guildId }) => guildId === server)}
						rowKey={channel => channel.channelId}
						searchText={channel => channel.channelName}
						item={channel => (
							<Button
								variant="ghost"
								className="-m-2 h-10 w-[calc(100%+1rem)] justify-start px-2 font-normal"
								loading={joining === channel.channelId}
								disabled={joining !== null}
								onClick={async event => {
									const row = event.currentTarget
									// Off while the bot was on its way, the row lost the focus
									if (!(await onJoin(channel))) setTimeout(() => row.focus())
								}}
							>
								{joining !== channel.channelId && <Volume2 aria-hidden className="h-4 w-4 shrink-0 text-zinc-400" />}
								<span className="min-w-0 truncate">{channel.channelName}</span>
								{channel.mine && <span className="shrink-0 text-sky-300">{t("shell.yourChannel")}</span>}
								{channel.people > 0 && (
									<span className="ml-auto flex shrink-0 items-center gap-1 text-zinc-400">
										<UsersRound aria-hidden className="h-3.5 w-3.5" />
										<span aria-hidden>{channel.people}</span>
										<span className="sr-only">{t.plural("join.people", channel.people)}</span>
									</span>
								)}
							</Button>
						)}
					/>
				)}
			</DialogContent>
		</Dialog>
	)
}
