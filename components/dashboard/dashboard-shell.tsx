"use client";
import { useGoTo } from "@/lib/go-to";
import { holdPlayer, NO_HELD_PLAYER } from "@/lib/held-player";
import {
	EyeNoneIcon,
	FaceIcon,
	GearIcon,
	GlobeIcon,
	LockClosedIcon,
	DashboardIcon,
	CodeIcon,
	ListBulletIcon,
	MixIcon,
	PersonIcon,
	QuestionMarkCircledIcon,
	RocketIcon,
} from "@radix-ui/react-icons";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize2, Minimize2, Plus } from "lucide-react";
import { useWideScreen } from "@/hooks/use-small-screen";
import { useSongAlone } from "@/hooks/use-song-alone";
import { useRef, useState } from "react";
import useSWR from "swr";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { PhoneTabBar } from "./phone-tab-bar";
import { usePlayers } from "@/hooks/use-players";
import { useJoin } from "@/hooks/use-join";
import { getJoinable } from "@/lib/api/join";
import { getManagedServers } from "@/lib/api/servers";
import {
	holdsAdminFlag,
	holdsAnyAdminFlag,
	type Account,
} from "@/lib/api/types";
import { useBarHeight } from "@/lib/page-bars";
import { cn } from "@/lib/utils";
import { AccountView } from "./account-view";
import { AdministrationView } from "./administration-view";
import { BotProfileView } from "./bot-profile-view";
import { LogView } from "./log-tab";
import { OverviewView } from "./overview-view";
import { PipelineView } from "./pipeline-view";
import { PrivacyView } from "./privacy-view";
import { HelpView } from "./help-view";
import { ServerSettingsView } from "./server-settings-view";
import { SettingsView } from "./settings-view";
import { WebAdminsView } from "./web-admins-view";
import { WebsiteSettings } from "./website-settings";
import { LoadingBar, PlaybackBar } from "./song/playback-bar";
import { JoinDialog } from "./song/join-dialog";
import { CoverSwitch } from "./song/cover-switch";
import { type CoverState, MovingCover, useUnlockedVideos } from "./song/moving-cover";
import { NoPlayer } from "./song/no-player";
import { SongDashboard } from "./song/song-dashboard";
import { PlayerSkeleton } from "./song/skeletons";
import { EditorSkeleton, TrackEditor } from "./tracks/track-editor";
import Image from "next/image";
import { useT } from "@/components/i18n/i18n-provider";
import { AccountLanguageSync, LanguagePicker } from "@/components/i18n/language-picker";
import { SlideHighlight } from "@/components/shared/slide-highlight";
import { ThemeSwitch } from "@/components/shared/theme-switch";
import { Button } from "@/components/ui/button"

/** From a full-screen cover to another view and back: it fades with the player's words while the next view comes in (amhra-ui.css) */
const LEAVE = { duration: 0.35, ease: "easeOut" } as const;
const AT_ONCE = { opacity: 0, transition: { duration: 0 } };

type View =
	| "overview"
	| "pipeline"
	| "player"
	| "tracks"
	| "settings"
	| "servers"
	| "privacy"
	| "help"
	| "account"
	| "logs"
	| "profile"
	| "administration";

/**
 * The dashboard chrome: a slim icon sidebar that widens to show labels on
 * hover or focus, a player picker, the active view,
 * and — in the player view — a persistent bottom playback bar.
 */
