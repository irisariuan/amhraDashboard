"use client"
import { Card, PageHeader, Stat } from "@/components/ui/card"
import { Bone, BoneText, SkeletonView } from "@/components/ui/skeleton"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useT } from "@/components/i18n/i18n-provider"
import type { MessageKey } from "@/lib/i18n/translate"
import { cn } from "@/lib/utils"

/*
  What each page looks like while it loads. Every one is drawn with the frames
  and spacing of the page it stands for, so nothing jumps when that comes:
  change the two together. The player's are in song/skeletons.tsx.
*/

const times = (n: number) => Array.from({ length: n }, (_, i) => i)

/** Line lengths that differ from row to row, like names do */
const WIDTHS = ["w-40", "w-28", "w-48", "w-36", "w-24", "w-44"]
const width = (i: number) => WIDTHS[i % WIDTHS.length]

/** The big heading of an admin page, over its line */
function Heading({ eyebrow, title, intro, children }: { eyebrow: React.ReactNode; title: React.ReactNode; intro?: React.ReactNode; children?: React.ReactNode }) {
	return (
		<div className="border-b border-ink/10 pb-6">
			<div className="text-sm font-medium text-violet-300">{eyebrow}</div>
			<h2 className="mt-1 text-3xl font-bold tracking-tight">{title}</h2>
			{intro && <div className="mt-2 max-w-2xl text-sm text-zinc-400">{intro}</div>}
			{children}
		</div>
	)
}

/** Labels with a value each, as in a definition list */
function Rows({ labels }: { labels: string[] }) {
	return (
		<div>
			{labels.map((label, i) => (
				<div key={label} className="flex items-baseline justify-between gap-3 border-b border-ink/5 py-2 last:border-0">
					<span className="shrink-0 text-sm text-zinc-400">{label}</span>
					<BoneText className={cn("text-sm", width(i))} />
				</div>
			))}
		</div>
	)
}

/** A field under its label, which is known already */
function Field({ label, small, className }: { label: string; small?: boolean; className?: string }) {
	return (
		<div className={cn("space-y-1.5", className)}>
			<p className={small ? "text-xs font-medium text-zinc-400" : "text-sm font-medium leading-none"}>{label}</p>
			<Bone className="h-10 w-full" />
		</div>
	)
}

const SWITCH = "h-6 w-11 rounded-full"

/** A setting in a box: a tick with its words, or a field under its label */
function SettingBox({ tick }: { tick: boolean }) {
	return tick ? (
		<div className="flex min-h-16 items-start gap-3 rounded-lg border border-ink/10 p-3">
			<div className="min-w-0 flex-1 space-y-1">
				<div className="flex min-h-7 items-center">
					<BoneText className="w-36 text-sm" />
				</div>
				<BoneText className="w-4/5 text-xs" />
			</div>
			<Bone className="mt-0.5 h-6 w-11 rounded-full" />
		</div>
	) : (
		<div className="space-y-1.5 rounded-lg border border-ink/10 p-3">
			<div className="flex min-h-7 items-center">
				<BoneText className="w-36 text-sm" />
			</div>
			<Bone className="h-10 w-full" />
			<BoneText className="w-4/5 text-xs" />
		</div>
	)
}

/** A row in a list: a picture, two lines, and what stands at its end */
function PersonRow({ i, end, square, className }: { i: number; end?: string; square?: boolean; className?: string }) {
	return (
		<div className={cn("flex items-center gap-3", className)}>
			<Bone className={cn("h-9 w-9", !square && "rounded-full")} />
			<div className="min-w-0 flex-1">
				<BoneText className={cn("text-sm", width(i))} />
				<BoneText className="w-24 text-xs" />
			</div>
			{end && <Bone className={end} />}
		</div>
	)
}

interface SkeletonColumn {
	header: string
	className?: string
	cell: (row: number) => React.ReactNode
}

