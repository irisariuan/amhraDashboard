"use client"
import { ClockIcon } from "@radix-ui/react-icons"
import { Cross2Icon, TrackNextIcon } from "@/components/shared/icons"
import { useState } from "react"
import { thumbnailFor } from "./video-card"
import { notify, undo } from "@/components/ui/toast"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { DateTimePicker } from "@/components/ui/date-time-picker"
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
import { failure, songKey } from "@/lib/api/songs"
import { isYoutubeVideoUrl, type ScheduledPlay } from "@/lib/api/types"
import { formatCountdown, formatScheduleDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { Notice } from "@/components/ui/notice"
import { Empty } from "@/components/ui/empty"
import { CalendarClock, CalendarX2, ListPlus } from "lucide-react"
import { Pill } from "@/components/ui/pill"

const ERROR_TEXT: Record<Exclude<ScheduleError, "refused">, MessageKey> = {
	not_connected: "schedule.error.notConnected",
	need_time: "schedule.error.needTime",
	not_found: "schedule.error.notFound",
	invalid: "schedule.error.invalid",
}

async function respond(t: T, playerId: string, entry: ScheduledPlay, action: "cancel" | "queue") {
	const cover = thumbnailFor(entry.url)
	const result = await respondToSchedule(playerId, entry.id, action)
	if (result === "done") {
		if (action === "queue") {
			notify.success(t("schedule.willPlayNext"), { description: entry.title, icon: <ListPlus />, cover })
		} else {
			notify.success(t("schedule.cancelled"), {
				description: entry.title,
				icon: <CalendarX2 />,
				cover,
				// Its time may have passed by then, which the bot says
				action: undo(t, () => void schedule(t, playerId, entry.url, entry.premiere ? undefined : entry.at, entry.queue)),
			})
		}
	} else if (result === "refused") {
		notify.error(t("common.saveFailed"), { description: failure(t).why, cover })
	} else {
		notify.error(t("schedule.tooLate"), { description: t("schedule.tooLateHint", { title: entry.title }), cover })
	}
	mutate(songKey(playerId))
}

/** Schedules a video and says when it plays, or why it can't */
async function schedule(t: T, playerId: string, url: string, at?: number, queue?: number) {
	const result = await addSchedule(playerId, url, at, queue)
	if ("error" in result) {
		notify.error(t("schedule.failed"), {
			description: result.error === "refused" ? failure(t).why : t(ERROR_TEXT[result.error]),
		})
		return false
	}
	const { entry } = result
	const when = formatScheduleDate(entry.at, t.lang)
	notify.success(t(entry.premiere && at === undefined ? "schedule.premiereScheduled" : "schedule.done", { when }), {
		description: entry.title,
		icon: <CalendarClock />,
		cover: thumbnailFor(entry.url),
		action: undo(t, () => void respond(t, playerId, entry, "cancel")),
	})
	mutate(songKey(playerId))
	return true
}

/**
 * Scheduled plays: a form to add one and the list of what is pending.
 *
 * A scheduled video interrupts whatever is playing at its time, after a
 * ten-second warning in Discord and here; the interrupted song resumes after.
 */
export function Schedules({
	playerId,
	schedules,
	isPlaying,
	queues,
}: {
	playerId: string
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
		// The picker's value has no zone; Date reads it in the viewer's, which is
		// what they meant when they picked it
		const at = time ? new Date(time).getTime() : undefined
		if (at !== undefined && at <= Date.now()) {
			notify.warning(t("toast.check"), { description: t(ERROR_TEXT.invalid) })
			return
		}
		setBusy(true)
		try {
			if (!(await schedule(t, playerId, url.trim(), at, Number(queue)))) return
			setUrl("")
			setTime("")
		} finally {
			setBusy(false)
		}
	}

	return (
		<div className="flex flex-col gap-3">
			<form onSubmit={submit} className="flex flex-col gap-2 rounded-xl border border-ink/10 bg-panel p-3">
				<Input
					placeholder={t("schedule.linkPlaceholder")}
					value={url}
					onChange={event => setUrl(event.target.value)}
					disabled={busy}
					autoComplete="off"
					aria-invalid={!!url && !validUrl}
				/>
				<div className="flex flex-wrap items-center gap-2">
					<DateTimePicker
						aria-label={t("schedule.timeLabel")}
						className="min-w-0 flex-1"
						value={time}
						onChange={setTime}
						disabled={busy}
					/>
					{queues.length > 1 && (
						<Select value={queue} onValueChange={setQueue} disabled={busy}>
							<SelectTrigger className="w-28" aria-label={t("schedule.queueLabel")}>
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
					<Button type="submit" disabled={!validUrl} loading={busy} icon={<ClockIcon className="mr-1.5" />}>
						{t("schedule.submit")}
					</Button>
				</div>
				<p className="text-xs text-zinc-500">
					{t("schedule.help")}
				</p>
			</form>

			{schedules.length === 0 ? (
				<Empty small icon={<CalendarClock />} title={t("schedule.empty")} />
			) : (
				<div className="flex flex-col gap-1">
					{schedules.map(entry => (
						<div
							key={entry.id}
							className={cn(
								"amhra-bare group flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-ink/5 active:bg-ink/5",
								entry.warning && "bg-amber-500/10",
							)}
						>
							<div className="min-w-0 flex-1">
								<a
									href={entry.url}
									target="_blank"
									rel="noreferrer"
									className="block truncate text-sm hover:text-sky-200 active:text-sky-300"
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
										<Pill plain tone="info" className="py-0">
											{t("schedule.premiereTag")}
										</Pill>
									)}
									{entry.queue !== undefined && entry.queue !== 1 && (
										<Pill plain className="py-0">
											{t("schedule.queueTag", { n: entry.queue })}
										</Pill>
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
											className="text-zinc-400"
											onClick={() => respond(t, playerId, entry, "queue")}
										>
											<TrackNextIcon />
										</Button>
									)}
									<Button
										variant="ghost"
										size="icon"
										title={t("common.cancel")}
										aria-label={t("common.cancel")}
										className="text-zinc-400 hover:text-red-300"
										onClick={() => respond(t, playerId, entry, "cancel")}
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
	playerId,
	schedules,
	isPlaying,
}: {
	playerId: string
	schedules: ScheduledPlay[]
	isPlaying: boolean
}) {
	const t = useT()
	const entry = schedules.find(s => s.warning)
	const now = useNow(!!entry, 250)
	if (!entry) return null

	return (
		<Notice
			live
			tone="warning"
			// On a cover it needs a ground of its own
			className="mb-4 in-data-over-cover:bg-[color-mix(in_srgb,var(--color-amber-400)_12%,var(--color-veil))]"
			icon={<ClockIcon />}
			title={entry.title}
			action={
				<>
					{isPlaying && (
						<Button size="sm" variant="secondary" onClick={() => respond(t, playerId, entry, "queue")}>
							{t("schedule.playNextInstead")}
						</Button>
					)}
					<Button size="sm" variant="destructive" onClick={() => respond(t, playerId, entry, "cancel")}>
						{isPlaying ? t("schedule.dontCutIn") : t("common.cancel")}
					</Button>
				</>
			}
		>
			{isPlaying ? t("schedule.cutsIn") : t("schedule.starts")}{" "}
			<span className="tabular-nums">{formatCountdown(entry.fireAt - now, t)}</span>
		</Notice>
	)
}
