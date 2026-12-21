"use client"
import { useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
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
import { Card, ConfirmButton, Pill, type Tone } from "./overview-parts"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"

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
		toast(t("helpers.added"))
		onAdded()
	}

	return (
		<form onSubmit={submit} className="mt-4 space-y-3 border-t border-white/10 pt-4">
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
			{error && <p className="text-sm text-red-300">{error}</p>}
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
	const name = helper.label ?? helper.username ?? t("helpers.helperBot")

	async function toggle() {
		if (!(await setHelperEnabled(helper.id, !helper.enabled))) toast(t("helpers.changeFailed"))
		onChanged()
	}

	async function remove() {
		if (!(await removeHelper(helper.id))) toast(t("helpers.removeFailed"))
		else toast(t("helpers.removed", { name }))
		onChanged()
	}

	return (
		<li className="border-b border-white/5 py-3 last:border-0">
			<div className="flex flex-wrap items-center gap-3">
				{helper.avatarUrl ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={helper.avatarUrl} alt="" className="h-9 w-9 rounded-lg" />
				) : (
					<div className="h-9 w-9 rounded-lg bg-white/5" />
				)}
				<div className="min-w-0 flex-1">
					<p className="truncate text-sm font-medium text-zinc-100">{name}</p>
					<p className="truncate text-xs text-zinc-500">
						{helper.username && helper.label ? `${helper.username} · ` : ""}
						{t("helpers.inServers", { servers: t.plural("common.servers", helper.serverCount) })}
					</p>
				</div>
				<Pill tone={state.tone}>{state.text}</Pill>
				<div className="flex flex-wrap gap-2">
					{helper.inviteUrl && (
						<Button asChild variant="outline" size="sm">
							<a href={helper.inviteUrl} target="_blank" rel="noreferrer">
								{t("helpers.invite")}
							</a>
						</Button>
					)}
					<Button variant="outline" size="sm" onClick={toggle}>
						{helper.enabled ? t("helpers.turnOff") : t("helpers.turnOn")}
					</Button>
					<ConfirmButton
						label={t("common.remove")}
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
							{seat.nowPlaying ?? (seat.ready ? t("player.helperIdle") : t("helpers.joining"))}
						</li>
					))}
				</ul>
			)}
		</li>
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
			? t("helpers.needRust")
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
				<p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
					{problem}
				</p>
			)}
			{error && !data && <p className="mt-3 text-sm text-red-300">{t("helpers.loadFailed")}</p>}
			{helpers.length > 0 && (
				<ul className="mt-3">
					{helpers.map((helper) => (
						<HelperRow key={helper.id} helper={helper} onChanged={refresh} />
					))}
				</ul>
			)}
			<AddHelperForm onAdded={refresh} />
		</Card>
	)
}
