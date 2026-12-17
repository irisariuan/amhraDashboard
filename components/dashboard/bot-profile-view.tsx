"use client"
import { useRef, useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import {
	ACTIVITY_KINDS,
	type ActivityKind,
	type BotProfileHelper,
	BotProfileUnsupported,
	getBotProfile,
	imageDataUrl,
	PRESENCE_STATUSES,
	type Presence,
	type PresenceStatus,
	PRESET_AVATARS,
	type ProfileChange,
	type SaveError,
	savePresence,
	saveProfile,
} from "@/lib/api/botProfile"
import { cn } from "@/lib/utils"
import { Card } from "./overview-parts"

/**
 * Bot profile: how the main bot and its helpers show in Discord. The dot by
 * the name and the line under it apply at once and stay after a restart.
 * Name, avatar and banner go straight to Discord, which allows a name change
 * only twice an hour.
 *
 * Every word a person reads is in TEXT, so the page can be translated by
 * swapping that one object.
 */
export const TEXT = {
	title: "Bot profile",
	intro:
		"Choose how Amhra and its helpers look in Discord. Status and activity change right away and stay after a restart.",
	loading: "Loading…",
	loadFailed: "Could not load the bot profile.",
	oldBot: "The bot is too old for this page. Update it first.",
	forbidden: "You need the Bot profile permission for this page.",
	mainBot: "Main bot",
	allHelpers: "All helpers",
	allHelpersHint: "Every helper shows this, unless it has its own below.",
	helpers: "Helpers",
	noHelpers: "No helper bots are added yet. Add them on the Overview page.",
	helperOffline: "Offline: changes apply when it logs in.",
	status: {
		online: "Online",
		idle: "Idle",
		dnd: "Do not disturb",
		invisible: "Invisible",
	} satisfies Record<PresenceStatus, string>,
	statusLabel: "Status",
	activityLabel: "Activity",
	activityNone: "No activity",
	kind: {
		playing: "Playing",
		listening: "Listening to",
		watching: "Watching",
		competing: "Competing in",
		streaming: "Streaming",
		custom: "Custom status",
	} satisfies Record<ActivityKind, string>,
	activityText: "Text",
	activityTextPlaceholder: "/play to start music",
	streamUrl: "Twitch or YouTube link",
	streamUrlHint: "Discord only shows Streaming with a Twitch or YouTube link.",
	save: "Save",
	saved: "Saved",
	resetMain: "Back to default",
	resetHelper: "Use the shared status",
	ownStatus: "Give this helper its own status",
	hasOwn: "Has its own status",
	usesShared: "Shows the shared status",
	nameLabel: "Name",
	nameHint: "2 to 32 characters. Discord allows two changes an hour.",
	avatarLabel: "Avatar",
	bannerLabel: "Banner",
	upload: "Upload picture",
	remove: "Remove",
	presets: "Ready-made avatars",
	preview: "How it looks",
	edit: "Edit",
	close: "Close",
	errors: {
		"bad-request": "Discord would not take that. Check the text and link.",
		"rate-limited": "Discord says too many changes. Try again later.",
		"discord-refused": "Discord refused the change.",
		"not-found": "That bot is gone. Reload the page.",
		failed: "Could not save. Check the bot's log.",
		"not-an-image": "Pick a PNG, JPEG, GIF or WebP picture.",
		"too-big": "That picture is over 10 MB.",
	},
	retryIn: (seconds: number) => `Try again in ${Math.ceil(seconds / 60)} min.`,
}

const STATUS_DOT: Record<PresenceStatus, string> = {
	online: "bg-emerald-500",
	idle: "bg-amber-400",
	dnd: "bg-red-500",
	invisible: "bg-zinc-500",
}

function errorText(error: SaveError): string {
	const base = TEXT.errors[error.error]
	const detail = error.message ? ` ${error.message}` : ""
	const wait = error.retryAfter ? ` ${TEXT.retryIn(error.retryAfter)}` : ""
	return `${base}${detail}${wait}`
}

/** The line under a name, as Discord writes it. */
function activityLine(presence: Presence | null): string | null {
	const activity = presence?.activity
	if (!activity?.text.trim()) return null
	if (activity.kind === "custom") return activity.text
	return `${TEXT.kind[activity.kind]} ${activity.text}`
}

/** A member-list row: avatar, status dot, name, activity. */
function PresencePreview({
	name,
	avatarUrl,
	presence,
	size = "md",
}: {
	name: string
	avatarUrl: string | null
	presence: Presence | null
	size?: "sm" | "md"
}) {
	const status = presence?.status ?? "online"
	const line = activityLine(presence)
	const box = size === "sm" ? "h-9 w-9" : "h-12 w-12"
	return (
		<div className="flex min-w-0 items-center gap-3">
			<div className={cn("relative shrink-0", box)}>
				{avatarUrl ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={avatarUrl} alt="" className={cn("rounded-full object-cover", box)} />
				) : (
					<div className={cn("grid place-items-center rounded-full bg-zinc-700 text-sm font-semibold", box)}>
						{name.slice(0, 1).toUpperCase()}
					</div>
				)}
				<span
					aria-label={TEXT.status[status]}
					title={TEXT.status[status]}
					className={cn(
						"absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full ring-[3px] ring-zinc-900",
						STATUS_DOT[status],
					)}
				/>
			</div>
			<div className="min-w-0">
				<div className="truncate text-sm font-medium text-zinc-100">{name}</div>
				{line && <div className="truncate text-xs text-zinc-400">{line}</div>}
			</div>
		</div>
	)
}

