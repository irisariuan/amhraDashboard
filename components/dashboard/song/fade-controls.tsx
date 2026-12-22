"use client"
import { MixerHorizontalIcon } from "@radix-ui/react-icons"
import { notify } from "@/components/ui/toast"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog"
import { editSong, songKey } from "@/lib/api/songs"
import { SongEditType, type SongReply } from "@/lib/api/types"
import { cn } from "@/lib/utils"
import { songFailed } from "./song-toasts"
import { ScrubBar } from "./scrub-bar"
import { useT } from "@/components/i18n/i18n-provider"
import { NumberDisplay } from "@/components/ui/number-display"

// The bot's bounds for SetCrossfade
const MAX_CROSSFADE_MS = 15_000
const MAX_SKIP_FADE_MS = 5_000

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`

/**
 * Per-guild crossfade and skip fade. Only the bot's Rust voice path can mix
 * two tracks, so elsewhere the controls are shown but disabled rather than
 * accepting a value that would be silently ignored.
 */
export function FadeControls({ data, guildId }: { data: SongReply; guildId: string }) {
	const t = useT()
	async function set(detail: { crossfadeMs?: number; skipFadeMs?: number }) {
		if (!(await editSong(guildId, SongEditType.SetCrossfade, detail))) {
			songFailed(t, "fade.failed", () => void set(detail))
		}
		await mutate(songKey(guildId))
	}

	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className={cn(data.canCrossfade && data.crossfadeMs > 0 && "text-sky-300")}
					title={t("fade.title")}
					aria-label={t("fade.title")}
				>
					<MixerHorizontalIcon />
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t("fade.title")}</DialogTitle>
					<DialogDescription>
						{data.canCrossfade
							? t("fade.description")
							: t("fade.needsRust")}
					</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-4 pt-2">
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
							sparks
							onRelease={v => set({ crossfadeMs: Math.round(v / 100) * 100 })}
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
							sparks
							onRelease={v => set({ skipFadeMs: Math.round(v / 100) * 100 })}
							formatter={seconds}
						/>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	)
}
