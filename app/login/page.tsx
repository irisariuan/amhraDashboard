"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useRef, useState } from "react";
import { FaCheck, FaDiscord, FaLock } from "react-icons/fa";
import { CloudOff, KeyRound } from "lucide-react"
import { notify, retry } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
	getCurrentAccount,
	loginPasskey,
	registerPasskey,
} from "@/lib/api/auth";
import Image from "next/image";
import { rememberNext, useHasRead } from "@/lib/legalRead";
import { useT } from "@/components/i18n/i18n-provider";
import { LanguagePicker } from "@/components/i18n/language-picker";
import { ThemeSwitch } from "@/components/shared/theme-switch";
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function LoginPage(props: { searchParams: SearchParams }) {
	const searchParams = use(props.searchParams);
	const t = useT();
	const router = useRouter();
	const [ticked, setTicked] = useState(searchParams?.checked === "true");
	const readTerms = useHasRead("terms");
	const readPrivacy = useHasRead("privacy");
	// Nobody can agree to what they haven't read, not even by ?checked=true
	const canAgree = readTerms && readPrivacy;
	const agreed = canAgree && ticked;
	const [displayName, setDisplayName] = useState("");
	const [busy, setBusy] = useState(false);
	// Where to go once signed in: only the Help page asks, so only it is allowed
	const next = searchParams?.next === "/help" ? "/help" : "/dashboard";

	// The slider on /terms comes back here; it must not lose where we were going
	useEffect(() => rememberNext(next), [next]);

	// Sent back here by /api/register when the bot couldn't be reached.
	// Once: t changes with the language, which must not show it again.
	const offlineShown = useRef(false);
	useEffect(() => {
		if (searchParams?.error === "bot-offline" && !offlineShown.current) {
			offlineShown.current = true;
			notify.error(t("auth.botOffline"), { description: t("auth.botOfflineHint"), icon: <CloudOff /> });
		}
	}, [searchParams?.error, t]);

	// If already signed in, skip straight to the dashboard.
	useEffect(() => {
		getCurrentAccount().then((a) => {
			// A visitor link sent here from Help must be able to sign in properly
			if (a && !(a.type === "anonymous" && next === "/help")) router.replace(next);
		});
	}, [router, next]);

	async function withBusy(fn: () => Promise<boolean>, cancelMsg: string) {
		setBusy(true);
		try {
			if (await fn()) router.push(next);
			else notify.error(t("auth.tryAgain"), { description: t("auth.tryAgainHint"), action: retry(t, () => void withBusy(fn, cancelMsg)) });
		} catch {
			notify.info(cancelMsg, { description: t("auth.cancelledHint"), icon: <KeyRound /> });
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="min-h-full w-full flex items-center justify-center p-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
			<div className="flex w-full max-w-sm flex-col gap-3">
			<div className="flex gap-2 self-end">
				<ThemeSwitch />
				<LanguagePicker />
			</div>
			<div className="w-full max-w-sm rounded-2xl border border-ink/10 bg-zinc-950 p-6 sm:p-8 flex flex-col gap-5 shadow-2xl">
				<div className="text-center">
					{/* The Amhra banner (no text), edge to edge across the top of the card */}
					<Image
						src="/amhra-banner.webp"
						unoptimized
						width={1400}
						height={494}
						alt=""
						priority
						className="-mx-6 -mt-6 mb-4 block h-auto w-[calc(100%+3rem)] max-w-none rounded-t-2xl sm:-mx-8 sm:-mt-8 sm:w-[calc(100%+4rem)]"
					/>
					<h1 className="text-2xl font-extrabold">Amhra</h1>
					<p className="text-sm text-zinc-400 mt-1">
						{t("auth.tagline")}
					</p>
				</div>

				<Label
					className={cn(
						"-mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 font-normal leading-normal text-zinc-400",
						canAgree ? "cursor-pointer active:bg-ink/5" : "cursor-not-allowed",
					)}
				>
					<Checkbox
						className="size-5"
						checked={agreed}
						disabled={!canAgree}
						aria-describedby={canAgree ? undefined : "read-first"}
						onChange={(e) => setTicked(e.target.checked)}
					/>
					<span>
						{t("auth.agreeBefore")}
						<Link href="/terms" className="text-sky-300 underline">
							{t("auth.terms")}
						</Link>
						{t("auth.agreeMiddle")}
						<Link href="/privacy" className="text-sky-300 underline">
							{t("auth.privacy")}
						</Link>
						{t("auth.agreeAfter")}
					</span>
				</Label>

				{!canAgree && (
					<div className="rounded-lg border border-ink/10 bg-ink/5 p-3 text-sm">
						<p id="read-first" className="flex items-center gap-2 text-zinc-300">
							<FaLock aria-hidden className="shrink-0 text-xs" />
							{t("auth.readFirst")}
						</p>
						<ul className="mt-1">
							{[
								{ href: "/terms", name: t("auth.terms"), read: readTerms },
								{ href: "/privacy", name: t("auth.privacy"), read: readPrivacy },
							].map((doc) => (
								<li key={doc.href}>
									<Link
										href={doc.href}
										className="flex min-h-11 items-center justify-between gap-3 text-sky-300"
									>
										<span className="underline">{doc.name}</span>
										{doc.read ? (
											<span className="flex shrink-0 items-center gap-1.5 text-emerald-400">
												<FaCheck aria-hidden className="text-xs" /> {t("auth.readDone")}
											</span>
										) : (
											<span className="shrink-0 text-zinc-400">{t("auth.readNotYet")}</span>
										)}
									</Link>
								</li>
							))}
						</ul>
					</div>
				)}

				{agreed && (
					<div className="flex flex-col gap-3">
						<Button
							className="h-11"
							disabled={busy}
							onClick={() =>
								withBusy(
									loginPasskey,
									t("auth.signInCancelled"),
								)
							}
						>
							{t("auth.signIn")}
						</Button>

						<div className="flex items-center gap-2 text-xs text-zinc-600">
							<div className="flex-1 h-px bg-ink/10" />
							{t("auth.newHere")}
							<div className="flex-1 h-px bg-ink/10" />
						</div>

						<Input
							placeholder={t("auth.displayName")}
							aria-label={t("auth.displayName")}
							autoComplete="nickname"
							value={displayName}
							onChange={(e) => setDisplayName(e.target.value)}
						/>
						<Button
							variant="secondary"
							className="h-11"
							disabled={busy}
							onClick={() =>
								withBusy(
									() =>
										registerPasskey(
											displayName || undefined,
										),
									t("auth.registerCancelled"),
								)
							}
						>
							{t("auth.register")}
						</Button>

						<Button
							variant="secondary"
							className="h-11 bg-discord hover:bg-discord-dark text-white"
							asChild
						>
							{/* A plain link: /discord is a route handler that sets the OAuth state cookie */}
							<a href="/discord">
								<FaDiscord className="mr-2" /> {t("auth.discord")}
							</a>
						</Button>

						<Link
							href="/invite"
							className="py-2 text-center text-xs text-zinc-500 underline"
						>
							{t("auth.invite")}
						</Link>
					</div>
				)}
			</div>
			<Link href="/help" className="self-center py-2 text-xs text-zinc-500 underline">
				{t("auth.help")}
			</Link>
			</div>
		</div>
	);
}
