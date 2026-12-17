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
import { Card, ConfirmButton, Pill, type Tone, plural } from "./overview-parts"

/**
 * Helper bots on the admin Overview: each one, whether it is logged in, where
 * it is playing, and adding or removing one.
 *
 * A helper is an extra bot account. When the main bot is busy in one voice
 * channel of a server, a free helper plays in another. A pasted token goes
 * straight to the bot, which stores it encrypted; it is never shown again.
 */

const ADD_ERROR: Record<AddHelperError, string> = {
	"not-a-bot-token": "That does not look like a bot token. Copy it from the Bot page of the app in the Discord developer portal.",
	"already-added": "That bot is already a helper.",
	"main-bot": "That is the main bot's own token.",
	"no-key": "Set HELPER_TOKEN_KEY in the bot's .env (any long random string) and restart it first.",
	failed: "Could not add it. Check the bot's log.",
}

function helperState(helper: Helper): { tone: Tone; text: string } {
	if (!helper.enabled) return { tone: "neutral", text: "Turned off" }
	if (helper.state === "failed") return { tone: "critical", text: "Login refused" }
	if (helper.state === "connecting") return { tone: "warning", text: "Connecting" }
	if (helper.state === "offline") return { tone: "neutral", text: "Offline" }
	if (helper.seats.length) return { tone: "good", text: `Playing in ${plural(helper.seats.length, "server")}` }
	return { tone: "good", text: "Free" }
}

function AddHelperForm({ onAdded }: { onAdded: () => void }) {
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
			setError(ADD_ERROR[result.error])
			return
		}
		setToken("")
		setLabel("")
		toast("Helper added. It logs in within a few seconds.")
		onAdded()
	}

	return (
		<form onSubmit={submit} className="mt-4 space-y-3 border-t border-white/10 pt-4">
			<div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
				<div className="space-y-1.5">
					<Label htmlFor="helper-token">Bot token</Label>
					<Input
						id="helper-token"
						type="password"
						autoComplete="off"
						spellCheck={false}
						placeholder="Paste a bot token"
						value={token}
						onChange={(e) => setToken(e.target.value)}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="helper-label">Name (optional)</Label>
					<Input
						id="helper-label"
						maxLength={60}
						placeholder="Helper 1"
						value={label}
						onChange={(e) => setLabel(e.target.value)}
					/>
				</div>
			</div>
			{error && <p className="text-sm text-red-300">{error}</p>}
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-xs text-zinc-500">
					Make a new app in the Discord developer portal, add a bot, and paste its token here.
				</p>
				<Button type="submit" size="sm" disabled={busy || !token.trim()}>
					{busy ? "Adding…" : "Add helper"}
				</Button>
			</div>
		</form>
	)
}

function HelperRow({ helper, onChanged }: { helper: Helper; onChanged: () => void }) {
	const state = helperState(helper)
	const name = helper.label ?? helper.username ?? "Helper bot"

	async function toggle() {
		if (!(await setHelperEnabled(helper.id, !helper.enabled))) toast("Could not change it")
		onChanged()
	}

	async function remove() {
		if (!(await removeHelper(helper.id))) toast("Could not remove it")
		else toast(`${name} removed`)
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
						in {plural(helper.serverCount, "server")}
					</p>
				</div>
				<Pill tone={state.tone}>{state.text}</Pill>
				<div className="flex flex-wrap gap-2">
					{helper.inviteUrl && (
						<Button asChild variant="outline" size="sm">
							<a href={helper.inviteUrl} target="_blank" rel="noreferrer">
								Invite
							</a>
						</Button>
					)}
					<Button variant="outline" size="sm" onClick={toggle}>
						{helper.enabled ? "Turn off" : "Turn on"}
					</Button>
					<ConfirmButton
						label="Remove"
						variant="destructive"
						title={`Remove ${name}?`}
						body="It stops anything it is playing, logs out, and its token is deleted. The bot stays in its servers until someone kicks it."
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
							{seat.nowPlaying ?? (seat.ready ? "nothing playing" : "joining")}
						</li>
					))}
				</ul>
			)}
		</li>
	)
}

export function HelpersCard() {
	const { data, error, mutate } = useSWR("/api/admin/helpers", getHelpers, {
		refreshInterval: 10_000,
		shouldRetryOnError: false,
	})
	const refresh = () => void mutate()

	// An admin without the full Admin flag: nothing here is theirs.
	if (error instanceof HelpersUnsupported && error.reason === "forbidden") return null
	// A bot from before helpers: say so rather than hide, so the panel can be
	// found before the bot is restarted onto the new code.
	if (error instanceof HelpersUnsupported) {
		return (
			<Card title="Helper bots">
				<p className="text-sm text-zinc-400">
					The running bot is older than helper bots. /restart it onto the latest version; if it says the
					database changed, run <code>bunx prisma db push</code> on the bot&apos;s machine and /restart it again.
					Then they show up here.
				</p>
			</Card>
		)
	}

	const helpers = data?.helpers ?? []
	const playing = helpers.filter((helper) => helper.seats.length).length
	const problem = !data
		? null
		: !data.rustVoice
			? "Helpers play through the Rust voice path. Turn on USE_RUST_VOICE and build the Rust binaries."
			: !data.fleetBuilt
				? "The amhra-fleet binary is not built. Run bun run build:native on the bot's machine."
				: !data.keySet
					? "Set HELPER_TOKEN_KEY in the bot's .env (any long random string) and restart it before adding helpers."
					: null

	return (
		<Card
			title="Helper bots"
			action={
				helpers.length ? (
					<Pill tone="neutral" plain>
						{playing} of {helpers.length} playing
					</Pill>
				) : undefined
			}
		>
			<p className="text-sm text-zinc-400">
				Extra bots that play in other voice channels while the main bot is busy in one. Servers add them with{" "}
				<code>/addbots</code>.
			</p>
			{problem && (
				<p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
					{problem}
				</p>
			)}
			{error && !data && <p className="mt-3 text-sm text-red-300">Could not load the helpers.</p>}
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
