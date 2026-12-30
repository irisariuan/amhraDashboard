"use client";
import { useState } from "react";
import { useGoTo } from "@/lib/go-to";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import type { SongReply } from "@/lib/api/types";
import { AddSongForm } from "./add-song-form";
import { Queue } from "./queue";
import { RadioQueue } from "./radio-queue";
import { Lyrics } from "./lyrics";
import { Suggestions } from "./suggestions";
import { TrackRow } from "./history-item";
import { Schedules } from "./schedule";
import { useT } from "@/components/i18n/i18n-provider"
import { Empty, GLOW_ROOM } from "@/components/ui/empty"
import { History, ListMusic } from "lucide-react"

/** Right-hand column: add form plus tabbed Queue / Scheduled / Lyrics / Suggestions / History. The mix has a view of its own, Tracks. */
export function Panels({
	data,
	playerId,
}: {
	data: SongReply;
	playerId: string;
}) {
	const t = useT();
	const history = Array.from(new Set(data.history ?? [])).reverse();
	const schedules = data.schedules ?? [];

	const [tab, setTab] = useState("queue");
	useGoTo(place => {
		if (place !== "scheduled") return false;
		setTab(place);
		return true;
	});
	return (
		// On a phone held sideways all of it scrolls, as below the field and the tabs there is hardly room for a list. It goes up to the bars, and to the sides for the shadows
		<div data-scrolls-lists className="flex min-w-0 flex-col gap-3 low:-m-3 low:h-[calc(100%+1.5rem)] low:overflow-x-hidden low:overflow-y-auto low:overscroll-contain low:p-3 low:[scrollbar-width:thin] lg:h-full">
			<AddSongForm playerId={playerId} />
			<Tabs
				value={tab}
				onValueChange={setTab}
				className="flex w-full min-w-0 flex-col lg:min-h-0 lg:flex-1"
			>
				{/* Five tabs are wider than a phone: the row scrolls sideways there, and up and down stays with the page */}
				<TabsList className="max-w-full justify-start self-start max-lg:overflow-x-auto max-lg:overflow-y-hidden max-lg:[scrollbar-width:none]">
					<TabsTrigger value="queue">
						{t("player.tabQueue")}
						{data.queue?.length ? ` (${data.queue.length})` : ""}
					</TabsTrigger>
					<TabsTrigger value="scheduled">
						{t("player.tabScheduled")}
						{schedules.length ? ` (${schedules.length})` : ""}
					</TabsTrigger>
					<TabsTrigger value="lyrics">{t("player.tabLyrics")}</TabsTrigger>
					<TabsTrigger value="suggestions">{t("player.tabSuggestions")}</TabsTrigger>
					<TabsTrigger value="history">{t("player.tabHistory")}</TabsTrigger>
				</TabsList>
				{/* As wide as the page and its padding, so that the shadow of words at its sides is not cut off. With room for it below, or it would be something to scroll to. Below lg the page alone scrolls, also while something in here is on its way */}
				<ScrollArea className="-mx-3 mt-2 min-w-0 max-lg:-mb-5 max-lg:[&>[data-radix-scroll-area-viewport]]:overflow-y-hidden! sm:-mx-5 low:-mx-3 lg:mr-0 lg:min-h-0 lg:flex-1 [&>[data-radix-scroll-area-viewport]>div]:px-3 [&>[data-radix-scroll-area-viewport]>div]:pb-5 sm:[&>[data-radix-scroll-area-viewport]>div]:px-5 low:[&>[data-radix-scroll-area-viewport]>div]:px-3 lg:[&>[data-radix-scroll-area-viewport]>div]:pr-2">
					<TabsContent
						value="queue"
						className="mt-0 w-full min-w-0"
					>
						{data.queue?.length > 0 ? (
							<Queue key={playerId} queue={data.queue} playerId={playerId} />
						) : (
							<Empty small icon={<ListMusic />} title={t("player.queueEmpty")} className={GLOW_ROOM} />
						)}
						{data.autoSuggest && data.radioQueue && (
							<RadioQueue songs={data.radioQueue} next={data.isPlaying && !data.queue?.length} playerId={playerId} />
						)}
					</TabsContent>
					<TabsContent
						value="scheduled"
						className="mt-0 w-full min-w-0"
					>
						<Schedules
							playerId={playerId}
							schedules={schedules}
							isPlaying={data.isPlaying}
							queues={data.queues?.map(queue => queue.id) ?? []}
						/>
					</TabsContent>
					<TabsContent
						value="lyrics"
						className="mt-0 w-full min-w-0"
					>
						<Lyrics data={data} playerId={playerId} />
					</TabsContent>
					<TabsContent
						value="suggestions"
						className="mt-0 w-full min-w-0"
					>
						<Suggestions playerId={playerId} />
					</TabsContent>
					<TabsContent
						value="history"
						className="mt-0 w-full min-w-0"
					>
						{history.length > 0 ? (
							<div className="flex flex-col gap-1.5">
								{history.map((url) => (
									<TrackRow
										key={url}
										url={url}
										playerId={playerId}
									/>
								))}
							</div>
						) : (
							<Empty small icon={<History />} title={t("player.historyEmpty")} className={GLOW_ROOM} />
						)}
					</TabsContent>
					<ScrollBar />
				</ScrollArea>
			</Tabs>
		</div>
	);
}