const NONE = "none"

/** Status buttons, activity kind, text and (for streaming) link, with Save. */
function PresenceEditor({
	value,
	onSave,
	onReset,
	resetLabel,
	idPrefix,
}: {
	value: Presence | null
	onSave: (presence: Presence) => Promise<boolean>
	onReset?: () => Promise<boolean>
	resetLabel?: string
	idPrefix: string
}) {
	const [status, setStatus] = useState<PresenceStatus>(value?.status ?? "online")
	const [kind, setKind] = useState<ActivityKind | typeof NONE>(value?.activity?.kind ?? NONE)
	const [text, setText] = useState(value?.activity?.text ?? "")
	const [url, setUrl] = useState(value?.activity?.url ?? "")
	const [busy, setBusy] = useState(false)

	const draft: Presence = {
		status,
		activity:
			kind === NONE || !text.trim()
				? null
				: { kind, text: text.trim(), ...(kind === "streaming" && url.trim() ? { url: url.trim() } : {}) },
	}

	async function run(action: () => Promise<boolean>) {
		setBusy(true)
		const ok = await action()
		setBusy(false)
		if (ok) toast(TEXT.saved)
	}

	return (
		<div className="space-y-3">
			<fieldset>
				<legend className="mb-1.5 text-xs font-medium text-zinc-400">{TEXT.statusLabel}</legend>
				<div className="flex flex-wrap gap-1.5">
					{PRESENCE_STATUSES.map(option => (
						<button
							key={option}
							type="button"
							aria-pressed={status === option}
							onClick={() => setStatus(option)}
							className={cn(
								"flex h-8 items-center gap-2 rounded-lg border px-3 text-xs transition-colors",
								status === option
									? "border-white/30 bg-white/10 text-white"
									: "border-white/10 text-zinc-400 hover:bg-white/5 hover:text-white",
							)}
						>
							<span className={cn("h-2.5 w-2.5 rounded-full", STATUS_DOT[option])} />
							{TEXT.status[option]}
						</button>
					))}
				</div>
			</fieldset>
			<div className="grid gap-2 sm:grid-cols-[11rem_1fr]">
				<div>
					<Label htmlFor={`${idPrefix}-kind`} className="mb-1.5 block text-xs text-zinc-400">
						{TEXT.activityLabel}
					</Label>
					<Select value={kind} onValueChange={v => setKind(v as ActivityKind | typeof NONE)}>
						<SelectTrigger id={`${idPrefix}-kind`}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={NONE}>{TEXT.activityNone}</SelectItem>
							{ACTIVITY_KINDS.map(option => (
								<SelectItem key={option} value={option}>
									{TEXT.kind[option]}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				{kind !== NONE && (
					<div>
						<Label htmlFor={`${idPrefix}-text`} className="mb-1.5 block text-xs text-zinc-400">
							{TEXT.activityText}
						</Label>
						<Input
							id={`${idPrefix}-text`}
							value={text}
							maxLength={128}
							placeholder={TEXT.activityTextPlaceholder}
							onChange={e => setText(e.target.value)}
						/>
					</div>
				)}
			</div>
			{kind === "streaming" && (
				<div>
					<Label htmlFor={`${idPrefix}-url`} className="mb-1.5 block text-xs text-zinc-400">
						{TEXT.streamUrl}
					</Label>
					<Input
						id={`${idPrefix}-url`}
						value={url}
						type="url"
						placeholder="https://twitch.tv/…"
						onChange={e => setUrl(e.target.value)}
					/>
					<p className="mt-1 text-xs text-zinc-500">{TEXT.streamUrlHint}</p>
				</div>
			)}
			<div className="flex flex-wrap gap-2">
				<Button size="sm" disabled={busy} onClick={() => run(() => onSave(draft))}>
					{TEXT.save}
				</Button>
				{onReset && (
					<Button size="sm" variant="outline" disabled={busy} onClick={() => run(onReset)}>
						{resetLabel}
					</Button>
				)}
			</div>
		</div>
	)
}

/** Name, avatar (upload, preset or remove) and optionally banner. */
function ProfileEditor({
	target,
	username,
	withBanner,
	onSaved,
}: {
	target: string
	username: string | null
	withBanner?: boolean
	onSaved: () => void
}) {
	const [name, setName] = useState(username ?? "")
	const [busy, setBusy] = useState(false)
	const avatarInput = useRef<HTMLInputElement>(null)
	const bannerInput = useRef<HTMLInputElement>(null)

	async function send(change: ProfileChange) {
		setBusy(true)
		const error = await saveProfile(target, change)
		setBusy(false)
		if (error) {
			toast(errorText(error))
			return
		}
		toast(TEXT.saved)
		onSaved()
	}

	async function fromBlob(blob: Blob, field: "avatar" | "banner") {
		try {
			await send({ [field]: await imageDataUrl(blob) })
		} catch (error) {
			const key = (error as Error).message
			toast(key === "too-big" ? TEXT.errors["too-big"] : TEXT.errors["not-an-image"])
		}
	}

	async function preset(src: string) {
		const res = await fetch(src)
		if (res.ok) await fromBlob(await res.blob(), "avatar")
	}

	return (
		<div className="space-y-4">
			<div>
				<Label htmlFor={`${target}-name`} className="mb-1.5 block text-xs text-zinc-400">
					{TEXT.nameLabel}
				</Label>
				<div className="flex gap-2">
					<Input
						id={`${target}-name`}
						value={name}
						minLength={2}
						maxLength={32}
						onChange={e => setName(e.target.value)}
					/>
					<Button
						size="sm"
						variant="outline"
						className="h-9"
						disabled={busy || name.trim().length < 2 || name.trim() === username}
						onClick={() => send({ username: name.trim() })}
					>
						{TEXT.save}
					</Button>
				</div>
				<p className="mt-1 text-xs text-zinc-500">{TEXT.nameHint}</p>
			</div>
			<div>
				<div className="mb-1.5 text-xs font-medium text-zinc-400">{TEXT.avatarLabel}</div>
				<div className="flex flex-wrap gap-2">
					<Button size="sm" variant="outline" disabled={busy} onClick={() => avatarInput.current?.click()}>
						{TEXT.upload}
					</Button>
					<Button size="sm" variant="outline" disabled={busy} onClick={() => send({ avatar: null })}>
						{TEXT.remove}
					</Button>
					<input
						ref={avatarInput}
						type="file"
						accept="image/png,image/jpeg,image/gif,image/webp"
						className="hidden"
						onChange={e => {
							const file = e.target.files?.[0]
							e.target.value = ""
							if (file) void fromBlob(file, "avatar")
						}}
					/>
				</div>
				<div className="mt-2 text-xs text-zinc-500">{TEXT.presets}</div>
				<div className="mt-1.5 flex flex-wrap gap-2">
					{PRESET_AVATARS.map(avatar => (
						<button
							key={avatar.name}
							type="button"
							disabled={busy}
							title={avatar.name}
							aria-label={avatar.name}
							onClick={() => preset(avatar.src)}
							className="h-10 w-10 overflow-hidden rounded-full ring-white/40 transition hover:ring-2 focus-visible:ring-2 disabled:opacity-50"
						>
							{/* eslint-disable-next-line @next/next/no-img-element */}
							<img src={avatar.src} alt="" className="h-full w-full" />
						</button>
					))}
				</div>
			</div>
			{withBanner && (
				<div>
					<div className="mb-1.5 text-xs font-medium text-zinc-400">{TEXT.bannerLabel}</div>
					<div className="flex flex-wrap gap-2">
						<Button size="sm" variant="outline" disabled={busy} onClick={() => bannerInput.current?.click()}>
							{TEXT.upload}
						</Button>
						<Button size="sm" variant="outline" disabled={busy} onClick={() => send({ banner: null })}>
							{TEXT.remove}
						</Button>
						<input
							ref={bannerInput}
							type="file"
							accept="image/png,image/jpeg,image/gif,image/webp"
							className="hidden"
							onChange={e => {
								const file = e.target.files?.[0]
								e.target.value = ""
								if (file) void fromBlob(file, "banner")
							}}
						/>
					</div>
				</div>
			)}
		</div>
	)
}

function HelperRow({
	helper,
	shared,
	onChanged,
}: {
	helper: BotProfileHelper
	shared: Presence | null
	onChanged: () => void
}) {
	const [open, setOpen] = useState(false)
	// What the box shows until the saved value catches up
	const [ownChoice, setOwn] = useState<boolean | null>(null)
	const own = ownChoice ?? helper.presence !== null
	const name = helper.username ?? helper.label ?? helper.id
	const shown = helper.presence ?? shared

	return (
		<li className="rounded-lg border border-white/10 p-3">
			<div className="flex items-center justify-between gap-3">
				<div className="min-w-0">
					<PresencePreview name={name} avatarUrl={helper.avatarUrl} presence={shown} size="sm" />
					<div className="mt-1 pl-12 text-xs text-zinc-500">
						{helper.presence ? TEXT.hasOwn : TEXT.usesShared}
						{helper.state !== "online" && ` · ${TEXT.helperOffline}`}
					</div>
				</div>
				<Button size="sm" variant="outline" onClick={() => setOpen(!open)} aria-expanded={open}>
					{open ? TEXT.close : TEXT.edit}
				</Button>
			</div>
			{open && (
				<div className="mt-4 space-y-5 border-t border-white/10 pt-4">
					<label className="flex items-center gap-2 text-sm text-zinc-300">
						<input
							type="checkbox"
							checked={own}
							onChange={async e => {
								const next = e.target.checked
								setOwn(next)
								// Turning it off goes back to the shared status at once
								if (!next && helper.presence) {
									const error = await savePresence(helper.id, null)
									if (error) toast(errorText(error))
									else setOwn(null)
									onChanged()
								}
							}}
						/>
						{TEXT.ownStatus}
					</label>
					{own && (
						<PresenceEditor
							key={JSON.stringify(helper.presence ?? shared)}
							idPrefix={`helper-${helper.id}`}
							value={helper.presence ?? shared}
							onSave={async presence => {
								const error = await savePresence(helper.id, presence)
								if (error) toast(errorText(error))
								onChanged()
								return !error
							}}
						/>
					)}
					{helper.state === "online" && (
						<ProfileEditor
							key={helper.username}
							target={helper.id}
							username={helper.username}
							onSaved={onChanged}
						/>
					)}
				</div>
			)}
		</li>
	)
}

export function BotProfileView() {
	const { data, error, isLoading, mutate } = useSWR("/api/admin/botProfile", getBotProfile, {
		shouldRetryOnError: false,
	})
	// Discord takes a moment to hand out a new avatar's address
	const refresh = () => {
		void mutate()
		setTimeout(() => void mutate(), 2500)
	}

	if (isLoading) return <p className="text-sm text-zinc-500">{TEXT.loading}</p>
	if (error || !data) {
		const text =
			error instanceof BotProfileUnsupported
				? error.reason === "old-bot"
					? TEXT.oldBot
					: TEXT.forbidden
				: TEXT.loadFailed
		return <p className="text-sm text-red-400">{text}</p>
	}

	const save = (target: string) => async (presence: Presence | null) => {
		const failure = await savePresence(target, presence)
		if (failure) toast(errorText(failure))
		await mutate()
		return !failure
	}

	return (
		<div className="mx-auto max-w-5xl space-y-6">
			<div>
				<h2 className="text-xl font-semibold">{TEXT.title}</h2>
				<p className="mt-1 text-sm text-zinc-400">{TEXT.intro}</p>
			</div>

			<Card title={TEXT.mainBot}>
				{data.main.bannerUrl && (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={data.main.bannerUrl} alt="" className="mb-4 h-24 w-full rounded-lg object-cover" />
				)}
				<div className="mb-5">
					<PresencePreview
						name={data.main.username ?? "Amhra"}
						avatarUrl={data.main.avatarUrl}
						presence={data.main.presence}
					/>
				</div>
				<div className="grid gap-6 lg:grid-cols-2">
					<PresenceEditor
						key={JSON.stringify(data.main.presence)}
						idPrefix="main"
						value={data.main.presence}
						onSave={save("main")}
						onReset={() => save("main")(null)}
						resetLabel={TEXT.resetMain}
					/>
					<ProfileEditor
						key={data.main.username}
						target="main"
						username={data.main.username}
						withBanner
						onSaved={refresh}
					/>
				</div>
			</Card>

			<Card title={TEXT.helpers}>
				{data.helpers.length === 0 ? (
					<p className="text-sm text-zinc-500">{TEXT.noHelpers}</p>
				) : (
					<div className="space-y-6">
						<div>
							<h4 className="text-sm font-semibold text-zinc-200">{TEXT.allHelpers}</h4>
							<p className="mb-3 text-xs text-zinc-500">{TEXT.allHelpersHint}</p>
							<PresenceEditor
								key={JSON.stringify(data.helpersPresence)}
								idPrefix="helpers"
								value={data.helpersPresence}
								onSave={save("helpers")}
								onReset={() => save("helpers")(null)}
								resetLabel={TEXT.resetMain}
							/>
						</div>
						<ul className="space-y-2">
							{data.helpers.map(helper => (
								<HelperRow
									key={helper.id}
									helper={helper}
									shared={data.helpersPresence}
									onChanged={refresh}
								/>
							))}
						</ul>
					</div>
				)}
			</Card>
		</div>
	)
}
