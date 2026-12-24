"use client"
import { useRef, useState } from "react"
import useSWR from "swr"
import { House, Power, PowerOff, Route, Trash2, Zap } from "lucide-react"
import { notify, retry } from "@/components/ui/toast"
import { Button, SHORT_BUTTON, ShortLabel } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordInput } from "@/components/ui/password-input"
import { HelpersUnsupported } from "@/lib/api/helpers"
import {
	type AddProxyError,
	type ProxiesReply,
	type Proxy,
	type ProxyTest,
	addProxy,
	getProxies,
	orderProxies,
	removeProxy,
	setProxyEnabled,
	testProxy,
} from "@/lib/api/proxies"
import { Card } from "@/components/ui/card"
import { ConfirmButton } from "@/components/ui/confirm"
import { Notice } from "@/components/ui/notice"
import { Pill, type Tone } from "@/components/ui/pill"
import { SortList } from "@/components/ui/sort-list"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { HelperRowsSkeleton } from "./skeletons"

/**
 * The proxies YouTube downloads go through, on the admin Overview below the
 * helper bots: each one, in the order they are tried, and adding, testing,
 * turning off or removing one. An address goes straight to the bot, which
 * stores it encrypted; its login is never shown again.
 */

const ADD_ERROR: Record<AddProxyError, MessageKey> = {
	"not-a-proxy": "proxies.error.notProxy",
	"already-added": "proxies.error.alreadyAdded",
	full: "proxies.error.full",
	"no-key": "helpers.error.noKey",
	failed: "helpers.error.failed",
}

const PROBLEM: Record<NonNullable<ProxyTest["problem"]>, MessageKey> = {
	unreachable: "proxies.testUnreachable",
	refused: "proxies.testRefused",
	timeout: "proxies.testTimeout",
	failed: "proxies.testFailed",
}

function nameOf(t: T, proxy: Proxy) {
	if (proxy.label) return proxy.label
	return proxy.kind === "direct" ? t("proxies.direct") : (proxy.address ?? t("proxies.proxy"))
}

/** What there is to say of it, if anything */
function proxyState(t: T, proxy: Proxy, test: ProxyTest | undefined): { tone: Tone; text: string } | null {
	if (proxy.kind === "unreadable") return { tone: "critical", text: t("proxies.unreadable") }
	if (!proxy.enabled) return { tone: "neutral", text: t("helpers.stateOff") }
	if (!test) return null
	if (test.ok) return { tone: "good", text: t("proxies.testWorks", { seconds: (test.elapsedMs / 1000).toFixed(1) }) }
	return { tone: "critical", text: t(PROBLEM[test.problem ?? "failed"]) }
}

function AddProxyForm({ hasDirect, onAdded }: { hasDirect: boolean; onAdded: () => void }) {
	const t = useT()
	const field = useRef<HTMLInputElement>(null)
	const [address, setAddress] = useState("")
	const [label, setLabel] = useState("")
	const [busy, setBusy] = useState<"proxy" | "direct" | null>(null)
	const [error, setError] = useState<string | null>(null)

	async function add(what: "proxy" | "direct") {
		setBusy(what)
		setError(null)
		const failed = await (what === "direct" ? addProxy("direct") : addProxy(address, label))
		setBusy(null)
		if (failed) return setError(t(ADD_ERROR[failed]))
		if (what === "proxy") {
			setAddress("")
			setLabel("")
		}
		notify.success(t("proxies.added"), { description: t("proxies.addedHint"), icon: <Route /> })
		onAdded()
	}

	return (
		<form
			onSubmit={event => {
				event.preventDefault()
				if (address.trim() && !busy) void add("proxy")
			}}
			className="mt-4 space-y-3 border-t border-ink/10 pt-4"
		>
			<div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
				<div className="space-y-1.5">
					<Label htmlFor="proxy-address">{t("proxies.address")}</Label>
					<PasswordInput
						inputRef={field}
						id="proxy-address"
						autoComplete="off"
						spellCheck={false}
						maxLength={500}
						placeholder="http://user:password@host:port"
						value={address}
						onChange={event => setAddress(event.target.value)}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="proxy-label">{t("helpers.nameOptional")}</Label>
					<Input
						id="proxy-label"
						maxLength={60}
						placeholder={t("proxies.namePlaceholder")}
						value={label}
						onChange={event => setLabel(event.target.value)}
					/>
				</div>
			</div>
			{error && <Notice tone="critical">{error}</Notice>}
			<p className="text-xs text-zinc-500">{t("proxies.addHint")}</p>
			<div className="flex flex-wrap justify-end gap-2">
				{!hasDirect && (
					<Button type="button" variant="outline" size="sm" disabled={!!busy} loading={busy === "direct"} onClick={() => void add("direct")}>
						{t("proxies.addDirect")}
					</Button>
				)}
				<Button type="submit" size="sm" disabled={!address.trim() || !!busy} loading={busy === "proxy"}>
					{busy === "proxy" ? t("common.adding") : t("proxies.add")}
				</Button>
			</div>
		</form>
	)
}