/** A DataTable: its search and filters, the rows under their headings, and the pages below. With `item` it is a list while narrow */
function TableSkeleton({
	columns,
	rows,
	item,
	search = rows > 5,
	filters = 0,
	live,
	pages = true,
}: {
	columns: SkeletonColumn[]
	rows: number
	item?: (row: number) => React.ReactNode
	search?: boolean
	filters?: number
	live?: boolean
	pages?: boolean
}) {
	const t = useT()
	return (
		<div className={cn("space-y-4", item && "@container")}>
			<div className="overflow-hidden rounded-xl border border-ink/10 bg-panel">
				{(search || filters > 0 || live) && (
					<div className="flex flex-wrap items-center gap-1 border-b border-ink/10 p-1.5">
						{search && (
							<div className="flex h-9 min-w-0 flex-1 basis-56 items-center gap-2 px-3">
								<Bone className="h-4 w-4 rounded-full" />
								<BoneText className="w-20 text-sm" />
							</div>
						)}
						{times(filters).map(i => (
							<Bone key={i} className="h-9 w-32" />
						))}
						{search && item && <Bone className="h-9 w-32 @[54rem]:hidden" />}
						{live && <Bone className="ml-auto h-9 w-20" />}
					</div>
				)}
				{item && <ListSkeleton rows={rows} item={item} className="rounded-none border-0 bg-transparent @[54rem]:hidden" />}
				<table className={cn("w-full text-sm", item && "hidden @[54rem]:table")}>
					<TableHeader>
						<TableRow>
							{columns.map(column => (
								<TableHead key={column.header} className={cn(column.className, "align-middle")}>
									{column.header}
								</TableHead>
							))}
						</TableRow>
					</TableHeader>
					<TableBody>
						{times(rows).map(row => (
							<TableRow key={row}>
								{columns.map(column => (
									<TableCell key={column.header} className={column.className}>
										{column.cell(row)}
									</TableCell>
								))}
							</TableRow>
						))}
					</TableBody>
				</table>
			</div>
			{pages && (
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
					<BoneText className="mr-auto w-24" />
					<div className="flex items-center gap-2 text-zinc-400">
						<span>{t("table.rowsPerPage")}</span>
						<Bone className="h-8 w-[4.5rem]" />
					</div>
					<Bone className="h-8 w-28" />
				</div>
			)}
		</div>
	)
}

/** A DataTable as a list: its rows in one box */
function ListSkeleton({ rows, item, className }: { rows: number; item: (row: number) => React.ReactNode; className?: string }) {
	return (
		<div className={cn("divide-y divide-ink/5 rounded-xl border border-ink/10 bg-panel", className)}>
			{times(rows).map(i => (
				<div key={i} className="p-3">
					{item(i)}
				</div>
			))}
		</div>
	)
}

/** A row that reads as a line of small things, with its text below */
function LineItem({ i }: { i: number }) {
	return (
		<div className="space-y-1.5">
			<div className="flex items-center gap-2">
				<Bone className="h-6 w-16 rounded-full" />
				<BoneText className="w-12 text-xs" />
				<BoneText className="ml-auto w-14 text-xs" />
			</div>
			<BoneText className={cn("text-sm", width(i))} />
		</div>
	)
}

/** Helper bots on their card, which stands already or comes with the page */
export function HelperRowsSkeleton() {
	return (
		<ListSkeleton
			className="mt-3"
			rows={2}
			item={i => (
				<div className="flex items-center gap-2 sm:gap-3">
					<PersonRow i={i} square className="min-w-0 flex-1" />
					<Bone className="h-7 w-7 rounded-full sm:h-6 sm:w-16" />
					<div className="flex gap-1.5 sm:gap-2">
						<Bone className="h-9 w-9 sm:w-16" />
						<Bone className="h-9 w-9 sm:w-20" />
						<Bone className="h-9 w-9 sm:w-20" />
					</div>
				</div>
			)}
		/>
	)
}

