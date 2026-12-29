"use client"
import { useState } from "react"
import useSWR from "swr"
import { Bot, Power, PowerOff, Trash2, UserPlus } from "lucide-react"
import { notify, retry } from "@/components/ui/toast"
import { Button, SHORT_BUTTON, ShortLabel } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
	type AddHelperError,
	type Helper,
	HelpersUnsupported,
	addHelper,
	getHelpers,
	removeHelper,
	setHelperEnabled,
} from "@/lib/api/helpers"
import { Card } from "@/components/ui/card"
import { DataTable } from "@/components/ui/data-table"
import { HelperRowsSkeleton } from "./skeletons"
import { ConfirmButton } from "@/components/ui/confirm"
import { Pill, type Tone } from "@/components/ui/pill"
import { SongLink } from "@/components/dashboard/song/song-link"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { Notice } from "@/components/ui/notice"
import { Avatar } from "@/components/ui/avatar"

/**
 * Helper bots on the admin Overview: each one, whether it is logged in, where
 * it is playing, and adding or removing one.
 *
 * A helper is an extra bot account. When the main bot is busy in one voice
 * channel of a server, a free helper plays in another. A pasted token goes
 * straight to the bot, which stores it encrypted; it is never shown again.
 */

const ADD_ERROR: Record<AddHelperError, MessageKey> = {
	"not-a-bot-token": "helpers.error.notToken",
	"already-added": "helpers.error.alreadyAdded",
	"main-bot": "helpers.error.mainBot",
	"no-key": "helpers.error.noKey",
	failed: "helpers.error.failed",
}

function helperState(t: T, helper: Helper): { tone: Tone; text: string } {
	if (!helper.enabled) return { tone: "neutral", text: t("helpers.stateOff") }
	if (helper.state === "failed") return { tone: "critical", text: t("helpers.stateRefused") }
	if (helper.state === "connecting") return { tone: "warning", text: t("helpers.stateConnecting") }
	if (helper.state === "offline") return { tone: "neutral", text: t("helpers.stateOffline") }
	if (helper.seats.length) return { tone: "good", text: t("helpers.statePlaying", { servers: t.plural("common.servers", helper.seats.length) }) }
	return { tone: "good", text: t("helpers.stateFree") }
}

function AddHelperForm({ onAdded }: { onAdded: () => void }) {
	const t = useT()
	const [token, setToken] = useState("")
	const [label, setLabel] = useState("")
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string | null>(null)

	async function submit(event: React.FormEvent) {
		event.preventDefault()
		if (!token.trim()) return
		setBusy(true)
		setError(null)
		const result = await addHelper(token, label)
		setBusy(false)
		if ("error" in result) {
			setError(t(ADD_ERROR[result.error]))
			return
		}
		setToken("")
		setLabel("")
		notify.success(t("helpers.added"), { description: t("helpers.addedHint"), icon: <Bot /> })
		onAdded()
	}

	return (
		<form onSubmit={submit} className="mt-4 space-y-3 border-t border-ink/10 pt-4">
			<div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
				<div className="space-y-1.5">
					<Label htmlFor="helper-token">{t("helpers.token")}</Label>
					<Input
						id="helper-token"
						type="password"
						autoComplete="off"
						spellCheck={false}
						placeholder={t("helpers.tokenPlaceholder")}
						value={token}
						onChange={(e) => setToken(e.target.value)}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="helper-label">{t("helpers.nameOptional")}</Label>
					<Input
						id="helper-label"
						maxLength={60}
						placeholder={t("helpers.namePlaceholder")}
						value={label}
						onChange={(e) => setLabel(e.target.value)}
					/>
				</div>
			</div>
			{error && <Notice tone="critical">{error}</Notice>}
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-xs text-zinc-500">
					{t("helpers.addHint")}
				</p>
				<Button type="submit" size="sm" disabled={!token.trim()} loading={busy}>
					{busy ? t("common.adding") : t("helpers.add")}
				</Button>
			</div>
		</form>
	)
}

