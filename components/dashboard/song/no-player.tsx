"use client"
import { Headphones, Link2, Music } from "lucide-react"
import type { PlayerList } from "@/lib/api/types"
import { goTo } from "@/lib/go-to"
import { useT } from "@/components/i18n/i18n-provider"
import { Button } from "@/components/ui/button"
import type { JoinTarget } from "@/hooks/use-join"
import { Empty } from "@/components/ui/empty"

/** In place of a player: why none is open, and what would open one */
export function NoPlayer({
	players,
	isVisitor,
	left,
	joining,
	onJoin,
	onChoose,
}: {
	players?: PlayerList
	isVisitor: boolean
	/** The bot whose player was shown has left */
	left: boolean
	/** The channel a bot is on its way to */
	joining: string | null
	onJoin: (channel: JoinTarget) => void
	/** Picks another channel to send a bot to; left out for those who may not */
	onChoose?: () => void
}) {
	const t = useT()
	const place = "h-full justify-center"
	const choose = onChoose && (
		<Button variant="outline" onClick={onChoose}>
			{t("shell.chooseChannel")}
		</Button>
	)
	if (!players) return <Empty icon={<Music />} title={t("auth.botOffline")} className={place} />
	// The channel they are in, when a bot can be sent there
	const { channelName: name = null, guildId, channelId, canJoin } = players.voice ?? {}
	const bring = canJoin && guildId && channelId && (
		<Button loading={joining === channelId} disabled={joining !== null} onClick={() => onJoin({ guildId, channelId, channelName: name })}>
			{t("shell.bringHere")}
		</Button>
	)
	const actions = (bring || choose) && (
		<>
			{bring}
			{choose}
		</>
	)
	if (left && players.content.length > 0) {
		return (
			<Empty icon={<Music />} title={t("shell.botLeft")} action={actions} className={place}>
				{t("shell.botLeftBody")}
			</Empty>
		)
	}
	// An older bot does not know who is in which channel
	if (players.voice === undefined) {
		return <Empty icon={<Music />} title={t("shell.noPlayers")} className={place} />
	}
	// There is one to pick only for those who may open other channels' players
	const pick = players.content.length > 0 && <p className="mt-1">{t("shell.pickAnother")}</p>
	if (!players.linked && !isVisitor) {
		return (
			<Empty
				icon={<Link2 />}
				title={t("shell.linkTitle")}
				action={
					<>
						<Button onClick={() => goTo("account")}>{t("account.linkDiscord")}</Button>
						{choose}
					</>
				}
				className={place}
			>
				{t("shell.linkBody")}
				{pick}
			</Empty>
		)
	}
	if (!players.voice) {
		return (
			<Empty icon={<Headphones />} title={t("shell.notInVoice")} action={choose} className={place}>
				{t("shell.notInVoiceBody")}
				{pick}
			</Empty>
		)
	}
	const { channelName } = players.voice
	return (
		<Empty
			icon={<Music />}
			title={channelName ? t("shell.noBotIn", { channel: channelName }) : t("shell.noBotHere")}
			action={actions}
			className={place}
		>
			{t(bring ? "shell.bringBody" : "shell.noBotBody")}
			{pick}
		</Empty>
	)
}