/** The Logs page: what it counts, and a table of lines. On a phone a line stands in one column, with the rest above it */
export function LogsSkeleton() {
	const t = useT()
	const side = "hidden align-top md:table-cell"
	const message = ["w-3/5", "w-4/5", "w-2/5", "w-3/4", "w-1/2"]
	return (
		<SkeletonView className="mx-auto max-w-7xl space-y-6 pb-8">
			<div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/10 pb-6">
				<div>
					<p className="text-sm font-medium text-violet-300">{t("logs.eyebrow")}</p>
					<h2 className="mt-1 text-3xl font-bold tracking-tight">{t("nav.logs")}</h2>
					<p className="mt-2 text-sm text-zinc-400">{t("logs.description")}</p>
				</div>
				<BoneText className="w-40 text-xs" />
			</div>
			<div className="grid grid-cols-3 gap-2 sm:gap-3">
				{(["logs.inMemory", "logs.errors", "logs.warnings"] as const).map(key => (
					<Stat key={key} label={t(key)}>
						<BoneText className="w-12" />
					</Stat>
				))}
			</div>
			<Card>
				<TableSkeleton
					live
					filters={3}
					rows={10}
					columns={[
						{ header: t("logs.colTime"), className: side, cell: () => <BoneText className="w-28 text-xs" /> },
						{ header: t("logs.colLevel"), className: side, cell: () => <Bone className="h-6 w-14 rounded-full" /> },
						{ header: t("logs.colArea"), className: side, cell: i => <BoneText className={i % 2 ? "w-14" : "w-20"} /> },
						{ header: t("logs.colServer"), className: side, cell: i => <BoneText className={i % 3 ? "w-24" : "w-4"} /> },
						{
							header: t("logs.colMessage"),
							className: "w-full align-top",
							cell: i => (
								<div className="space-y-1 md:min-w-56">
									<div className="flex flex-wrap items-center gap-2 text-xs md:hidden">
										<Bone className="h-6 w-14 rounded-full" />
										<BoneText className="w-28" />
										<BoneText className="w-36" />
									</div>
									<BoneText className={message[i % message.length]} />
								</div>
							),
						},
					]}
				/>
			</Card>
		</SkeletonView>
	)
}

export function OverviewSkeleton({ showHelpers }: { showHelpers: boolean }) {
	const t = useT()
	const pill = <Bone className="h-6 w-20 rounded-full" />
	return (
		<SkeletonView className="mx-auto max-w-7xl space-y-4 pb-8 sm:space-y-6">
			<div className="flex flex-wrap items-center gap-3 border-b border-ink/10 pb-4 sm:pb-6">
				<Bone className="h-12 w-12 rounded-xl" />
				<div className="min-w-0 flex-1">
					<p className="text-sm font-medium text-violet-300">{t("overview.adminOnly")}</p>
					<BoneText className="w-44 text-2xl sm:text-3xl" />
				</div>
				<Bone className="h-6 w-20 rounded-full" />
				<Bone className="h-9 w-10" />
			</div>
			<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
				{(["statPlaying", "colListeners", "statServers", "statQueued", "statUptime", "statErrors"] as const).map(key => (
					<Stat key={key} label={t(`overview.${key}`)} note={<BoneText className="w-20" />}>
						<BoneText className="w-12" />
					</Stat>
				))}
			</div>
			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 sm:gap-6">
				<Card title={t("overview.update")} action={pill}>
					<Rows labels={[t("overview.running"), t("pipeline.newestBuild"), t("overview.autoUpdates")]} />
					<div className="mt-4 flex gap-2">
						<Bone className="h-9 w-28" />
						<Bone className="h-9 w-24" />
					</div>
				</Card>
				<Card title={t("overview.maintenance")} action={pill}>
					<Rows labels={[t("overview.nextWindow"), t("overview.repeatingSchedule")]} />
					<div className="mt-4 grid grid-cols-2 gap-3 border-t border-ink/10 pt-4">
						<div className="col-span-2 flex flex-wrap justify-around gap-3">
							<Bone className="size-[148px] rounded-full" />
							<Bone className="size-[148px] rounded-full" />
						</div>
						<Field label={t("overview.reasonShown")} className="col-span-2" />
						<Bone className="h-9 w-40" />
					</div>
					<p className="mt-2 text-xs text-zinc-500">{t("overview.repeatingHint")}</p>
				</Card>
				<Card title={t("overview.system")}>
					<Rows
						labels={(["startedAt", "runtime", "platform", "memory", "latency", "voiceEngine", "voiceSessions", "voiceBuild"] as const).map(key =>
							t(`overview.${key}`),
						)}
					/>
					<BoneText className="mt-4 w-full text-sm" />
					<Bone className="mt-2 h-2 w-full rounded-full" />
				</Card>
			</div>
			<Card title={<BoneText className="w-32" />} action={<Bone className="h-9 w-24" />}>
				<TableSkeleton
					rows={3}
					pages={false}
					item={i => <PersonRow i={i} square end="h-6 w-16 rounded-full" />}
					columns={[
						{ header: t("overview.colServer"), cell: i => <PersonRow i={i} square className="w-48" /> },
						{ header: t("overview.colVoice"), cell: () => <BoneText className="w-24" /> },
						{ header: t("overview.colListeners"), className: "text-right", cell: () => <BoneText className="ml-auto w-6" /> },
						{ header: t("overview.colNowPlaying"), cell: i => <BoneText className={width(i)} /> },
						{ header: t("overview.colQueued"), className: "text-right", cell: () => <BoneText className="ml-auto w-6" /> },
						{ header: t("overview.colState"), cell: () => <Bone className="h-6 w-16 rounded-full" /> },
					]}
				/>
			</Card>
			{showHelpers && (
				<Card title={t("helpers.title")}>
					<BoneText className="w-full max-w-lg text-sm" />
					<HelperRowsSkeleton />
				</Card>
			)}
			{showHelpers && (
				<Card title={t("proxies.title")}>
					<BoneText className="w-full max-w-lg text-sm" />
					<HelperRowsSkeleton />
				</Card>
			)}
			{showHelpers && (
				<Card title={t("cache.title")}>
					<BoneText className="w-full max-w-lg text-sm" />
					<HelperRowsSkeleton />
				</Card>
			)}
		</SkeletonView>
	)
}