export function DashboardShell({
	account,
	initialView,
}: {
	account: Account;
	/** The view to open on, such as "help" for the /help page */
	initialView?: "help";
}) {
	const t = useT();
	const { data: players, isLoading, error: playersError } = usePlayers();
	// Not again each time a failed one is retried
	const playersLoading = isLoading && !playersError;
	const [heldBefore, setHeld] = useState(NO_HELD_PLAYER);
	// Web admin comes in pieces; a full admin holds them all
	const anyAdmin = holdsAnyAdminFlag(account);
	const can = (flag: string) => holdsAdminFlag(account, flag);
	const [view, setView] = useState<View>(initialView ?? (anyAdmin ? "overview" : "player"));

	useGoTo(place => {
		const inPlayer = place === "scheduled";
		setView(inPlayer ? "player" : place);
		// Its tab is for the player to open
		return !inPlayer;
	});

	const choices = players?.content ?? [];
	// Kept from one list to the next, so the page never moves to a bot nobody chose
	const held = players ? holdPlayer(heldBefore, players) : heldBefore;
	if (held !== heldBefore) setHeld(held);
	const playerId = held.gone ? null : held.id;
	const openPlayer = (id: string) =>
		setHeld({ id, picked: !choices.some((player) => player.id === id && player.mine), gone: false });
	const openable = new Set(choices.map((player) => player.id));

	const isVisitor = account.type === "anonymous";
	// Server settings are for whoever may change some server's: a web admin,
	// a server's administrators, or a role they chose. Nobody else sees the tab.
	const { data: managed } = useSWR(
		isVisitor ? null : "/api/servers",
		getManagedServers,
		{ shouldRetryOnError: false, revalidateOnFocus: false },
	);
	// A web admin for servers surely may, so their tab is there from the start,
	// and stays if that fails, for the page to say so
	const managesServers = managed ? managed.webAdmin || managed.content.length > 0 : can("servers");
	const onAdministration = can("globalSettings") || can("manageAdmins");
	// The views of one player, which share its picker and bar
	const onPlayer = view === "player" || view === "tracks";

	// The playing song's moving cover is behind the page
	const [cover, setCover] = useState<CoverState>(null);
	useUnlockedVideos();
	const smallCover = useRef<HTMLDivElement>(null);
	const header = useRef<HTMLElement>(null);
	const wide = useWideScreen();
	const { way, exit, view: mainRef, ...alone } = useSongAlone(view === "player" && !!playerId && wide, cover === "open");
	useBarHeight(header, "--page-top");

	const [choosing, setChoosing] = useState(false);
	const { data: joinable = [] } = useSWR(onPlayer ? "/api/joinable" : null, getJoinable, {
		// Kept fresh while they pick from it
		refreshInterval: choosing ? 5000 : 60_000,
	});
	const { joining, join } = useJoin((player) => {
		setHeld({ id: player.id, picked: !player.mine, gone: false });
		// Also when a second try, from the message about the first, got it in
		setChoosing(false);
	});
	// Their own channel has a button of its own; this is for those who may pick others
	const onChoose = joinable.some((channel) => !channel.mine) ? () => setChoosing(true) : undefined;
	const noPlayer = (
		<NoPlayer
			players={players}
			isVisitor={isVisitor}
			left={held.gone}
			joining={joining}
			onJoin={(channel) => void join(channel)}
			onChoose={onChoose}
		/>
	);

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
			label: t("nav.overview"),
			icon: <DashboardIcon />,
			show: anyAdmin,
		},
		{
			id: "pipeline",
			label: t("nav.pipeline"),
			icon: <CodeIcon />,
			show: can("operate"),
		},
		{ id: "player", label: t("nav.player"), icon: <RocketIcon />, show: true },
		{ id: "tracks", label: t("nav.tracks"), icon: <MixIcon />, show: true },
		{
			id: "logs",
			label: t("nav.logs"),
			icon: <ListBulletIcon />,
			show: can("logs"),
		},
		{
			id: "settings",
			label: t("nav.settings"),
			icon: <GearIcon />,
			show: !isVisitor,
		},
		{
			id: "servers",
			label: t("nav.servers"),
			short: t("nav.serversShort"),
			icon: <GlobeIcon />,
			show: managesServers,
		},
		{
			id: "privacy",
			label: t("nav.privacy"),
			icon: <EyeNoneIcon />,
			show: !isVisitor,
		},
		{
			id: "profile",
			label: t("nav.botProfile"),
			short: t("nav.botProfileShort"),
			icon: <FaceIcon />,
			show: can("botProfile"),
		},
		{
			id: "administration",
			label: t("nav.administration"),
			short: t("nav.administrationShort"),
			icon: <LockClosedIcon />,
			show: onAdministration,
		},
		{
			id: "help",
			label: t("nav.help"),
			icon: <QuestionMarkCircledIcon />,
			show: !isVisitor,
		},
		{
			id: "account",
			label: t("nav.account"),
			icon: <PersonIcon />,
			show: !isVisitor,
		},
	];

	return (
		// On a phone the page scrolls as a whole, below the header and the playback
		// bar (lib/page-bars.ts). The track editor fits the screen and scrolls by itself. Clipped,
		// as the glow of a slider at the very bottom would make the page longer
		<div data-over-cover={cover ? "" : undefined} data-song-alone={alone.on ? (alone.idle ? "idle" : "") : undefined} data-song-resting={alone.resting || undefined} className={cn("flex w-full overflow-clip bg-page text-zinc-100 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] sm:h-full", view === "tracks" ? "h-full" : "min-h-full")}>
			<AnimatePresence initial={false}>
				{view === "player" && playerId && (
					// Its box is that of the cover, which lies fixed in it once it is scaled
					<motion.div key="cover" initial={{ opacity: 0, scale: 1.05 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }} transition={LEAVE} className="pointer-events-none fixed inset-x-0 top-0 h-lvh">
						<MovingCover key={playerId} playerId={playerId} small={smallCover} onState={setCover} />
					</motion.div>
				)}
			</AnimatePresence>
			{/*
			 * Sidebar. The outer box keeps a fixed icon-wide slot in the layout;
			 * the inner panel widens over the content on hover or keyboard focus
			 * to show labels, so nothing beside it moves.
			 */}
			<div inert={alone.on} className={cn("relative z-10 hidden w-16 shrink-0 transition-[margin,translate,opacity] duration-500 ease-out motion-reduce:transition-none sm:block", alone.on && "opacity-0", alone.asked && "-ml-16", alone.resting && "-translate-x-full")}>
				<nav
					aria-label={t("nav.label")}
					className={cn(
						"group/sidebar absolute inset-y-0 left-0 z-40 flex w-16 flex-col gap-1 overflow-x-hidden overflow-y-auto border-r border-ink/10 bg-bar px-3 py-4 transition-[width,box-shadow] duration-200 ease-out hover:w-52 hover:shadow-2xl hover:shadow-shade has-[:focus-visible]:w-52 has-[:focus-visible]:shadow-2xl has-[:focus-visible]:shadow-shade motion-reduce:transition-none",
						cover && "bg-bar/60 backdrop-blur-xl in-[.light]:bg-veil/85",
					)}
				>
					<div className="mb-4 flex h-9 items-center gap-3 whitespace-nowrap px-0.5">
						<Image
							src="/amhra-icon-colored.svg"
							unoptimized
							alt={t("common.amhraIcon")}
							width={36}
							height={36}
							className="shrink-0"
						/>
						<span
							aria-hidden
							className="text-lg font-bold opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100 group-has-[:focus-visible]/sidebar:opacity-100"
						>
							Amhra
						</span>
					</div>
					<SlideHighlight selector='[aria-current="page"]' className="rounded-xl bg-chosen" />
					{nav
						.filter((n) => n.show)
						.map((n) => (
							<Button
								key={n.id}
								type="button"
								variant="ghost"
								aria-current={view === n.id ? "page" : undefined}
								onClick={() => setView(n.id)}
								className={cn(
									"relative z-10 w-full shrink-0 justify-start gap-3 rounded-xl px-0 font-normal text-zinc-400 hover:bg-ink/5",
									view === n.id && "text-ink hover:bg-transparent",
								)}
							>
								<span className="grid h-10 w-10 shrink-0 place-items-center">
									{n.icon}
								</span>
								<span className="opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100 group-has-[:focus-visible]/sidebar:opacity-100">
									{n.label}
								</span>
							</Button>
						))}
				</nav>
			</div>

			<div className="relative flex-1 flex flex-col min-w-0">
				{/* Top bar, including navigation while the sidebar is hidden. */}
				<header
					ref={header}
					data-page-bar="top"
					inert={alone.on}
					className={cn("flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-ink/10 px-3 pb-1.5 pt-[max(0.5rem,env(safe-area-inset-top))] max-sm:sticky max-sm:top-0 max-sm:z-20 max-sm:bg-page/85 max-sm:backdrop-blur-md sm:h-16 sm:flex-nowrap sm:px-5 sm:py-0", "sm:transition-[margin,translate,opacity] sm:duration-500 sm:ease-out motion-reduce:transition-none", alone.on && "opacity-0", alone.asked && "-mt-16", alone.resting && "-translate-y-full")}
				>
					<h1 className="ml-1 text-xl font-bold sm:text-2xl">Amhra</h1>
					{onPlayer && (
						<div className="ml-auto flex min-w-0 max-w-72 flex-1 gap-2 sm:w-72 sm:flex-initial">
							<Select
								value={playerId ?? ""}
								onValueChange={openPlayer}
								disabled={choices.length === 0}
							>
								<SelectTrigger aria-label={t("nav.player")} className="min-w-0 [&_[data-mine]]:hidden">
									<SelectValue
										placeholder={
											choices.length
												? t("shell.selectPlayer")
											: t(playersLoading ? "common.loading" : "shell.noPlayers")
										}
									/>
								</SelectTrigger>
								<SelectContent>
									{choices.map((player) => (
										<SelectItem key={player.id} value={player.id}>
											{player.channelName && `#${player.channelName} · `}
											{player.guildName ?? player.id}
											{player.mine && (
												<span data-mine className="text-sky-300"> · {t("shell.yourChannel")}</span>
											)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{onChoose && (
								<Button
									variant="outline"
									size="icon"
									className="shrink-0"
									aria-label={t("join.title")}
									onClick={onChoose}
								>
									<Plus aria-hidden className="h-4 w-4" />
								</Button>
							)}
						</div>
					)}
					{view === "player" && playerId && <CoverSwitch key={playerId} playerId={playerId} />}
					{view === "player" && playerId && (
						<Button ref={way} variant="outline" size="icon" aria-label={t("player.songAlone")} title={t("player.songAlone")} onClick={alone.enter} className="size-9 shrink-0 max-lg:hidden">
							<Maximize2 aria-hidden className="size-4 text-zinc-400" />
						</Button>
					)}
					{/* All there is on a phone, which leaves the room to the server's name. On a computer the bar has the rest, so it is there for the player's own only */}
					<WebsiteSettings saveToAccount={!isVisitor} player={view === "player"} className={cn("shrink-0 sm:order-last sm:size-9", view !== "player" && "sm:hidden", !onPlayer && "max-sm:ml-auto")} />
					<ThemeSwitch className={cn("max-sm:hidden", !onPlayer && "ml-auto")} />
					<LanguagePicker saveToAccount={!isVisitor} className="max-sm:hidden" />
					<PhoneTabBar
						label={t("nav.label")}
						className="-mx-1 w-[calc(100%+0.5rem)] sm:hidden"
						tabs={nav
							.filter((n) => n.show)
							.map((n) => ({
								id: n.id,
								label: n.short ?? n.label,
								ariaLabel: n.label,
								icon: n.icon,
							}))}
						current={view}
						onSelect={setView}
					/>
				</header>

				{/* Main view */}
				{alone.asked && (
					<Button ref={exit} variant="outline" size="icon" aria-label={t("player.leaveSongAlone")} title={t("player.leaveSongAlone")} onClick={alone.leave} className="absolute right-5 top-5 z-30 size-9 bg-page/60 backdrop-blur-md transition-opacity duration-500 not-focus-visible:in-data-[song-alone=idle]:opacity-0">
						<Minimize2 aria-hidden className="size-4 text-zinc-300" />
					</Button>
				)}
				<main
					ref={mainRef}
					data-view={view}
					className={cn(
						"relative flex-1 p-3 sm:min-h-0 sm:overflow-auto sm:overscroll-contain sm:p-5",
						view === "tracks"
							? "min-h-0 overflow-auto overscroll-contain"
							: // A grid, so that what is as high as the view still is
								"max-sm:isolate max-sm:grid max-sm:grid-cols-[minmax(0,1fr)] max-sm:overflow-x-clip max-sm:[--sticky-top:var(--page-top)]",
						// The lists slide out at its side. It goes on below the sidebar and a bit of the playback bar, or the glow around the words would end in a line when those are gone
						view === "player" && "lg:-mb-8 lg:-ml-16 lg:overflow-x-hidden lg:pb-13 lg:pl-21",
						!onPlayer && "max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]",
					)}
				>
					{view === "player" && !playerId && (playersLoading ? <PlayerSkeleton /> : noPlayer)}
					{/* Laid over the next view as it goes, which has its place from the start */}
					<AnimatePresence initial={false} mode="popLayout">
						{view === "player" && playerId && (
							<motion.div key="player" data-player-view initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={cover ? { opacity: 0, pointerEvents: "none" } : AT_ONCE} transition={LEAVE} className="min-w-0 lg:h-full">
								<SongDashboard key={playerId} playerId={playerId} moving={cover === "open"} coverRef={smallCover} openable={openable} onOpen={openPlayer} alone={alone.asked} resting={alone.resting} />
							</motion.div>
						)}
					</AnimatePresence>
					{view === "tracks" &&
						(playerId ? (
							<TrackEditor key={playerId} playerId={playerId} />
						) : playersLoading ? (
							<EditorSkeleton />
						) : noPlayer)}
					{view === "overview" && anyAdmin && (
						<OverviewView showHelpers={can("operate")} />
					)}
					{view === "pipeline" && can("operate") && <PipelineView />}
					{view === "logs" && can("logs") && <LogView />}
					{view === "servers" && managesServers && <ServerSettingsView />}
					{view === "settings" && !isVisitor && <SettingsView />}
					{view === "privacy" && !isVisitor && <PrivacyView />}
					{view === "help" && !isVisitor && <HelpView accountId={account.id} onTeam={can("tickets")} />}
					{view === "account" && !isVisitor && (
						<AccountView account={account} />
					)}
					{view === "profile" && can("botProfile") && <BotProfileView />}
					{view === "administration" && onAdministration && (
						<div className="space-y-6">
							{can("globalSettings") && <AdministrationView mayOperate={can("operate")} />}
							{can("manageAdmins") && <WebAdminsView />}
						</div>
					)}
				</main>

				<JoinDialog
					open={choosing && onPlayer}
					onOpenChange={setChoosing}
					channels={joinable}
					joining={joining}
					onJoin={join}
				/>

				<AccountLanguageSync enabled={!isVisitor} />

				{/* Persistent playback bar */}
				{onPlayer && (playerId ? <PlaybackBar key={playerId} playerId={playerId} /> : playersLoading && <LoadingBar />)}
			</div>
		</div>
	);
}