function ProxyRow({ proxy, place, onChanged }: { proxy: Proxy; /** Among those in use */ place: number | null; onChanged: () => void }) {
	const t = useT()
	const [test, setTest] = useState<ProxyTest>()
	const [testing, setTesting] = useState(false)
	const name = nameOf(t, proxy)
	const state = proxyState(t, proxy, test)
	const toggleLabel = proxy.enabled ? t("helpers.turnOff") : t("helpers.turnOn")
	const about = [
		proxy.kind === "direct" ? t("proxies.directHint") : proxy.label && proxy.address,
		proxy.login && t("proxies.withLogin"),
	].filter(Boolean).join(" · ")

	async function toggle() {
		if (!(await setProxyEnabled(proxy.id, !proxy.enabled))) notify.error(t("helpers.changeFailed", { name }), { description: t("toast.refused"), action: retry(t, () => void toggle()) })
		onChanged()
	}

	async function remove() {
		if (!(await removeProxy(proxy.id))) notify.error(t("helpers.removeFailed", { name }), { description: t("toast.refused"), action: retry(t, () => void remove()) })
		else notify.success(t("helpers.removed", { name }), { description: t("proxies.removedHint"), icon: <Trash2 /> })
		onChanged()
	}

	async function run() {
		setTesting(true)
		setTest(undefined)
		const result = await testProxy(proxy.id).catch(() => null)
		setTesting(false)
		if (result) setTest(result)
		else notify.error(t("proxies.testNoAnswer", { name }), { description: t("toast.refused"), action: retry(t, () => void run()) })
	}

	return (
		<div className="min-w-0 flex-1 py-1">
			<div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3">
				<span className="w-4 shrink-0 text-right text-xs tabular-nums text-zinc-500">{place ?? "–"}</span>
				<div className="min-w-0 flex-1">
					<p title={name} className="truncate text-sm font-medium text-zinc-100">{name}</p>
					{about && <p title={about} className="truncate text-xs text-zinc-500">{about}</p>}
				</div>
				<div className="flex shrink-0 items-center gap-1.5 max-sm:w-full max-sm:flex-wrap max-sm:pl-6 sm:gap-3">
					{state && (
						<Pill tone={state.tone} icon={!proxy.enabled && proxy.kind !== "unreadable" && <PowerOff aria-hidden className="h-3.5 w-3.5" />}>
							{state.text}
						</Pill>
					)}
					<div className="ml-auto flex shrink-0 gap-1.5 sm:gap-2">
						{proxy.kind !== "unreadable" && (
							<>
								<Button variant="outline" size="sm" onClick={() => void run()} loading={testing} aria-label={t("proxies.test")} className={SHORT_BUTTON}>
									<ShortLabel icon={<Zap />}>{t("proxies.test")}</ShortLabel>
								</Button>
								<Button variant="outline" size="sm" onClick={() => void toggle()} aria-label={toggleLabel} className={SHORT_BUTTON}>
									<ShortLabel icon={<Power />}>{toggleLabel}</ShortLabel>
								</Button>
							</>
						)}
						<ConfirmButton
							label={t("common.remove")}
							icon={<Trash2 />}
							variant="destructive"
							title={t("helpers.removeTitle", { name })}
							body={t(proxy.kind === "direct" ? "proxies.removeDirectBody" : "proxies.removeBody")}
							onConfirm={remove}
						/>
					</div>
				</div>
			</div>
			{proxy.kind === "unreadable" && <p className="mt-2 pl-6 text-xs text-amber-300 sm:pl-7">{t("proxies.unreadableHint")}</p>}
			{test?.problem === "failed" && test.detail && (
				<p className="mt-2 select-text pl-6 text-xs text-amber-300 [overflow-wrap:anywhere] sm:pl-7">{test.detail}</p>
			)}
		</div>
	)
}

