"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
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

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function LoginPage(props: { searchParams: SearchParams }) {
	const searchParams = use(props.searchParams);
	const router = useRouter();
	const [agreed, setAgreed] = useState(searchParams?.checked === "true");
	const [displayName, setDisplayName] = useState("");
	const [busy, setBusy] = useState(false);

	// Sent back here by /api/register when the bot couldn't be reached
	useEffect(() => {
		if (searchParams?.error === "bot-offline")
			toast("The Amhra bot is offline right now. Try again in a minute.");
	}, [searchParams?.error]);

	// If already signed in, skip straight to the dashboard.
	useEffect(() => {
		getCurrentAccount().then((a) => {
			if (a) router.replace("/dashboard");
		});
	}, [router]);

	async function withBusy(fn: () => Promise<boolean>, cancelMsg: string) {
		setBusy(true);
		try {
			if (await fn()) router.push("/dashboard");
			else toast("That didn't work. Please try again.");
		} catch {
			toast(cancelMsg);
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="min-h-full w-full flex items-center justify-center p-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
			<div className="w-full max-w-sm rounded-2xl bg-zinc-900 border border-white/10 p-6 sm:p-8 flex flex-col gap-5 shadow-2xl">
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
						Sign in with a passkey — no passwords.
					</p>
				</div>

				<label className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-zinc-400 active:bg-white/5">
					<input
						className="h-5 w-5 shrink-0 accent-indigo-500"
						type="checkbox"
						checked={agreed}
						onChange={(e) => setAgreed(e.target.checked)}
					/>
					<span>
						I agree to the{" "}
						<Link href="/terms" className="text-indigo-400 underline">
							Terms of Service
						</Link>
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
									"Passkey sign-in was cancelled",
								)
							}
						>
							Sign in with a passkey
						</Button>

						<div className="flex items-center gap-2 text-xs text-zinc-600">
							<div className="flex-1 h-px bg-white/10" />
							new here?
							<div className="flex-1 h-px bg-white/10" />
						</div>

						<Input
							placeholder="Display name (optional)"
							aria-label="Display name (optional)"
							autoComplete="nickname"
							value={displayName}
							onChange={(e) => setDisplayName(e.target.value)}
							className="bg-white/5 border-white/10"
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
									"Passkey registration was cancelled",
								)
							}
						>
							Create an account with a passkey
						</Button>

						<Button
							variant="secondary"
							className="h-11 bg-discord hover:bg-discord-dark text-white"
							asChild
						>
							{/* A plain link: /discord is a route handler that sets the OAuth state cookie */}
							<a href="/discord">
								<FaDiscord className="mr-2" /> Continue with
								Discord
							</a>
						</Button>

						<Link
							href="/invite"
							className="py-2 text-center text-xs text-zinc-500 underline"
						>
							Not a user? Add Amhra to your server
						</Link>
					</div>
				)}
			</div>
		</div>
	);
}
