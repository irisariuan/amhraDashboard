"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useRef, useState } from "react";
import { FaDiscord } from "react-icons/fa";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	getCurrentAccount,
	loginPasskey,
	registerPasskey,
} from "@/lib/api/auth";
import Image from "next/image";
import { useT } from "@/components/i18n/i18n-provider";
import { LanguagePicker } from "@/components/i18n/language-picker";
import { ThemeSwitch } from "@/components/shared/theme-switch";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function LoginPage(props: { searchParams: SearchParams }) {
	const searchParams = use(props.searchParams);
	const t = useT();
	const router = useRouter();
	const [agreed, setAgreed] = useState(searchParams?.checked === "true");
	const [displayName, setDisplayName] = useState("");
	const [busy, setBusy] = useState(false);
	// Where to go once signed in: only the Help page asks, so only it is allowed
	const next = searchParams?.next === "/help" ? "/help" : "/dashboard";

	// Sent back here by /api/register when the bot couldn't be reached.
	// Once: t changes with the language, which must not show it again.
	const offlineShown = useRef(false);
	useEffect(() => {
		if (searchParams?.error === "bot-offline" && !offlineShown.current) {
			offlineShown.current = true;
			toast(t("auth.botOffline"));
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
			else toast(t("auth.tryAgain"));
		} catch {
			toast(cancelMsg);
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
			<div className="w-full max-w-sm rounded-2xl bg-zinc-900 border border-ink/10 p-6 sm:p-8 flex flex-col gap-5 shadow-2xl">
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

				<label className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-zinc-400 active:bg-ink/5">
					<input
						className="h-5 w-5 shrink-0 accent-indigo-500"
						type="checkbox"
						checked={agreed}
						onChange={(e) => setAgreed(e.target.checked)}
					/>
					<span>
						{t("auth.agreeBefore")}
						<Link href="/terms" className="text-indigo-400 underline">
							{t("auth.terms")}
						</Link>
						{t("auth.agreeMiddle")}
						<Link href="/privacy" className="text-indigo-400 underline">
							{t("auth.privacy")}
						</Link>
						{t("auth.agreeAfter")}
					</span>
				</label>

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
							className="bg-ink/5 border-ink/10"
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
