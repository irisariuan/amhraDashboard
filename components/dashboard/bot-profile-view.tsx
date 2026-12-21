"use client"
import { useRef, useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { useT } from "@/components/i18n/i18n-provider"
import { hasMessage, type T } from "@/lib/i18n/translate"
import { Card } from "./overview-parts"
import { LoadingBlock } from "@/components/shared/spinner"
import { SlideHighlight } from "@/components/shared/slide-highlight"

/**
 * Bot profile: how the main bot and its helpers show in Discord. The dot by
 * the name and the line under it apply at once and stay after a restart.
 * Name, avatar and banner go straight to Discord, which allows a name change
 * only twice an hour.
 */
const STATUS_DOT: Record<PresenceStatus, string> = {
	online: "bg-emerald-500",
	idle: "bg-amber-400",
	dnd: "bg-red-500",
	invisible: "bg-zinc-500",
}

/** A ready-made avatar's colour name in the page's language; the file name if there is none. */
function avatarLabel(t: T, name: string): string {
	const key = `botProfile.avatar.${name.replace(/^\d+-/, "")}`
	return hasMessage(key) ? t(key) : name
}

function errorText(t: T, error: SaveError): string {
	const base = t(`botProfile.error.${error.error}`)
	// Discord's own words are English: shown only on an English page, logged otherwise
	if (error.message && t.lang !== "en") console.warn("Discord:", error.message)
	const detail = error.message && t.lang === "en" ? ` ${error.message}` : ""
	const wait = error.retryAfter ? ` ${t.plural("botProfile.retryIn", Math.ceil(error.retryAfter / 60))}` : ""
	return `${base}${detail}${wait}`
}

/** The line under a name, as Discord writes it. */
function activityLine(t: T, presence: Presence | null): string | null {
	const activity = presence?.activity
	if (!activity?.text.trim()) return null
	if (activity.kind === "custom") return activity.text
	return t(`botProfile.line.${activity.kind}`, { text: activity.text })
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
	const t = useT()
	const status = presence?.status ?? "online"
	const line = activityLine(t, presence)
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
					aria-label={t(`botProfile.status.${status}`)}
					title={t(`botProfile.status.${status}`)}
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
	const t = useT()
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
		if (ok) toast(t("botProfile.saved"))
	}

	return (
		<div className="space-y-3">
			<fieldset>
				<legend className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.statusLabel")}</legend>
				<div className="relative flex flex-wrap gap-1.5">
					<SlideHighlight selector='[aria-pressed="true"]' className="border border-ink/30" />
					{PRESENCE_STATUSES.map(option => (
						<button
							key={option}
							type="button"
							aria-pressed={status === option}
							onClick={() => setStatus(option)}
							className={cn(
								"relative z-10 flex h-8 items-center gap-2 rounded-lg border px-3 text-xs transition-colors",
								status === option
									? "border-transparent text-ink"
									: "border-ink/10 text-zinc-400 hover:bg-ink/5 hover:text-ink",
							)}
						>
							<span className={cn("h-2.5 w-2.5 rounded-full", STATUS_DOT[option])} />
							{t(`botProfile.status.${option}`)}
						</button>
					))}
				</div>
			</fieldset>
			<div className="grid gap-2 sm:grid-cols-[11rem_1fr]">
				<div>
					<Label htmlFor={`${idPrefix}-kind`} className="mb-1.5 block text-xs text-zinc-400">
						{t("botProfile.activityLabel")}
					</Label>
					<Select value={kind} onValueChange={v => setKind(v as ActivityKind | typeof NONE)}>
						<SelectTrigger id={`${idPrefix}-kind`}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={NONE}>{t("botProfile.activityNone")}</SelectItem>
							{ACTIVITY_KINDS.map(option => (
								<SelectItem key={option} value={option}>
									{t(`botProfile.kind.${option}`)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				{kind !== NONE && (
					<div>
						<Label htmlFor={`${idPrefix}-text`} className="mb-1.5 block text-xs text-zinc-400">
							{t("botProfile.activityText")}
						</Label>
						<Input
							id={`${idPrefix}-text`}
							value={text}
							maxLength={128}
							placeholder={t("botProfile.activityTextPlaceholder")}
							onChange={e => setText(e.target.value)}
						/>
					</div>
				)}
			</div>
			{kind === "streaming" && (
				<div>
					<Label htmlFor={`${idPrefix}-url`} className="mb-1.5 block text-xs text-zinc-400">
						{t("botProfile.streamUrl")}
					</Label>
					<Input
						id={`${idPrefix}-url`}
						value={url}
						type="url"
						placeholder="https://twitch.tv/…"
						onChange={e => setUrl(e.target.value)}
					/>
					<p className="mt-1 text-xs text-zinc-500">{t("botProfile.streamUrlHint")}</p>
				</div>
			)}
			<div className="flex flex-wrap gap-2">
				<Button size="sm" disabled={busy} loading={busy} onClick={() => run(() => onSave(draft))}>
					{t("botProfile.save")}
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
	copyMain,
	onSaved,
}: {
	target: string
	username: string | null
	withBanner?: boolean
	/** Offer "Same as main bot" (helpers) */
	copyMain?: boolean
	onSaved: () => void
}) {
	const t = useT()
	const [name, setName] = useState(username ?? "")
	const [busy, setBusy] = useState(false)
	const avatarInput = useRef<HTMLInputElement>(null)
	const bannerInput = useRef<HTMLInputElement>(null)

	async function send(change: ProfileChange, note?: string) {
		setBusy(true)
		const error = await saveProfile(target, change)
		setBusy(false)
		if (error) {
			toast(errorText(t, error))
			// It may have gone through: read the profile again
			if (error.error === "maybe-applied") onSaved()
			return
		}
		toast(t("botProfile.saved"), note ? { description: note } : undefined)
		onSaved()
	}

	async function fromBlob(blob: Blob, field: "avatar" | "banner") {
		try {
			const image = await imageDataUrl(blob)
			await send(
				{ [field]: image.dataUrl },
				image.animationDropped ? t("botProfile.webpStill") : undefined,
			)
		} catch (error) {
			const key = (error as Error).message
			toast(key === "too-big" ? t("botProfile.error.too-big") : t("botProfile.error.not-an-image"))
		}
	}

	async function preset(src: string) {
		const blob = await fetch(src)
			.then(res => (res.ok ? res.blob() : null))
			.catch(() => null)
		if (blob) await fromBlob(blob, "avatar")
		else toast(t("botProfile.presetFailed"))
	}

	return (
		<div className="space-y-4">
			<div>
				<Label htmlFor={`${target}-name`} className="mb-1.5 block text-xs text-zinc-400">
					{t("botProfile.nameLabel")}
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
						{t("botProfile.save")}
					</Button>
				</div>
				<p className="mt-1 text-xs text-zinc-500">{t("botProfile.nameHint")}</p>
			</div>
			<div>
				<div className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.avatarLabel")}</div>
				<div className="flex flex-wrap gap-2">
					<Button size="sm" variant="outline" disabled={busy} onClick={() => avatarInput.current?.click()}>
						{t("botProfile.upload")}
					</Button>
					<Button size="sm" variant="outline" disabled={busy} onClick={() => send({ avatar: null })}>
						{t("common.remove")}
					</Button>
					{copyMain && (
						<Button size="sm" variant="outline" disabled={busy} onClick={() => send({ avatar: "main" })}>
							{t("botProfile.sameAsMain")}
						</Button>
					)}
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
				<div className="mt-2 text-xs text-zinc-500">{t("botProfile.presets")}</div>
				<div className="mt-1.5 flex flex-wrap gap-2">
					{PRESET_AVATARS.map(avatar => (
						<button
							key={avatar.name}
							type="button"
							disabled={busy}
							title={avatarLabel(t, avatar.name)}
							aria-label={avatarLabel(t, avatar.name)}
							onClick={() => preset(avatar.src)}
							className="h-10 w-10 overflow-hidden rounded-full ring-ink/40 transition hover:ring-2 focus-visible:ring-2 disabled:opacity-50"
						>
							{/* eslint-disable-next-line @next/next/no-img-element */}
							<img src={avatar.src} alt="" className="h-full w-full" />
						</button>
					))}
				</div>
			</div>
			{withBanner && (
				<div>
					<div className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.bannerLabel")}</div>
					<div className="flex flex-wrap gap-2">
						<Button size="sm" variant="outline" disabled={busy} onClick={() => bannerInput.current?.click()}>
							{t("botProfile.upload")}
						</Button>
						<Button size="sm" variant="outline" disabled={busy} onClick={() => send({ banner: null })}>
							{t("common.remove")}
						</Button>
						{copyMain && (
							<Button size="sm" variant="outline" disabled={busy} onClick={() => send({ banner: "main" })}>
								{t("botProfile.sameAsMain")}
							</Button>
						)}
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
					<p className="mt-1 text-xs text-zinc-500">{t("botProfile.bannerHint")}</p>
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
	const t = useT()
	const [open, setOpen] = useState(false)
	// What the box shows until the saved value catches up
	const [ownChoice, setOwn] = useState<boolean | null>(null)
	const own = ownChoice ?? helper.presence !== null
	const name = helper.username ?? helper.label ?? helper.id
	const shown = helper.presence ?? shared

	return (
		<li className="rounded-lg border border-ink/10 p-3">
			<div className="flex items-center justify-between gap-3">
				<div className="min-w-0">
					<PresencePreview name={name} avatarUrl={helper.avatarUrl} presence={shown} size="sm" />
					<div className="mt-1 pl-12 text-xs text-zinc-500">
						{helper.presence ? t("botProfile.hasOwn") : t("botProfile.usesShared")}
						{helper.state !== "online" && ` · ${t("botProfile.helperOffline")}`}
					</div>
				</div>
				<Button size="sm" variant="outline" onClick={() => setOpen(!open)} aria-expanded={open}>
					{open ? t("common.close") : t("botProfile.edit")}
				</Button>
			</div>
			{open && (
				<div className="mt-4 space-y-5 border-t border-ink/10 pt-4">
					{helper.bannerUrl && (
						// eslint-disable-next-line @next/next/no-img-element
						<img src={helper.bannerUrl} alt="" className="aspect-[17/6] w-full max-w-md rounded-lg object-cover" />
					)}
					<label className="flex items-center gap-2 text-sm text-zinc-300">
						<Checkbox
							checked={own}
							onChange={async e => {
								const next = e.target.checked
								setOwn(next)
								// Turning it off goes back to the shared status at once
								if (!next && helper.presence) {
									const error = await savePresence(helper.id, null)
									if (error) toast(errorText(t, error))
									else setOwn(null)
									onChanged()
								}
							}}
						/>
						{t("botProfile.ownStatus")}
					</label>
					{own && (
						<PresenceEditor
							key={JSON.stringify(helper.presence ?? shared)}
							idPrefix={`helper-${helper.id}`}
							value={helper.presence ?? shared}
							onSave={async presence => {
								const error = await savePresence(helper.id, presence)
								if (error) toast(errorText(t, error))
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
							withBanner
							copyMain
							onSaved={onChanged}
						/>
					)}
				</div>
			)}
		</li>
	)
}

export function BotProfileView() {
	const t = useT()
	const { data, error, isLoading, mutate } = useSWR("/api/admin/botProfile", getBotProfile, {
		shouldRetryOnError: false,
	})
	// Discord takes a moment to hand out a new avatar's address
	const refresh = () => {
		void mutate()
		setTimeout(() => void mutate(), 2500)
	}

	if (isLoading) return <LoadingBlock />
	if (error || !data) {
		const text =
			error instanceof BotProfileUnsupported
				? error.reason === "old-bot"
					? t("botProfile.oldBot")
					: t("botProfile.forbidden")
				: t("botProfile.loadFailed")
		return <p className="text-sm text-red-400">{text}</p>
	}

	const save = (target: string) => async (presence: Presence | null) => {
		const failure = await savePresence(target, presence)
		if (failure) toast(errorText(t, failure))
		await mutate()
		return !failure
	}

	return (
		<div className="mx-auto max-w-5xl space-y-6">
			<div>
				<h2 className="text-xl font-semibold">{t("botProfile.title")}</h2>
				<p className="mt-1 text-sm text-zinc-400">{t("botProfile.intro")}</p>
			</div>

			<Card title={t("botProfile.mainBot")}>
				{data.main.bannerUrl && (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={data.main.bannerUrl} alt="" className="mb-4 aspect-[17/6] w-full max-w-md rounded-lg object-cover" />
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
						resetLabel={t("botProfile.resetDefault")}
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

			<Card title={t("botProfile.helpers")}>
				{data.helpers.length === 0 ? (
					<p className="text-sm text-zinc-500">{t("botProfile.noHelpers")}</p>
				) : (
					<div className="space-y-6">
						<div>
							<h4 className="text-sm font-semibold text-zinc-200">{t("botProfile.allHelpers")}</h4>
							<p className="mb-3 text-xs text-zinc-500">{t("botProfile.allHelpersHint")}</p>
							<PresenceEditor
								key={JSON.stringify(data.helpersPresence)}
								idPrefix="helpers"
								value={data.helpersPresence}
								onSave={save("helpers")}
								onReset={() => save("helpers")(null)}
								resetLabel={t("botProfile.resetDefault")}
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