export function ProxiesCard() {
	const t = useT()
	const { data, error, mutate } = useSWR("/api/admin/proxies", getProxies, { shouldRetryOnError: false })
	const refresh = () => void mutate()

	// An admin without the Operate flag: nothing here is theirs.
	if (error instanceof HelpersUnsupported && error.reason === "forbidden") return null
	if (error instanceof HelpersUnsupported) {
		return (
			<Card title={t("proxies.title")}>
				<p className="text-sm text-zinc-400">{t("proxies.tooOld")}</p>
			</Card>
		)
	}

	const proxies = data?.proxies ?? []
	const inUse = proxies.filter(proxy => proxy.enabled && proxy.kind !== "unreadable")

	async function sort(next: Proxy[]) {
		if (!data) return
		const shown: ProxiesReply = { ...data, proxies: next }
		// The new order shows at once, and goes back if the bot refuses it
		await mutate(shown, { revalidate: false })
		if (!(await orderProxies(next.map(proxy => proxy.id)).catch(() => false))) {
			notify.error(t("proxies.orderFailed"), { description: t("toast.refused") })
		}
		refresh()
	}

	return (
		<Card
			title={t("proxies.title")}
			action={proxies.length ? <Pill tone="neutral" plain>{t("proxies.inUse", { used: inUse.length, total: proxies.length })}</Pill> : undefined}
		>
			<p className="text-sm text-zinc-400">{t("proxies.intro")}</p>
			{data && !data.keySet && <Notice tone="warning" className="mt-3">{t("proxies.needKey")}</Notice>}
			{data && !proxies.length && (
				<Notice tone="info" icon={<House aria-hidden />} className="mt-3">
					{data.fromEnv ? t.plural("proxies.fromEnv", data.fromEnv) : t("proxies.none")}
				</Notice>
			)}
			{proxies.length > 0 && !inUse.length && <Notice tone="warning" className="mt-3">{t("proxies.allOff")}</Notice>}
			{error && !data && <Notice tone="critical" className="mt-3">{t("proxies.loadFailed")}</Notice>}
			{!data && !error && <HelperRowsSkeleton />}
			{proxies.length > 0 && (
				<SortList
					className="mt-3"
					aria-label={t("proxies.title")}
					items={proxies}
					idOf={proxy => proxy.id}
					nameOf={proxy => nameOf(t, proxy)}
					onSort={next => void sort(next)}
				>
					{proxy => <ProxyRow proxy={proxy} place={inUse.includes(proxy) ? inUse.indexOf(proxy) + 1 : null} onChanged={refresh} />}
				</SortList>
			)}
			<AddProxyForm hasDirect={proxies.some(proxy => proxy.kind === "direct")} onAdded={refresh} />
		</Card>
	)
}
