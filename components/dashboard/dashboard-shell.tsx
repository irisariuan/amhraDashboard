"use client";
import {
	EyeNoneIcon,
	GearIcon,
	LockClosedIcon,
	DashboardIcon,
	CodeIcon,
	ListBulletIcon,
	MixIcon,
	PersonIcon,
	RocketIcon,
} from "@radix-ui/react-icons";
import { useEffect, useState } from "react";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { usePlayingGuilds } from "@/hooks/use-guilds";
import type { Account } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { AccountView } from "./account-view";
import { AdministrationView } from "./administration-view";
import { LogView } from "./log-tab";
import { OverviewView } from "./overview-view";
import { PipelineView } from "./pipeline-view";
import { PrivacyView } from "./privacy-view";
import { SettingsView } from "./settings-view";
import { PlaybackBar } from "./song/playback-bar";
import { SongDashboard } from "./song/song-dashboard";
import { TrackEditor } from "./tracks/track-editor";
import Image from "next/image";

type View =
	| "overview"
	| "pipeline"
	| "player"
	| "tracks"
	| "settings"
	| "privacy"
	| "account"
	| "logs"
	| "administration";

/**
 * The dashboard chrome: a slim icon sidebar, a guild picker, the active view,
 * and — in the player view — a persistent bottom playback bar.
 */
export function DashboardShell({
	account,
	fixedGuildId,
}: {
	account: Account;
	/** For visitor sessions, the single guild they may control. */
	fixedGuildId?: string;
}) {
	const { data: guilds } = usePlayingGuilds();
	const [chosenGuildId, setGuildId] = useState<string | null>(null);
	const [view, setView] = useState<View>(account.isAdmin ? "overview" : "player");

	// Until one is picked, default to the first available guild
	const guildId = fixedGuildId ?? chosenGuildId ?? guilds[0]?.id ?? null;

	const isVisitor = account.type === "anonymous";
	// The views of one guild's playback, which share its picker and bar
	const onPlayer = view === "player" || view === "tracks";

	const nav: {
		id: View;
		label: string;
		/** Fits under the icon in the phone tab row */
		short?: string;
		icon: React.ReactNode;
		show: boolean;
	}[] = [
		{
			id: "overview",
			label: "Overview",
			icon: <DashboardIcon />,
			show: account.isAdmin,
		},
		{
			id: "pipeline",
			label: "CI/CD",
			icon: <CodeIcon />,
			show: account.isAdmin,
		},
		{ id: "player", label: "Player", icon: <RocketIcon />, show: true },
		{ id: "tracks", label: "Tracks", icon: <MixIcon />, show: true },
		{
			id: "logs",
			label: "Logs",
			icon: <ListBulletIcon />,
			show: account.isAdmin,
		},
		{
			id: "settings",
			label: "Settings",
			icon: <GearIcon />,
			show: !isVisitor,
		},
		{
			id: "privacy",
			label: "Privacy",
			icon: <EyeNoneIcon />,
			show: !isVisitor,
		},
		{
			id: "administration",
			label: "Administration",
			short: "Admin",
			icon: <LockClosedIcon />,
			show: account.isAdmin,
		},
		{
			id: "account",
			label: "Account",
			icon: <PersonIcon />,
			show: !isVisitor,
		},
	];

	return (
		<div className="flex h-full w-full bg-zinc-950 text-zinc-100 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
			{/* Sidebar */}
			<nav className="hidden sm:flex flex-col items-center gap-1 w-16 border-r border-white/10 py-4">
				<Image
					src="/icon.png"
					alt="Amhra Icon"
					width={36}
					height={36}
					className="mb-4 rounded-xl"
				/>
				{nav
					.filter((n) => n.show)
					.map((n) => (
						<button
							key={n.id}
							type="button"
							title={n.label}
							aria-label={n.label}
							aria-current={view === n.id ? "page" : undefined}
							onClick={() => setView(n.id)}
							className={cn(
								"h-10 w-10 rounded-xl grid place-items-center text-zinc-400 hover:text-white hover:bg-white/5 transition-colors",
								view === n.id && "bg-white/10 text-white",
							)}
						>
							{n.icon}
						</button>
					))}
			</nav>

			<div className="flex-1 flex flex-col min-w-0">
				{/* Top bar, including navigation while the sidebar is hidden. */}
				<header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/10 px-3 pb-1.5 pt-[max(0.5rem,env(safe-area-inset-top))] sm:h-16 sm:flex-nowrap sm:px-5 sm:py-0">
					<h1 className="ml-1 text-xl font-bold sm:text-2xl">Amhra</h1>
					{onPlayer && !fixedGuildId && (
						<div className="ml-auto min-w-0 max-w-64 flex-1 sm:w-64 sm:flex-none">
							<Select
								value={guildId ?? undefined}
								onValueChange={setGuildId}
								disabled={guilds.length === 0}
							>
								<SelectTrigger aria-label="Server">
									<SelectValue
										placeholder={
											guilds.length
												? "Select a server"
												: "No active players"
										}
									/>
								</SelectTrigger>
								<SelectContent>
									{guilds.map((g) => (
										<SelectItem key={g.id} value={g.id}>
											{g.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					)}
					<nav
						aria-label="Dashboard navigation"
						className="-mx-1 flex w-[calc(100%+0.5rem)] items-center gap-1 sm:hidden"
					>
						{nav
							.filter((n) => n.show)
							.map((n) => (
								<button
									key={n.id}
									type="button"
									aria-label={n.label}
									aria-current={
										view === n.id ? "page" : undefined
									}
									onClick={() => setView(n.id)}
									className={cn(
										"flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-zinc-400 transition-colors hover:bg-white/5 hover:text-white active:bg-white/10 active:text-white",
										view === n.id &&
											"bg-white/10 text-white",
									)}
								>
									{n.icon}
									<span
										aria-hidden
										className="max-w-full truncate text-[11px] leading-none"
									>
										{n.short ?? n.label}
									</span>
								</button>
							))}
					</nav>
				</header>

				{/* Main view */}
				<main className="flex-1 overflow-auto overscroll-contain p-3 min-h-0 sm:p-5">
					{view === "player" &&
						(guildId ? (
							<SongDashboard guildId={guildId} />
						) : (
							<div className="grid place-items-center h-full text-zinc-500">
								Select a server to start controlling playback.
							</div>
						))}
					{view === "tracks" &&
						(guildId ? (
							<TrackEditor guildId={guildId} />
						) : (
							<div className="grid place-items-center h-full text-zinc-500">
								Select a server to edit its tracks.
							</div>
						))}
					{view === "overview" && account.isAdmin && <OverviewView />}
					{view === "pipeline" && account.isAdmin && <PipelineView />}
					{view === "logs" && account.isAdmin && <LogView />}
					{view === "settings" && !isVisitor && <SettingsView />}
					{view === "privacy" && !isVisitor && <PrivacyView />}
					{view === "account" && !isVisitor && (
						<AccountView account={account} />
					)}
					{view === "administration" && account.isAdmin && (
						<AdministrationView />
					)}
				</main>

				{/* Persistent playback bar */}
				{onPlayer && guildId && (
					<PlaybackBar guildId={guildId} />
				)}
			</div>
		</div>
	);
}