export function PipelineSkeleton() {
	const t = useT()
	const pill = <Bone className="h-6 w-20 rounded-full" />
	const releases = (repo: MessageKey) => (
		<Card title={t("pipeline.releases", { repo: t(repo) })} action={<BoneText className="w-8 text-xs" />}>
			<TableSkeleton
				rows={5}
				search
				columns={[
					{ header: t("table.colBuild"), className: "w-full", cell: i => <BoneText className={width(i)} /> },
					{ header: t("table.colPublished"), cell: () => <BoneText className="w-14 text-xs" /> },
				]}
			/>
		</Card>
	)
	return (
		<SkeletonView className="mx-auto max-w-7xl space-y-4 pb-8 sm:space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink/10 pb-4 sm:pb-6">
				<div className="min-w-0">
					<p className="text-sm font-medium text-violet-300">{t("overview.adminOnly")}</p>
					<h2 className="text-2xl font-bold tracking-tight sm:text-3xl">CI/CD</h2>
				</div>
				<BoneText className="w-36 text-xs" />
			</div>
			<div className="grid gap-4 md:grid-cols-2">
				<Card title={t("pipeline.bot")} action={pill}>
					<Rows labels={[t("overview.running"), t("pipeline.newestBuild"), t("pipeline.lastCheck"), t("overview.autoUpdates")]} />
					<Bone className="mt-4 h-9 w-28" />
					<BoneText className="mt-2 w-4/5 text-xs" />
				</Card>
				<Card title={t("pipeline.dashboard")} action={pill}>
					<Rows labels={[t("overview.running"), t("pipeline.newestBuild"), t("pipeline.updates")]} />
					<BoneText className="mt-3 w-full text-xs" />
					<BoneText className="w-3/5 text-xs" />
				</Card>
				<Card title={t("pipeline.recentRuns")} className="md:col-span-2">
					<TableSkeleton
						rows={10}
						filters={2}
						item={i => <LineItem i={i} />}
						columns={[
							{ header: t("table.colResult"), cell: () => <Bone className="h-6 w-16 rounded-full" /> },
							{ header: t("table.colChange"), className: "w-full", cell: i => <BoneText className={i % 2 ? "w-3/5" : "w-2/5"} /> },
							{ header: t("table.colPart"), cell: () => <BoneText className="w-12 text-xs" /> },
							{ header: t("table.colBranch"), cell: () => <BoneText className="w-20 text-xs" /> },
							{ header: t("table.colStarted"), cell: () => <BoneText className="w-14 text-xs" /> },
						]}
					/>
				</Card>
				{releases("pipeline.bot")}
				{releases("pipeline.dashboard")}
				<Card title={t("pipeline.history")} className="md:col-span-2">
					<TableSkeleton
						rows={5}
						search
						filters={2}
						item={i => <LineItem i={i} />}
						columns={[
							{ header: t("logs.colTime"), cell: () => <BoneText className="w-14 text-xs" /> },
							{ header: t("table.colPart"), cell: () => <BoneText className="w-12 text-xs" /> },
							{ header: t("table.colEvent"), cell: () => <Bone className="h-6 w-20 rounded-full" /> },
							{ header: t("table.colVersion"), cell: () => <BoneText className="w-32" /> },
							{ header: t("table.colDetails"), className: "w-full", cell: i => <BoneText className={cn("text-xs", width(i))} /> },
						]}
					/>
				</Card>
			</div>
		</SkeletonView>
	)
}