function HelperRow({ helper, onChanged }: { helper: Helper; onChanged: () => void }) {
	const t = useT()
	const state = helperState(t, helper)
	const toggleLabel = helper.enabled ? t("helpers.turnOff") : t("helpers.turnOn")
	const servers = t("helpers.inServers", { servers: t.plural("common.servers", helper.serverCount) })
	const about = helper.username && helper.label ? `${helper.username} · ${servers}` : servers
	const name = helper.label ?? helper.username ?? t("helpers.helperBot")

	async function toggle() {
		if (!(await setHelperEnabled(helper.id, !helper.enabled))) notify.error(t("helpers.changeFailed", { name }), { description: t("toast.refused"), action: retry(t, () => void toggle()) })
		onChanged()
	}

	async function remove() {
		if (!(await removeHelper(helper.id))) notify.error(t("helpers.removeFailed", { name }), { description: t("toast.refused"), action: retry(t, () => void remove()) })
		else notify.success(t("helpers.removed", { name }), { description: t("helpers.removedHint"), icon: <Trash2 /> })
		onChanged()
	}

	return (
		<>
			<div className="flex items-center gap-2 sm:gap-3">
				<Avatar src={helper.avatarUrl} name={name} square />
				<div className="min-w-0 flex-1">
					<p title={name} className="truncate text-sm font-medium text-zinc-100">{name}</p>
					<p title={about} className="truncate text-xs text-zinc-500">
						{about}
					</p>
				</div>
				<Pill tone={state.tone} short={state.text} icon={!helper.enabled && <PowerOff aria-hidden className="h-3.5 w-3.5" />}>
					{state.text}
				</Pill>
				<div className="flex shrink-0 gap-1.5 sm:gap-2">
					{helper.inviteUrl && (
						<Button asChild variant="outline" size="sm" className={SHORT_BUTTON}>
							<a href={helper.inviteUrl} target="_blank" rel="noreferrer" aria-label={t("helpers.invite")}>
								<ShortLabel icon={<UserPlus />}>{t("helpers.invite")}</ShortLabel>
							</a>
						</Button>
					)}
					<Button variant="outline" size="sm" onClick={toggle} aria-label={toggleLabel} className={SHORT_BUTTON}>
						<ShortLabel icon={<Power />}>{toggleLabel}</ShortLabel>
					</Button>
					<ConfirmButton
						label={t("common.remove")}
						icon={<Trash2 />}
						variant="destructive"
						title={t("helpers.removeTitle", { name })}
						body={t("helpers.removeBody")}
						onConfirm={remove}
					/>
				</div>
			</div>
			{helper.error && helper.state !== "online" && (
				<p className="mt-2 text-xs text-amber-300">{helper.error}</p>
			)}
			{helper.seats.length > 0 && (
				<ul className="mt-2 space-y-1 pl-12">
					{helper.seats.map((seat) => (
						<li key={seat.guildId} className="truncate text-xs text-zinc-400">
							<span className="text-zinc-200">{seat.guildName ?? seat.guildId}</span>
							{" · #"}
							{seat.channelName ?? seat.channelId}
							{" · "}
							{seat.nowPlaying ? (
								<SongLink url={seat.nowPlayingUrl}>{seat.nowPlaying}</SongLink>
							) : seat.ready ? (
								t("player.helperIdle")
							) : (
								t("helpers.joining")
							)}
						</li>
					))}
				</ul>
			)}
		</>
	)
}

export function HelpersCard() {
	const t = useT()
	const { data, error, mutate } = useSWR("/api/admin/helpers", getHelpers, {
		refreshInterval: 10_000,
		shouldRetryOnError: false,
	})
	const refresh = () => void mutate()

	// An admin without the Operate flag: nothing here is theirs.
	if (error instanceof HelpersUnsupported && error.reason === "forbidden") return null
	// A bot from before helpers: say so rather than hide, so the panel can be
	// found before the bot is restarted onto the new code.
	if (error instanceof HelpersUnsupported) {
		return (
			<Card title={t("helpers.title")}>
				<p className="text-sm text-zinc-400">
					{t("helpers.tooOldBefore")}<code>bunx prisma db push</code>{t("helpers.tooOldAfter")}
				</p>
			</Card>
		)
	}

	const helpers = data?.helpers ?? []
	const playing = helpers.filter((helper) => helper.seats.length).length
	const problem = !data
		? null
		: !data.rustVoice
			? t("helpers.needVoice")
			: !data.fleetBuilt
				? t("helpers.needFleet")
				: !data.keySet
					? t("helpers.needKey")
					: null

	return (
		<Card
			title={t("helpers.title")}
			action={
				helpers.length ? (
					<Pill tone="neutral" plain>
						{t("helpers.playingOf", { playing, total: helpers.length })}
					</Pill>
				) : undefined
			}
		>
			<p className="text-sm text-zinc-400">
				{t("helpers.introBefore")}<code>/addbots</code>{t("helpers.introAfter")}
			</p>
			{problem && (
				<Notice tone="warning" className="mt-3">
					{problem}
				</Notice>
			)}
			{error && !data && <Notice tone="critical" className="mt-3">{t("helpers.loadFailed")}</Notice>}
			{!data && !error && <HelperRowsSkeleton />}
			{helpers.length > 0 && (
				<DataTable
					className="mt-3"
					rows={helpers}
					rowKey={(helper) => helper.id}
					sorts={[
						{ id: "name", label: t("table.colName"), value: (helper) => helper.label ?? helper.username },
						{ id: "servers", label: t("table.colServers"), value: (helper) => helper.serverCount },
					]}
					item={(helper) => <HelperRow helper={helper} onChanged={refresh} />}
				/>
			)}
			<AddHelperForm onAdded={refresh} />
		</Card>
	)
}
