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
import { PanelRightClose, PanelRightOpen, Plus } from "lucide-react";
import { useLowScreen, useWideScreen } from "@/hooks/use-small-screen";
import { useListsAway } from "@/hooks/use-lists-away";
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
	// They set the player's fonts and colours for every server there
	const editsLooks = can("globalSettings");
	const onServers = managesServers || editsLooks;
	const onAdministration = can("globalSettings") || can("manageAdmins");
	// The views of one player, which share its picker and bar
	const onPlayer = view === "player" || view === "tracks";

	// The playing song's moving cover is behind the page
	const [cover, setCover] = useState<CoverState>(null);
	useUnlockedVideos();
	const smallCover = useRef<HTMLDivElement>(null);
	const header = useRef<HTMLElement>(null);
	const wide = useWideScreen();
	const low = useLowScreen();
	const { view: mainRef, ...lists } = useListsAway(view === "player" && !!playerId && (wide || low), cover === "open");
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
			show: onServers,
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
		<div data-over-cover={cover ? "" : undefined} data-lists-away={lists.away ? "" : undefined} className={cn("flex w-full overflow-clip bg-page text-zinc-100 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] sm:h-full", view === "tracks" ? "h-full" : "min-h-full")}>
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
			 * to show labels, so nothing beside it moves. A phone held sideways has
			 * no cursor to widen it, so there they are below the icons. Its
			 * background, like that of the bars, goes on beside the notch.
			 */}
			<div className="relative -ml-[env(safe-area-inset-left)] hidden w-[calc(4rem+env(safe-area-inset-left))] shrink-0 sm:block">
				<nav
					aria-label={t("nav.label")}
					className={cn(
						"group/sidebar absolute inset-y-0 left-0 z-40 flex w-full flex-col gap-1 overflow-x-hidden overflow-y-auto border-r border-ink/10 bg-bar py-4 pl-[calc(0.75rem+env(safe-area-inset-left))] pr-3 low:pb-[max(0.5rem,env(safe-area-inset-bottom))] low:pl-[calc(0.25rem+env(safe-area-inset-left))] low:pr-1 low:pt-2 low:[scrollbar-width:none] transition-[width,box-shadow] duration-200 ease-out unlow:hover:w-[calc(13rem+env(safe-area-inset-left))] unlow:hover:shadow-2xl unlow:hover:shadow-shade unlow:has-[:focus-visible]:w-[calc(13rem+env(safe-area-inset-left))] unlow:has-[:focus-visible]:shadow-2xl unlow:has-[:focus-visible]:shadow-shade motion-reduce:transition-none",
						cover && "bg-bar/60 backdrop-blur-xl in-[.light]:bg-veil/85",
					)}
				>
					<div className="mb-4 flex h-9 shrink-0 items-center gap-3 whitespace-nowrap px-0.5 low:mb-1 low:h-8 low:justify-center low:px-0">
						<Image
							src="/amhra-icon-colored.svg"
							unoptimized
							alt={t("common.amhraIcon")}
							width={36}
							height={36}
							className="shrink-0 low:size-8"
						/>
						<span
							aria-hidden
							className="text-lg font-bold opacity-0 low:hidden transition-opacity duration-200 group-hover/sidebar:opacity-100 group-has-[:focus-visible]/sidebar:opacity-100"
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
									"relative z-10 w-full shrink-0 justify-start gap-3 rounded-xl px-0 font-normal text-zinc-400 hover:bg-ink/5 low:h-11 low:flex-col low:justify-center low:gap-1 low:py-0",
									view === n.id && "text-ink hover:bg-transparent",
								)}
							>
								<span className="grid h-10 w-10 shrink-0 place-items-center low:size-4">
									{n.icon}
								</span>
								<span className="opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100 group-has-[:focus-visible]/sidebar:opacity-100 low:sr-only">
									{n.label}
								</span>
								<span aria-hidden className="hidden max-w-full truncate text-[10px] leading-tight low:block">
									{n.short ?? n.label}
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
					className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-ink/10 px-3 pb-1.5 pt-[max(0.5rem,env(safe-area-inset-top))] max-sm:sticky max-sm:top-0 max-sm:z-20 max-sm:bg-page/85 max-sm:backdrop-blur-md sm:-mr-[env(safe-area-inset-right)] sm:h-16 sm:flex-nowrap sm:py-0 sm:pl-5 sm:pr-[calc(1.25rem+env(safe-area-inset-right))] low:h-12 low:pl-3 low:pr-[calc(0.75rem+env(safe-area-inset-right))]"
				>
					<h1 className={cn("ml-1 text-xl font-bold sm:text-2xl low:text-xl", onPlayer && "low:sr-only")}>Amhra</h1>
					{onPlayer && (
						<div className="ml-auto flex min-w-0 max-w-72 low:ml-0 low:mr-auto flex-1 gap-2 sm:w-72 sm:flex-initial">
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
						<Button data-lists-button variant="outline" size="icon" aria-label={t(lists.away ? "player.showLists" : "player.hideLists")} title={t(lists.away ? "player.showLists" : "player.hideLists")} onClick={lists.toggle} className="hidden size-9 shrink-0 beside:inline-flex">
							{lists.away ? <PanelRightOpen aria-hidden className="size-4 text-zinc-400" /> : <PanelRightClose aria-hidden className="size-4 text-zinc-400" />}
						</Button>
					)}
					{/* All there is on a phone, also held sideways, which leaves the room to the server's name. On a computer the bar has the rest, so it is there for the player's own only */}
					<WebsiteSettings saveToAccount={!isVisitor} player={view === "player"} className={cn("shrink-0 sm:order-last sm:size-9", view !== "player" && "sm:unlow:hidden", !onPlayer && "max-sm:ml-auto low:ml-auto")} />
					<ThemeSwitch className={cn("max-sm:hidden low:hidden", !onPlayer && "ml-auto")} />
					<LanguagePicker saveToAccount={!isVisitor} className="max-sm:hidden low:hidden" />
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
				<main
					ref={mainRef}
					data-view={view}
					className={cn(
						"relative flex-1 p-3 sm:min-h-0 sm:overflow-auto sm:overscroll-contain sm:p-5 low:p-3",
						view === "tracks"
							? "min-h-0 overflow-auto overscroll-contain"
							: // A grid, so that what is as high as the view still is
								"max-sm:isolate max-sm:grid max-sm:grid-cols-[minmax(0,1fr)] max-sm:overflow-x-clip max-sm:[--sticky-top:var(--page-top)]",
						// The lists slide out at its side.
						view === "player" && "beside:overflow-x-hidden",
						!onPlayer && "max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] low:pb-[max(0.75rem,env(safe-area-inset-bottom))]",
					)}
				>
					{view === "player" && !playerId && (playersLoading ? <PlayerSkeleton /> : noPlayer)}
					{/* Laid over the next view as it goes, which has its place from the start */}
					<AnimatePresence initial={false} mode="popLayout">
						{view === "player" && playerId && (
							<motion.div key="player" data-player-view initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={cover ? { opacity: 0, pointerEvents: "none" } : AT_ONCE} transition={LEAVE} className="min-w-0 beside:h-full">
								<SongDashboard key={playerId} playerId={playerId} moving={cover === "open"} coverRef={smallCover} openable={openable} onOpen={openPlayer} away={lists.away} />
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
					{view === "servers" && onServers && <ServerSettingsView editsLooks={editsLooks} />}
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
