"use client"
import { useState } from "react"
import { useSWRConfig } from "swr"
import { useT } from "@/components/i18n/i18n-provider"
import { notify, retry } from "@/components/ui/toast"
import { joinChannel, type JoinError } from "@/lib/api/join"
import { getPlayers } from "@/lib/api/players"
import type { PlayerChoice, PlayerList } from "@/lib/api/types"
import type { MessageKey } from "@/lib/i18n/translate"

const ERROR_TEXT: Record<JoinError, MessageKey> = {
	"other-channel": "join.error.other-channel",
	blocked: "player.refused.blocked",
	"command-off": "player.refused.command-off",
	"no-channel": "join.error.no-channel",
	"no-access": "join.error.no-access",
	busy: "join.error.busy",
	"no-voice": "join.error.no-voice",
	failed: "join.error.failed",
}
/** Trying again changes nothing about these */
const FINAL = new Set<JoinError>(["other-channel", "blocked", "command-off", "no-channel"])

export interface JoinTarget {
	guildId: string
	channelId: string
	channelName: string | null
}

/** Sends a bot to a voice channel, and gives `onJoined` its player once the list has it. */
export function useJoin(onJoined: (player: PlayerChoice) => void) {
	const t = useT()
	const { mutate } = useSWRConfig()
	/** The channel a bot is on its way to */
	const [joining, setJoining] = useState<string | null>(null)

	/** Whether the bot is in and its player given to `onJoined` */
	async function join(target: JoinTarget): Promise<boolean> {
		const refused = (error: JoinError) => {
			notify.error(target.channelName ? t("join.failedIn", { channel: target.channelName }) : t("join.failed"), {
				description: t(ERROR_TEXT[error]),
				action: FINAL.has(error) ? undefined : retry(t, () => void join(target)),
			})
			return false
		}
		setJoining(target.channelId)
		try {
			const result = await joinChannel(target.guildId, target.channelId)
			void mutate("/api/joinable")
			if ("error" in result) return refused(result.error)
			// Discord may tell the bot of its new seat a moment after it is in
			for (let tries = 0; tries < 8; tries++) {
				if (tries) await new Promise(resolve => setTimeout(resolve, 1000))
				const list = await mutate<PlayerList>("/api/players", getPlayers()).catch(() => undefined)
				const player = list?.content.find(({ id }) => id === result.id)
				if (player) {
					onJoined(player)
					return true
				}
			}
			// It left again, or its player never came
			return refused("failed")
		} finally {
			setJoining(null)
		}
	}
	return { joining, join }
}
