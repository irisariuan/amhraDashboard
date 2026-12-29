"use client"
import { useState } from "react"
import useSWR from "swr"
import { Bot, ImageOff, Trash2 } from "lucide-react"
import { notify, retry } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { ColorInput } from "@/components/ui/color-input"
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
	plainBanner,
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
import { BotProfileSkeleton } from "./skeletons"
import { Avatar } from "@/components/ui/avatar"
import { Card, PageHeader } from "@/components/ui/card"
import { Empty } from "@/components/ui/empty"
import { Notice } from "@/components/ui/notice"
import { Textarea } from "@/components/ui/textarea"
import { Segmented } from "@/components/ui/segmented"
import { FileInput } from "@/components/ui/file-input"
import { DataTable } from "@/components/ui/data-table"
import { Fold } from "@/components/ui/fold"
import { Picture } from "@/components/ui/picture"
import { MeshCanvas } from "@/components/shared/mesh-canvas"

/**
 * Bot profile: how the main bot and its helpers show in Discord. The dot by
 * the name and the line under it apply at once and stay after a restart.
 * Name, avatar, banner and description go straight to Discord, which allows a name change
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
}: {
	name: string
	avatarUrl: string | null
	presence: Presence | null
}) {
	const t = useT()
	const status = presence?.status ?? "online"
	const line = activityLine(t, presence)
	return (
		<div className="flex min-w-0 items-center gap-3">
			<Avatar
				src={avatarUrl}
				name={name}
				size="lg"
				status={status}
				statusLabel={t(`botProfile.status.${status}`)}
			/>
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
		if (ok) notify.success(t("botProfile.saved"), { description: t("botProfile.savedHint"), icon: <Bot /> })
	}

	return (
		<div className="space-y-3">
			<fieldset>
				<legend className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.statusLabel")}</legend>
				<Segmented
					small
					wrap
					aria-label={t("botProfile.statusLabel")}
					value={status}
					onChange={setStatus}
					options={PRESENCE_STATUSES.map(option => ({
						value: option,
						label: (
							<>
								<span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", STATUS_DOT[option])} />
								{t(`botProfile.status.${option}`)}
							</>
						),
					}))}
				/>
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
							type="search"
							resetTo={value?.activity?.text ?? ""}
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
						type="search"
						inputMode="url"
						pattern="\s*https?://\S+\s*"
						resetTo={value?.activity?.url ?? ""}
						value={url}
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

// What Discord takes
const IMAGES = "image/png,image/jpeg,image/gif,image/webp"

/** What is typed over a saved text, which takes its place again when it changes */
function useDraft(saved: string | null) {
	const [draft, setDraft] = useState(saved ?? "")
	const [last, setLast] = useState(saved)
	// Null is only not knowing for a moment
	if (saved !== null && saved !== last) {
		setLast(saved)
		setDraft(saved)
	}
	return [draft, setDraft] as const
}