/** The settings of one server, or of all of them */
export function ServerSettingsSkeleton() {
	const t = useT()
	return (
		<SkeletonView className="space-y-6">
			{(["voice", "chat", "playback"] as const).map(chunk => (
				<Card key={chunk} title={t(`serverSet.chunkLabel.${chunk}`)} hint={t(`serverSet.chunkDesc.${chunk}`)}>
					<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
						{times(4).map(i => (
							<SettingBox key={i} tick={i < 2} />
						))}
					</div>
				</Card>
			))}
		</SkeletonView>
	)
}

export function ServersSkeleton({ legend }: { /** The line that says what "Default" marks */ legend: React.ReactNode }) {
	const t = useT()
	return (
		<SkeletonView className="mx-auto max-w-5xl space-y-6 pb-8">
			<Heading
				eyebrow={<BoneText className="w-32" />}
				title={t("nav.servers")}
				intro={
					<>
						<BoneText className="w-full" />
						<BoneText className="mt-2 w-3/5" />
					</>
				}
			>
				{legend}
				<Bone className="mt-5 h-10 w-full max-w-sm" />
			</Heading>
			{times(2).map(card => (
				<Card key={card} title={<BoneText className="w-24" />} hint={<BoneText className="w-72" />}>
					<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
						{times(4).map(i => (
							<SettingBox key={i} tick={i < 2} />
						))}
					</div>
				</Card>
			))}
		</SkeletonView>
	)
}

/** One of the cards under a server's settings: a form to add something, and what was added */
export function RulesSkeleton({
	icon,
	title,
	hint,
	columns,
	log,
	quiet,
}: {
	icon: React.ReactNode
	title: string
	hint: string
	/** What stands above the columns of its table */
	columns: MessageKey[]
	/** Nothing to add: a long table with a filter */
	log?: boolean
	quiet?: boolean
}) {
	const t = useT()
	return (
		<SkeletonView quiet={quiet}>
			<Card icon={icon} title={title} hint={hint}>
				{!log && (
					<div className="mb-5 space-y-2 rounded-lg border border-ink/10 p-3">
						<Bone className="h-10 w-full" />
						<div className="flex gap-2">
							<Bone className="h-10 flex-1" />
							<Bone className="h-10 w-20" />
						</div>
					</div>
				)}
				<TableSkeleton
					rows={log ? 10 : 2}
					filters={log ? 1 : 0}
					pages={!!log}
					item={i => (
						<div className="flex items-center gap-3">
							<div className="min-w-0 flex-1">
								<BoneText className={cn("text-sm", width(i))} />
								<BoneText className="w-24 text-xs" />
							</div>
							{!log && <Bone className="h-8 w-8" />}
						</div>
					)}
					columns={columns.map((key, column) => ({ header: t(key), cell: i => <BoneText className={cn("text-sm", width(i + column))} /> }))}
				/>
			</Card>
		</SkeletonView>
	)
}

/** The AI song review card, step by step */
export function AiReviewSkeleton({ icon, title, hint, server }: { icon: React.ReactNode; title: string; hint: string; server: boolean }) {
	const t = useT()
	const box = "rounded-lg border border-ink/10 p-3"
	return (
		<SkeletonView quiet>
			<Card icon={icon} title={title} hint={hint}>
				<div className="space-y-3">
					<div className={box}>
						<p className="text-sm font-medium text-zinc-100">{t("songRules.step1")}</p>
						<Bone className={cn("mt-2 max-w-full", server ? "h-10 w-72" : "h-5 w-56")} />
					</div>
					{server && (
						<div className={cn(box, "flex items-start gap-3")}>
							<Bone className="mt-1 h-4 w-4 rounded" />
							<div>
								<p className="text-sm font-medium text-zinc-100">{t("songRules.step2")}</p>
								<p className="text-xs text-zinc-500">{t("songRules.step2Hint")}</p>
							</div>
						</div>
					)}
					<div className={box}>
						<p className="text-sm font-medium text-zinc-100">{t(server ? "songRules.step3" : "songRules.rulesAll")}</p>
						<p className="mb-2 text-xs text-zinc-500">{t("songRules.rulesHint")}</p>
						<Bone className="h-32 w-full" />
						<Bone className="mt-2 h-9 w-24" />
					</div>
					{server && (
						<div className={box}>
							<p className="text-sm font-medium text-zinc-100">{t("songRules.ahead")}</p>
							<p className="mb-2 text-xs text-zinc-500">{t("songRules.aheadHint")}</p>
							<Bone className="mt-1 h-10 w-full" />
						</div>
					)}
					<div className={cn(box, "space-y-2")}>
						<p className="text-sm font-medium text-zinc-100">{t("songRules.testTitle")}</p>
						<div className="flex flex-wrap gap-2">
							<Bone className="h-10 min-w-48 flex-1" />
							<Bone className="h-10 w-48" />
							<Bone className="h-10 w-20" />
						</div>
					</div>
				</div>
			</Card>
		</SkeletonView>
	)
}

