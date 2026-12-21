"use client"
import { ClockIcon, Cross2Icon, TrackNextIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { toast } from "sonner"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { useNow } from "@/hooks/use-now"
import { addSchedule, respondToSchedule, type ScheduleError } from "@/lib/api/schedule"
import { songKey } from "@/lib/api/songs"
import { isYoutubeVideoUrl, type ScheduledPlay } from "@/lib/api/types"
import { formatCountdown, formatScheduleDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"

const ERROR_TEXT: Record<ScheduleError, MessageKey> = {
	not_connected: "schedule.error.notConnected",
	need_time: "schedule.error.needTime",
	not_found: "schedule.error.notFound",
	invalid: "schedule.error.invalid",
}

async function respond(t: T, guildId: string, entry: ScheduledPlay, action: "cancel" | "queue") {
	if (await respondToSchedule(guildId, entry.id, action)) {
		toast(
			action === "queue"
				? t("schedule.willPlayNext", { title: entry.title })
				: t("schedule.cancelled", { title: entry.title }),
		)
	} else {
		toast(t("schedule.tooLate"))
	}
	mutate(songKey(guildId))
}

/**
 * Scheduled plays: a form to add one and the list of what is pending.
 *
 * A scheduled video interrupts whatever is playing at its time, after a
 * ten-second warning in Discord and here; the interrupted song resumes after.
 */
export function Schedules({
	guildId,
	schedules,
	isPlaying,
	queues,
}: {
	guildId: string
	schedules: ScheduledPlay[]
	isPlaying: boolean
	/** The guild's queues by id; the choice is offered once there is more than one */
	queues: string[]
}) {
	const t = useT()
	const [url, setUrl] = useState("")
	const [chosenQueue, setQueue] = useState("1")
	// A queue that has gone falls back to queue 1
	const queue = queues.includes(chosenQueue) ? chosenQueue : "1"
	const [time, setTime] = useState("")
	const [busy, setBusy] = useState(false)
	const now = useNow(schedules.length > 0)

	const validUrl = isYoutubeVideoUrl(url)

	async function submit(event: React.FormEvent) {
		event.preventDefault()
		if (!validUrl || busy) return
		// datetime-local has no zone; Date reads it in the viewer's, which is
		// what they meant when they picked it
		const at = time ? new Date(time).getTime() : undefined
		if (at !== undefined && at <= Date.now()) {
			toast(t(ERROR_TEXT.invalid))
			return
		}
		setBusy(true)
		try {
			const result = await addSchedule(guildId, url.trim(), at, Number(queue))
			if ("error" in result) {
				toast(t(ERROR_TEXT[result.error]))
				return
			}
			toast(
				result.entry.premiere && at === undefined
					? t("schedule.premiereScheduled", { when: formatScheduleDate(result.entry.at, t.lang) })
					: t("schedule.scheduled", {
							title: result.entry.title,
							when: formatScheduleDate(result.entry.at, t.lang),
						}),
			)
			setUrl("")
			setTime("")
			mutate(songKey(guildId))
		} finally {
			setBusy(false)
		}
	}

	return (
		<div className="flex flex-col gap-3">
			<form onSubmit={submit} className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/5 p-3">
				<Input
					placeholder={t("schedule.linkPlaceholder")}
					className="bg-white/5 border-white/10"
					value={url}
					onChange={event => setUrl(event.target.value)}
					disabled={busy}
					autoComplete="off"
				/>
				<div className="flex flex-wrap items-center gap-2">
					<Input
						type="datetime-local"
						aria-label={t("schedule.timeLabel")}
						className="min-w-0 flex-1 bg-white/5 border-white/10 [color-scheme:dark]"
						value={time}
						onChange={event => setTime(event.target.value)}
						disabled={busy}
					/>
					{queues.length > 1 && (
						<Select value={queue} onValueChange={setQueue} disabled={busy}>
							<SelectTrigger className="w-28 border-white/10 bg-white/5" aria-label={t("schedule.queueLabel")}>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{queues.map(id => (
									<SelectItem key={id} value={id}>
										{t("tracks.queueN", { n: id })}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
					<Button type="submit" disabled={!validUrl} loading={busy}>
						<ClockIcon className="mr-1.5" />
						{t("schedule.submit")}
					</Button>
				</div>
				<p className="text-xs text-zinc-500">
					{t("schedule.help")}
				</p>
			</form>

			{schedules.length === 0 ? (
				<p className="text-zinc-500 italic text-sm px-2 py-6 text-center">
					{t("schedule.empty")}
				</p>
			) : (
				<div className="flex flex-col gap-1">
					{schedules.map(entry => (
						<div
							key={entry.id}
							className={cn(
								"group flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/5 active:bg-white/5",
								entry.warning && "bg-amber-500/10",
							)}
						>
							<div className="flex-1 min-w-0 overflow-hidden">
								<a
									href={entry.url}
									target="_blank"
									rel="noreferrer"
									className="block truncate text-sm hover:text-indigo-300 active:text-indigo-300"
								>
									{entry.title}
								</a>
								<span className="flex flex-wrap items-center gap-x-1.5 text-xs text-zinc-500">
									<span>{formatScheduleDate(entry.fireAt, t.lang)}</span>
									<span>·</span>
									<span className={cn("tabular-nums", entry.warning && "text-amber-300")}>
										{entry.starting ? t("schedule.starting") : formatCountdown(entry.fireAt - now, t)}
									</span>
									{entry.premiere && (
										<span className="text-[10px] uppercase tracking-wide text-indigo-400">
											{t("schedule.premiereTag")}
										</span>
									)}
									{entry.queue !== undefined && entry.queue !== 1 && (
										<span className="text-[10px] uppercase tracking-wide text-zinc-400">
											{t("schedule.queueTag", { n: entry.queue })}
										</span>
									)}
								</span>
							</div>
							{!entry.starting && (
								<>
									{isPlaying && (
										<Button
											variant="ghost"
											size="icon"
											title={t("schedule.playNextInstead")}
											aria-label={t("schedule.playNextInstead")}
											className="text-zinc-400 hover:text-indigo-300 active:bg-accent active:text-indigo-300"
											onClick={() => respond(t, guildId, entry, "queue")}
										>
											<TrackNextIcon />
										</Button>
									)}
									<Button
										variant="ghost"
										size="icon"
										title={t("common.cancel")}
										aria-label={t("common.cancel")}
										className="text-zinc-400 hover:text-red-400 active:bg-accent active:text-red-400"
										onClick={() => respond(t, guildId, entry, "cancel")}
									>
										<Cross2Icon />
									</Button>
								</>
							)}
						</div>
					))}
				</div>
			)}
		</div>
	)
}

/**
 * The ten-second warning, shown over the whole player so it is seen whichever
 * tab is open. Mirrors the buttons the bot posts in Discord.
 */
export function ScheduleBanner({
	guildId,
	schedules,
	isPlaying,
}: {
	guildId: string
	schedules: ScheduledPlay[]
	isPlaying: boolean
}) {
	const t = useT()
	const entry = schedules.find(s => s.warning)
	const now = useNow(!!entry, 250)
	if (!entry) return null

	return (
		<div
			role="alert"
			className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3"
		>
			<ClockIcon className="h-5 w-5 flex-none text-amber-300" />
			<p className="min-w-0 flex-1 text-sm">
				<span className="font-medium text-amber-100">{entry.title}</span>{" "}
				<span className="text-amber-200/80">
					{isPlaying ? t("schedule.cutsIn") : t("schedule.starts")}{" "}
					<span className="tabular-nums">{formatCountdown(entry.fireAt - now, t)}</span>
				</span>
			</p>
			<div className="flex gap-2">
				{isPlaying && (
					<Button size="sm" variant="secondary" onClick={() => respond(t, guildId, entry, "queue")}>
						{t("schedule.playNextInstead")}
					</Button>
				)}
				<Button size="sm" variant="destructive" onClick={() => respond(t, guildId, entry, "cancel")}>
					{isPlaying ? t("schedule.dontCutIn") : t("common.cancel")}
				</Button>
			</div>
		</div>
	)
}