/** Name, description, avatar (upload, preset or remove) and optionally banner. */
function ProfileEditor({
	target,
	username,
	description,
	withBanner,
	copyMain,
	onSaved,
}: {
	target: string
	username: string | null
	/** Missing from an old bot, null when it could not be read */
	description?: string | null
	withBanner?: boolean
	/** Offer "Same as main bot" (helpers) */
	copyMain?: boolean
	onSaved: () => void
}) {
	const t = useT()
	const [name, setName] = useDraft(username)
	const [about, setAbout] = useDraft(description ?? null)
	const [busy, setBusy] = useState(false)
	const [color, setColor] = useState("#4754e5")
	// Counts the pictures sent, to empty the fields after each
	const [sent, setSent] = useState(0)

	async function send(change: ProfileChange, note?: string) {
		setBusy(true)
		const error = await saveProfile(target, change)
		setBusy(false)
		if (error) {
			notify.error(t("common.saveFailed"), {
				description: errorText(t, error),
				// Discord counts every try, and may have taken this one
				action: error.error === "failed" ? retry(t, () => void send(change, note)) : undefined,
			})
			// It may have gone through: read the profile again
			if (error.error === "maybe-applied") onSaved()
			return
		}
		notify.success(t("botProfile.saved"), { description: note ?? t("toast.discordSoon"), icon: <Bot /> })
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
			notify.error(t("common.saveFailed"), {
				description: key === "too-big" ? t("botProfile.error.too-big") : t("botProfile.error.not-an-image"),
				icon: <ImageOff />,
			})
		} finally {
			setSent(n => n + 1)
		}
	}

	async function preset(src: string) {
		const blob = await fetch(src)
			.then(res => (res.ok ? res.blob() : null))
			.catch(() => null)
		if (blob) await fromBlob(blob, "avatar")
		else notify.error(t("common.saveFailed"), { description: t("botProfile.presetFailed"), icon: <ImageOff />, action: retry(t, () => void preset(src)) })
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
						type="search"
						resetTo={username ?? ""}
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
			{typeof description === "string" && (
				<div>
					<Label htmlFor={`${target}-description`} className="mb-1.5 block text-xs text-zinc-400">
						{t("botProfile.descriptionLabel")}
					</Label>
					<Textarea
						id={`${target}-description`}
						resetTo={description}
						value={about}
						maxLength={400}
						onChange={e => setAbout(e.target.value)}
					/>
					<p className="mt-1 text-xs text-zinc-500">{t("botProfile.descriptionHint")}</p>
					<Button
						size="sm"
						variant="outline"
						className="mt-2"
						disabled={busy || about.trim() === description.trim()}
						onClick={() => send({ description: about.trim() })}
					>
						{t("botProfile.save")}
					</Button>
				</div>
			)}
			{description === null && <p className="text-xs text-zinc-500">{t("botProfile.descriptionUnknown")}</p>}
			<div>
				<div className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.avatarLabel")}</div>
				<FileInput
					key={`avatar-${sent}`}
					aria-label={t("botProfile.avatarLabel")}
					accept={IMAGES}
					disabled={busy}
					onChange={e => {
						const file = e.target.files?.[0]
						if (file) void fromBlob(file, "avatar")
					}}
				/>
				<div className="mt-2 flex flex-wrap gap-2">
					{copyMain && (
						<Button size="sm" variant="outline" disabled={busy} onClick={() => send({ avatar: "main" })}>
							{t("botProfile.sameAsMain")}
						</Button>
					)}
					<Button size="sm" variant="ghost" disabled={busy} onClick={() => send({ avatar: null })}>
						<Trash2 aria-hidden className="h-4 w-4" />
						{t("common.remove")}
					</Button>
				</div>
				<div className="mt-2 text-xs text-zinc-500">{t("botProfile.presets")}</div>
				<div className="mt-1.5 flex flex-wrap gap-2">
					{PRESET_AVATARS.map(avatar => (
						<Button
							key={avatar.name}
							type="button"
							variant="ghost"
							size="icon"
							className="rounded-full"
							disabled={busy}
							title={avatarLabel(t, avatar.name)}
							aria-label={avatarLabel(t, avatar.name)}
							onClick={() => preset(avatar.src)}
						>
							<Avatar src={avatar.src} name={avatar.name} />
						</Button>
					))}
				</div>
			</div>
			{withBanner && (
				<div>
					<div className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.bannerLabel")}</div>
					<FileInput
						key={`banner-${sent}`}
						aria-label={t("botProfile.bannerLabel")}
						accept={IMAGES}
						disabled={busy}
						onChange={e => {
							const file = e.target.files?.[0]
							if (file) void fromBlob(file, "banner")
						}}
					/>
					<div className="mt-2 flex flex-wrap gap-2">
						{copyMain && (
							<Button size="sm" variant="outline" disabled={busy} onClick={() => send({ banner: "main" })}>
								{t("botProfile.sameAsMain")}
							</Button>
						)}
						<Button size="sm" variant="ghost" disabled={busy} onClick={() => send({ banner: null })}>
							<Trash2 aria-hidden className="h-4 w-4" />
							{t("common.remove")}
						</Button>
					</div>
					<p className="mt-1 text-xs text-zinc-500">{t("botProfile.bannerHint")}</p>
					<div className="mt-3 text-xs text-zinc-500">{t("botProfile.bannerColor")}</div>
					<div className="mt-1.5 flex flex-wrap gap-2">
						<ColorInput className="w-40" aria-label={t("botProfile.bannerColor")} value={color} onChange={setColor} disabled={busy} />
						<Button size="sm" variant="outline" className="h-10" disabled={busy} onClick={() => void send({ banner: plainBanner(color) })}>
							{t("botProfile.useColor")}
						</Button>
					</div>
				</div>
			)}
		</div>
	)
}