export function AdministrationSkeleton({ groups, intro }: { groups: { title: MessageKey; description: MessageKey; keys: string[] }[]; intro: React.ReactNode }) {
	const t = useT()
	return (
		<SkeletonView className="mx-auto max-w-5xl space-y-6 pb-8">
			<Heading eyebrow={t("overview.adminOnly")} title={t("nav.administration")} intro={intro} />
			{groups.map(group => (
				<Card key={group.title} title={t(group.title)} hint={t(group.description)}>
					<div className="grid gap-4 md:grid-cols-2">
						{/* The start and the length of maintenance are one wide field */}
						{group.keys.filter(key => key !== "MAINTENANCE_MINUTES").map(key => (
							<div key={key} className={cn("space-y-1.5", key === "MAINTENANCE_TIME" && "md:col-span-2")}>
								<div className="flex min-h-6 items-center">
									<BoneText className="w-36 text-sm" />
								</div>
								<Bone className={key === "MAINTENANCE_TIME" ? "h-32 w-full" : "h-10 w-full"} />
								<BoneText className="w-3/5 text-xs" />
							</div>
						))}
					</div>
				</Card>
			))}
		</SkeletonView>
	)
}

/** The list on the web admins card */
export function WebAdminsSkeleton({ flags }: { flags: string[] }) {
	return (
		<SkeletonView className="space-y-2">
			<Bone className="mb-4 h-11 w-full" />
			<ListSkeleton
				rows={3}
				item={i => (
					<>
						<PersonRow i={i} className="mb-3" />
						<div className="flex flex-wrap gap-2">
							{flags.map(flag => (
								// As wide as the words it stands for
								<span key={flag} className="amhra-bone rounded-full px-3 py-1 text-sm text-transparent">
									{flag}
								</span>
							))}
						</div>
					</>
				)}
			/>
		</SkeletonView>
	)
}

export function BotProfileSkeleton() {
	const t = useT()
	const presence = (
		<div className="space-y-3">
			<div>
				<p className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.statusLabel")}</p>
				<Bone className="h-9 w-full max-w-sm" />
			</div>
			<div className="grid gap-2 sm:grid-cols-[11rem_1fr]">
				<Field small label={t("botProfile.activityLabel")} />
				<Field small label={t("botProfile.activityText")} />
			</div>
			<div className="flex gap-2">
				<Bone className="h-9 w-20" />
				<Bone className="h-9 w-28" />
			</div>
		</div>
	)
	return (
		<SkeletonView className="mx-auto max-w-5xl space-y-6">
			<PageHeader title={t("botProfile.title")}>{t("botProfile.intro")}</PageHeader>
			<Card title={t("botProfile.mainBot")}>
				<div className="mb-5 flex items-center gap-3">
					<Bone className="h-12 w-12 rounded-full" />
					<div>
						<BoneText className="w-32 text-sm" />
						<BoneText className="w-44 text-xs" />
					</div>
				</div>
				<div className="grid gap-6 lg:grid-cols-2">
					{presence}
					<div className="space-y-4">
						<div>
							<Field small label={t("botProfile.nameLabel")} />
							<p className="mt-1 text-xs text-zinc-500">{t("botProfile.nameHint")}</p>
						</div>
						<div>
							<p className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.descriptionLabel")}</p>
							<Bone className="h-20 w-full" />
							<p className="mt-1 text-xs text-zinc-500">{t("botProfile.descriptionHint")}</p>
							<Bone className="mt-2 h-9 w-20" />
						</div>
						<div>
							<p className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.avatarLabel")}</p>
							<Bone className="h-20 w-full" />
							<Bone className="mt-2 h-9 w-24" />
							<p className="mt-2 text-xs text-zinc-500">{t("botProfile.presets")}</p>
							<div className="mt-1.5 flex flex-wrap gap-2">
								{times(12).map(i => (
									<Bone key={i} className="h-10 w-10 rounded-full" />
								))}
							</div>
						</div>
						<div>
							<p className="mb-1.5 text-xs font-medium text-zinc-400">{t("botProfile.bannerLabel")}</p>
							<Bone className="h-20 w-full" />
							<Bone className="mt-2 h-9 w-24" />
							<p className="mt-1 text-xs text-zinc-500">{t("botProfile.bannerHint")}</p>
						</div>
					</div>
				</div>
			</Card>
			<Card title={t("botProfile.helpers")}>
				<h4 className="text-sm font-semibold text-zinc-200">{t("botProfile.allHelpers")}</h4>
				<p className="mb-3 text-xs text-zinc-500">{t("botProfile.allHelpersHint")}</p>
				{presence}
				<div className="mt-6 rounded-xl border border-ink/10 bg-panel">
					{times(2).map(i => (
						<PersonRow key={i} i={i} className="border-b border-ink/5 px-4 py-3 last:border-0" />
					))}
				</div>
			</Card>
		</SkeletonView>
	)
}

