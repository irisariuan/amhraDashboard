"use client"
import { MixerHorizontalIcon } from "@radix-ui/react-icons"
import { mutate } from "swr"
import { useT } from "@/components/i18n/i18n-provider"
import { Toggle } from "@/components/shared/toggle"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog"
import { NumberDisplay } from "@/components/ui/number-display"
import { editSong, songKey } from "@/lib/api/songs"
import { SongEditType, type SongReply } from "@/lib/api/types"
import { cn } from "@/lib/utils"
import { ScrubBar } from "./scrub-bar"
import { songFailed } from "./song-toasts"
import { SpeedFields, times, useSpeed } from "./speed-controls"

// The bot's bounds for SetCrossfade
const MAX_CROSSFADE_MS = 15_000
const MAX_SKIP_FADE_MS = 5_000

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`

/**
 * How this server's player plays, in one dialog: loop, radio, skipping
 * non-music parts, crossfade and speed. Its button is coloured while any of
 * them is on, names them, and shows a speed other than 1. Only the bot's Rust voice path can mix two tracks or change
 * speed, so elsewhere those are shown but disabled rather than accepting a
 * value that would be silently ignored.
 */
export function PlayerSettings({ data, playerId }: { data: SongReply; playerId: string }) {
	const t = useT()
	// Out here, as a speed picked just before the dialog closes is still to be sent
	const { speed, openChange, ...speedFields } = useSpeed(data, playerId)
	const sped = speedFields.enabled && speed !== 1
	const on = [
		data.loop && t("player.loop"),
		data.autoSuggest && t("player.radio"),
		data.autoSkip && t("settings.startAutoSkip"),
		data.canCrossfade && data.crossfadeMs > 0 && `${t("fade.title")} ${seconds(data.crossfadeMs)}`,
		sped && t("speed.title") + " " + times(speed),
	].filter(Boolean)
	const name = on.length ? t("player.settingsOn", { on: on.join(" · ") }) : t("player.settings")

	// The switch itself shows that it went through, so only a failure is said
	async function setLoop(loop: boolean) {
		if (!(await editSong(playerId, SongEditType.Loop, { loop }))) {
			songFailed(t, "player.actionFailed", () => void setLoop(loop), { what: t("player.loop") })
		}
		await mutate(songKey(playerId))
	}
	async function setRadio(autoSuggest: boolean) {
		if (!(await editSong(playerId, SongEditType.AutoSuggest, { autoSuggest }))) {
			songFailed(t, "player.actionFailed", () => void setRadio(autoSuggest), { what: t("player.radio") })
		}
		await mutate(songKey(playerId))
	}
	async function setAutoSkip(autoSkip: boolean) {
		if (!(await editSong(playerId, SongEditType.AutoSkip, { autoSkip }))) {
			songFailed(t, "player.actionFailed", () => void setAutoSkip(autoSkip), { what: t("settings.startAutoSkip") })
		}
		await mutate(songKey(playerId))
	}
	async function setFade(detail: { crossfadeMs?: number; skipFadeMs?: number }) {
		if (!(await editSong(playerId, SongEditType.SetCrossfade, detail))) {
			songFailed(t, "fade.failed", () => void setFade(detail))
		}
		await mutate(songKey(playerId))
	}

	return (
		<Dialog onOpenChange={openChange}>
			<DialogTrigger asChild>
				<Button
					variant="ghost"
					className={cn("min-w-10 px-2 text-xs tabular-nums", on.length > 0 && "text-sky-300")}
					title={name}
					aria-label={name}
				>
					<MixerHorizontalIcon />
					{sped && times(speed)}
				</Button>
			</DialogTrigger>
			{/* Only the settings scroll, so the edge, the title and the close button stay put */}
			<DialogContent className="grid-rows-[auto_minmax(0,1fr)] overflow-clip pb-0">
				<DialogHeader>
					<DialogTitle>{t("player.settings")}</DialogTitle>
					<DialogDescription>{t("player.settingsHint")}</DialogDescription>
				</DialogHeader>
				<div className="-mx-6 flex min-w-0 flex-col divide-y divide-ink/5 overflow-x-hidden overflow-y-auto overscroll-contain border-t border-ink/5 px-6 pb-6">
					<Toggle label={t("player.loop")} description={t("settings.startLoopHint")} checked={data.loop} onChange={v => void setLoop(v)} />
					<Toggle label={t("player.radio")} description={t("player.radioHint")} checked={data.autoSuggest} onChange={v => void setRadio(v)} />
					{/* A bot from before it could be set from here does not say */}
					{data.autoSkip !== undefined && (
						<Toggle
							label={t("settings.startAutoSkip")}
							description={t("settings.startAutoSkipHint")}
							checked={data.autoSkip}
							onChange={v => void setAutoSkip(v)}
						/>
					)}
					<Group title={t("fade.title")} hint={t(data.canCrossfade ? "fade.description" : "fade.needsRust")}>
						<div className="flex flex-col gap-1 text-sm">
							<span className="flex justify-between">
								{t("fade.between")}
								<NumberDisplay className="text-zinc-400" value={data.crossfadeMs} format={seconds} />
							</span>
							<ScrubBar
								label={t("fade.betweenLabel")}
								now={data.crossfadeMs}
								totalValue={MAX_CROSSFADE_MS}
								enabled={data.canCrossfade}
								scrolls
								sparks
								onRelease={v => setFade({ crossfadeMs: Math.round(v / 100) * 100 })}
								formatter={seconds}
							/>
						</div>
						<div className="flex flex-col gap-1 text-sm">
							<span className="flex justify-between">
								{t("fade.skipping")}
								<NumberDisplay className="text-zinc-400" value={data.skipFadeMs} format={seconds} />
							</span>
							<ScrubBar
								label={t("fade.skippingLabel")}
								now={data.skipFadeMs}
								totalValue={MAX_SKIP_FADE_MS}
								enabled={data.canCrossfade}
								scrolls
								sparks
								onRelease={v => setFade({ skipFadeMs: Math.round(v / 100) * 100 })}
								formatter={seconds}
							/>
						</div>
					</Group>
					<Group title={t("speed.title")} hint={t(speedFields.enabled ? "speed.description" : "speed.needsRust")}>
						<SpeedFields {...speedFields} />
					</Group>
				</div>
			</DialogContent>
		</Dialog>
	)
}

/** A setting that takes more than a switch, named like the switches above it */
function Group({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
	return (
		<section className="flex flex-col gap-3 py-4 last:pb-0">
			<div>
				<h3 className="font-medium">{title}</h3>
				<p className="text-sm text-zinc-500">{hint}</p>
			</div>
			{children}
		</section>
	)
}