/** The wide picture on top of a bot's profile in Discord */
function Banner({ src, className }: { src: string; className?: string }) {
	return (
		<div className={cn("relative aspect-[17/6] w-full max-w-md overflow-hidden rounded-lg", className)}>
			<Picture src={src}>
				<MeshCanvas />
			</Picture>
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
	// What the box shows until the saved value catches up
	const [ownChoice, setOwn] = useState<boolean | null>(null)
	const own = ownChoice ?? helper.presence !== null
	const name = helper.username ?? helper.label ?? helper.id
	const shown = helper.presence ?? shared

	return (
		<Fold
			// Its row is the frame
			className="-m-2 @[54rem]:-m-4 rounded-none border-0 bg-transparent"
			icon={
				<Avatar
					src={helper.avatarUrl}
					name={name}
					status={helper.state === "online" ? (shown?.status ?? "online") : "invisible"}
				/>
			}
			title={name}
			hint={[
				// In words too, as the dot is only a colour
				helper.state === "online" && t(`botProfile.status.${shown?.status ?? "online"}`),
				activityLine(t, shown),
				helper.presence ? t("botProfile.hasOwn") : t("botProfile.usesShared"),
				helper.state !== "online" && t("botProfile.helperOffline"),
			]
				.filter(Boolean)
				.join(" · ")}
		>
			<div className="space-y-5 border-t border-ink/10 pt-4">
				{helper.bannerUrl && <Banner src={helper.bannerUrl} />}
				<Label className="flex items-center gap-2 font-normal leading-normal text-zinc-300">
					<Checkbox
						checked={own}
						onChange={async e => {
							const next = e.target.checked
							setOwn(next)
							// Turning it off goes back to the shared status at once
							if (!next && helper.presence) {
								const error = await savePresence(helper.id, null)
								if (error) notify.error(t("common.saveFailed"), { description: errorText(t, error) })
								else setOwn(null)
								onChanged()
							}
						}}
					/>
					{t("botProfile.ownStatus")}
				</Label>
				{own && (
					<PresenceEditor
						key={JSON.stringify(helper.presence ?? shared)}
						idPrefix={`helper-${helper.id}`}
						value={helper.presence ?? shared}
						onSave={async presence => {
							const error = await savePresence(helper.id, presence)
							if (error) notify.error(t("common.saveFailed"), { description: errorText(t, error) })
							onChanged()
							return !error
						}}
					/>
				)}
				{helper.state === "online" && (
					<ProfileEditor
						target={helper.id}
						username={helper.username}
						description={helper.description}
						withBanner
						copyMain
						onSaved={onChanged}
					/>
				)}
			</div>
		</Fold>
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

	if (isLoading) return <BotProfileSkeleton />
	if (error || !data) {
		const text =
			error instanceof BotProfileUnsupported
				? error.reason === "old-bot"
					? t("botProfile.oldBot")
					: t("botProfile.forbidden")
				: t("botProfile.loadFailed")
		return <Notice tone="critical">{text}</Notice>
	}

	const save = (target: string) => async (presence: Presence | null) => {
		const failure = await savePresence(target, presence)
		if (failure) notify.error(t("common.saveFailed"), { description: errorText(t, failure) })
		await mutate()
		return !failure
	}

	return (
		<div className="mx-auto max-w-5xl space-y-6">
			<PageHeader title={t("botProfile.title")}>{t("botProfile.intro")}</PageHeader>

			<Card title={t("botProfile.mainBot")}>
				{data.main.bannerUrl && <Banner src={data.main.bannerUrl} className="mb-4" />}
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
						target="main"
						username={data.main.username}
						description={data.main.description}
						withBanner
						onSaved={refresh}
					/>
				</div>
			</Card>

			<Card title={t("botProfile.helpers")}>
				{data.helpers.length === 0 ? (
					<Empty small icon={<Bot />} title={t("botProfile.noHelpers")} />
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
						<DataTable
							rows={data.helpers}
							rowKey={helper => helper.id}
							// All of them, always: a search or another page would close a form that is filled in
							searchLabel={false}
							pageSizes={[100]}
							sorts={[{ id: "name", label: t("table.colName"), value: helper => helper.username ?? helper.label }]}
							item={helper => helper.username ?? helper.label}
							instead={helper => <HelperRow helper={helper} shared={data.helpersPresence} onChanged={refresh} />}
						/>
					</div>
				)}
			</Card>
		</div>
	)
}