/** The rows of the ticket list */
export function TicketsSkeleton() {
	const t = useT()
	const subject = (i: number) => (
		<div className="space-y-1">
			<BoneText className={i % 2 ? "w-2/5" : "w-3/5"} />
			<BoneText className="w-4/5" />
		</div>
	)
	return (
		<SkeletonView>
			<TableSkeleton
				rows={4}
				pages={false}
				item={i => (
					<div className="space-y-1.5 text-sm">
						{subject(i)}
						<div className="flex items-center gap-2">
							<Bone className="h-6 w-20 rounded-full" />
							<Bone className="h-6 w-16 rounded-full" />
							<BoneText className="w-20 text-xs" />
						</div>
					</div>
				)}
				columns={[
					{ header: t("table.colTicket"), className: "w-full", cell: subject },
					{ header: t("table.colType"), cell: () => <Bone className="h-6 w-16 rounded-full" /> },
					{ header: t("overview.colState"), cell: () => <Bone className="h-6 w-20 rounded-full" /> },
					{ header: t("table.colUpdated"), cell: () => <BoneText className="w-14 text-xs" /> },
				]}
			/>
		</SkeletonView>
	)
}

/** One ticket, under its back button */
export function TicketSkeleton() {
	return (
		<SkeletonView>
			<div className="mb-1 flex items-start justify-between gap-2">
				<BoneText className="w-3/5 text-2xl" />
				<Bone className="h-6 w-20 rounded-full" />
			</div>
			<div className="mb-5 flex items-center gap-2 text-xs">
				<Bone className="h-6 w-16 rounded-full" />
				<BoneText className="w-36" />
			</div>
			<div className="flex flex-col gap-3">
				{times(2).map(i => (
					<div key={i} className={cn("rounded-xl border p-3", i % 2 ? "border-sky-400/25 bg-sky-400/10" : "border-ink/10 bg-panel")}>
						<div className="mb-1.5 flex items-center gap-2 text-xs">
							<Bone className="h-5 w-5 rounded-full" />
							<BoneText className="w-20" />
							<BoneText className="w-28" />
						</div>
						<BoneText className="w-full text-sm" />
						<BoneText className="w-4/5 text-sm" />
					</div>
				))}
			</div>
			<div className="mt-5 flex flex-col gap-2">
				<BoneText className="w-28 text-sm" />
				<Bone className="h-28 w-full" />
				<div className="flex gap-2">
					<Bone className="h-10 w-20" />
					<Bone className="h-10 w-28" />
				</div>
			</div>
		</SkeletonView>
	)
}

export function PrivacySkeleton({ options }: { options: { label: string; description: string }[] }) {
	const t = useT()
	return (
		<SkeletonView className="mx-auto w-full max-w-2xl">
			<PageHeader title={t("nav.privacy")}>
				{t("privacy.intro")} {t("privacy.policyLink")}
			</PageHeader>
			<Card className="flex flex-col divide-y divide-ink/5 py-1 sm:py-1">
				{options.map(({ label, description }) => (
					<div key={label} className="flex items-center justify-between gap-4 py-4">
						<div className="min-w-0 flex-1">
							<p className="font-medium">{label}</p>
							<p className="text-sm text-zinc-500">{description}</p>
						</div>
						<Bone className={SWITCH} />
					</div>
				))}
			</Card>
			<Card className="mt-6" title={t("privacy.deleteTitle")} hint={t("privacy.deleteHint")}>
				<div className="grid gap-2 sm:grid-cols-2">
					{times(4).map(i => (
						<Bone key={i} className="h-10" />
					))}
				</div>
			</Card>
			<Bone className="mt-6 h-10 w-full" />
		</SkeletonView>
	)
}

/** Under the heading of someone's own settings, which stands already */
export function SettingsSkeleton() {
	const t = useT()
	/** A name and its hint beside a control: a switch, or a wider one that goes under them on a phone */
	const line = (label: MessageKey, hint: MessageKey, wide?: string) => (
		<div key={label} className={cn("flex justify-between py-4", wide ? "flex-col gap-2 sm:flex-row sm:items-center sm:gap-4" : "items-center gap-4")}>
			<div className="min-w-0">
				<p className="font-medium">{t(label)}</p>
				<p className="text-sm text-zinc-500">{t(hint)}</p>
			</div>
			<Bone className={wide ? cn("h-10 w-full", wide) : SWITCH} />
		</div>
	)
	const section = (title: MessageKey, intro: MessageKey | null, rows: React.ReactNode) => (
		<Card title={t(title)} hint={intro && t(intro)} className="mb-6 pb-1 sm:pb-1">
			<div className="flex flex-col divide-y divide-ink/5 border-t border-ink/5">{rows}</div>
		</Card>
	)
	return (
		<SkeletonView>
			{section("settings.startTitle", "settings.startIntro", [
				line("settings.startRadio", "settings.startRadioHint", "sm:w-56"),
				line("settings.startLoop", "settings.startLoopHint", "sm:w-56"),
				line("settings.startAutoSkip", "settings.startAutoSkipHint", "sm:w-56"),
			])}
			{section("settings.languageTitle", null, line("settings.language", "settings.languageHint", "sm:w-56"))}
			{section("settings.voiceTitle", "settings.voiceIntro", [
				line("settings.showTranscript", "settings.showTranscriptHint"),
				line("settings.spokenAnswers", "settings.spokenAnswersHint"),
				<div key="languages" className="flex flex-col gap-2 py-4">
					<div>
						<p className="font-medium">{t("settings.voiceLanguages")}</p>
						<p className="text-sm text-zinc-500">{t("settings.voiceLanguagesHint")}</p>
					</div>
					<div className="flex flex-wrap gap-2">
						{times(5).map(i => (
							<Bone key={i} className="h-[1.875rem] w-24 rounded-full" />
						))}
					</div>
				</div>,
				line("settings.voiceOutput", "settings.voiceOutputHint", "sm:w-56"),
			])}
		</SkeletonView>
	)
}

/** The whole dashboard, before it is known who is signed in and what they may open */
export function ShellSkeleton() {
	return (
		<SkeletonView fill className="flex h-full w-full bg-page pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
			<div className="-ml-[env(safe-area-inset-left)] hidden w-[calc(4rem+env(safe-area-inset-left))] shrink-0 flex-col gap-1 overflow-hidden border-r border-ink/10 bg-bar py-4 pl-[calc(0.75rem+env(safe-area-inset-left))] pr-3 sm:flex low:pt-2">
				<Bone className="mx-0.5 mb-4 h-9 w-9 low:mx-1 low:mb-1 low:size-8" />
				{times(8).map(i => (
					<span key={i} className="grid h-10 w-10 shrink-0 place-items-center low:h-11">
						<Bone className="h-5 w-5 rounded-md" />
					</span>
				))}
			</div>
			<div className="flex min-w-0 flex-1 flex-col">
				<div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-ink/10 px-3 pb-1.5 pt-[max(0.5rem,env(safe-area-inset-top))] sm:-mr-[env(safe-area-inset-right)] sm:h-16 sm:flex-nowrap sm:py-0 sm:pl-5 sm:pr-[calc(1.25rem+env(safe-area-inset-right))] low:h-12 low:pl-3 low:pr-[calc(0.75rem+env(safe-area-inset-right))]">
					<span className="ml-1 text-xl font-bold text-zinc-100 sm:text-2xl low:text-xl">Amhra</span>
					<Bone className="ml-auto h-9 w-10 sm:w-24 low:w-9" />
					<Bone className="h-9 w-10 sm:w-24 low:hidden" />
					<div className="flex h-12 w-full items-center gap-1 sm:hidden">
						<Bone className="h-12 w-14" />
						{times(7).map(i => (
							<span key={i} className="grid flex-1 place-items-center">
								<Bone className="h-4 w-4 rounded" />
							</span>
						))}
					</div>
				</div>
			</div>
		</SkeletonView>
	)
}
