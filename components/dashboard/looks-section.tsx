"use client"
import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from "react"
import { ArrowLeft, Check, ChevronRight, MicVocal, Palette, Play, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react"
import useSWR from "swr"
import { useT } from "@/components/i18n/i18n-provider"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Button } from "@/components/ui/button"
import { ColorInput } from "@/components/ui/color-input"
import { Combobox } from "@/components/ui/combobox"
import { ConfirmButton, useConfirm } from "@/components/ui/confirm"
import { DataTable } from "@/components/ui/data-table"
import { Empty } from "@/components/ui/empty"
import { Fold } from "@/components/ui/fold"
import { Input } from "@/components/ui/input"
import { Notice } from "@/components/ui/notice"
import { Picture } from "@/components/ui/picture"
import { Pill } from "@/components/ui/pill"
import { RadioGroup, RadioItem } from "@/components/ui/radio-group"
import { Segmented } from "@/components/ui/segmented"
import { Slider } from "@/components/ui/slider"
import { Skeleton } from "@/components/ui/skeleton"
import { notify, retry } from "@/components/ui/toast"
import { type AddedFont, addFont, chooseAgain, describeFont, findArtists, findFonts, type FontError, type FoundFont, getArtistLooks, getLooks, type Looks, removeFont, sampleUrl, saveColour, saveFont } from "@/lib/api/looks"
import type { SongInfo, TitleFont } from "@/lib/api/types"
import { useCoverColour } from "@/hooks/use-cover-colour"
import { logoWidth, useLogoLook } from "@/lib/artist-logo"
import { albumCoversOf } from "@/lib/cover-turn"
import { formatBytes } from "@/lib/format"
import { LANG_TAGS } from "@/lib/i18n/config"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { FAMILIES, familyOf, LEANS, loadFont, lookOf, useTitleFont } from "@/lib/title-font"
import { cn } from "@/lib/utils"
import { ArtistLogo } from "./song/artist-logo"

/** The bot's automatic choice, among the fonts to pick from */
const AUTOMATIC = "auto"
/** For an artist whose logo tells nothing of its letters */
const USUAL = { weight: 700, slant: 0, spacing: 0 }
/** What a browser leans at, whatever is asked for (degrees) */
const LEANING = 12
/** Before a typed name is searched for (ms) */
const TYPING = 350
/** For songs that are on none */
const NO_ALBUM = "none"
/** What the colour is at first, when none was picked before */
const FIRST = "#5ce1ff"

const ERRORS: Record<FontError, MessageKey> = {
	unknown: "look.error.unknown",
	full: "look.error.full",
	there: "look.error.there",
	unreachable: "look.error.unreachable",
	unusable: "look.error.unusable",
	failed: "toast.refused",
}

/** Languages by the names Fontsource has for their letters. Those that are not here are named by their own word */
const LETTERS: Record<string, [type: "language" | "script", code: string]> = {
	latin: ["script", "Latn"],
	cyrillic: ["script", "Cyrl"],
	greek: ["script", "Grek"],
	arabic: ["script", "Arab"],
	hebrew: ["script", "Hebr"],
	thai: ["script", "Thai"],
	devanagari: ["script", "Deva"],
	vietnamese: ["language", "vi"],
	japanese: ["language", "ja"],
	korean: ["language", "ko"],
	"chinese-simplified": ["language", "zh-Hans"],
	"chinese-traditional": ["language", "zh-Hant"],
	"chinese-hongkong": ["language", "zh-HK"],
}

/** Which languages a font has letters for, the ones most looked for first */
function Languages({ of, tag }: { of: string[]; tag: string }) {
	const known = Object.keys(LETTERS).filter(name => of.includes(name))
	const more = of.filter(name => !LETTERS[name] && !name.endsWith("-ext") && !/^(extra|symbols|math|emoji)/.test(name)).length
	return (
		<>
			{known.map(name => {
				const [type, code] = LETTERS[name]
				return <Pill key={name} plain className="py-0 text-xs font-normal">{new Intl.DisplayNames([tag], { type }).of(code)}</Pill>
			})}
			{more > 0 && <Pill plain className="py-0 text-xs font-normal">+{more}</Pill>}
		</>
	)
}

/** A song's title in a font, once that is there */
function Sample({ font, title }: { font: TitleFont; title: string }) {
	const [ready, setReady] = useState(false)
	const id = `${font.family} ${font.added?.version}`
	useEffect(() => {
		let here = true
		void loadFont(font, title).catch(() => {}).then(() => here && setReady(true))
		return () => {
			here = false
		}
		// Its weight and the rest are only styles of the same files
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [id, title])
	return (
		<span className={cn("block overflow-hidden text-xl/8 text-zinc-100 transition-opacity duration-300", !ready && "opacity-0")}>
			<span style={lookOf(font)} className="block truncate px-[0.15em] -mx-[0.15em]">{title}</span>
		</span>
	)
}

function fontOf({ id, version, weights, variable, italic, category }: AddedFont) {
	return { family: `added:${id}`, added: { id, version, weights, variable, italic, hand: category === "handwriting" } }
}

const LOOKS = "/api/admin/looks"

/**
 * How the player looks with an artist's songs, on every server: the font of the title over a full-screen cover and
 * the page's colour for an album. For admins, who pick any artist the bot knows and see each step in a preview.
 */
export function LooksSection() {
	const t = useT()
	const { data: looks, error, mutate } = useSWR<Looks | null>(LOOKS, getLooks, { shouldRetryOnError: false })
	const [artist, setArtist] = useState<string | null>(null)
	return (
		<Fold title={t("look.title")} hint={<span className="whitespace-normal">{t("look.hint")}</span>} icon={<Palette />}>
			{looks === null ? (
				<Notice tone="info">{t("look.oldBot")}</Notice>
			) : error && !looks ? (
				<Notice tone="critical">{t("look.loadFailed")}</Notice>
			) : !looks ? (
				<Skeleton className="h-64" />
			) : (
				<div className="grid grid-cols-1 gap-4">
					{artist ? <Artist key={artist} id={artist} looks={looks} onSaved={() => void mutate()} onBack={() => setArtist(null)} /> : <Artists onPick={setArtist} />}
					<Library looks={looks} onChanged={() => void mutate()} />
				</div>
			)}
		</Fold>
	)
}

/** What is typed, once the typing stops */
function useTyped(text: string) {
	const [typed, setTyped] = useState("")
	useEffect(() => {
		const timer = setTimeout(() => setTyped(text.trim()), TYPING)
		return () => clearTimeout(timer)
	}, [text])
	return typed
}

function Artists({ onPick }: { onPick: (id: string) => void }) {
	const t = useT()
	const [text, setText] = useState("")
	const asked = useTyped(text)
	const { data: artists, error } = useSWR([LOOKS, "artists", asked], () => findArtists(asked), { keepPreviousData: true, shouldRetryOnError: false })
	return (
		<div className="grid grid-cols-1 gap-3">
			<Input type="search" value={text} onChange={event => setText(event.target.value)} placeholder={t("look.findArtist")} aria-label={t("look.findArtist")} />
			{error && !artists ? (
				<Notice tone="critical">{t("look.loadFailed")}</Notice>
			) : !artists ? (
				<Skeleton className="h-48" />
			) : artists.length === 0 ? (
				<Empty small icon={<MicVocal />} title={t("look.noArtists")}>{t("look.noArtistsHint")}</Empty>
			) : (
				<DataTable
					rows={artists}
					rowKey={({ id }) => id}
					searchLabel={false}
					onOpen={({ id }) => onPick(id)}
					item={({ id, name, byHand }) => (
						<div className="flex min-h-8 items-center gap-2">
							<button type="button" onClick={() => onPick(id)} className="min-w-0 flex-1 truncate rounded-sm text-left text-sm font-medium text-zinc-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60">{name}</button>
							{byHand && <Pill plain className="shrink-0 py-0 text-xs font-normal">{t("look.byHand")}</Pill>}
							<ChevronRight aria-hidden className="size-4 shrink-0 text-zinc-500" />
						</div>
					)}
				/>
			)}
		</div>
	)
}

/** What is tried out, seen in the preview alone. `undefined` is as saved, null the automatic one */
interface Draft {
	font?: TitleFont | null
	/** By album */
	colours: Record<string, string | null>
}

const NOTHING: Draft = { colours: {} }

/** What is left of a draft once these parts are saved: what was changed since stays */
function without(draft: Draft, saved: Draft): Draft {
	return {
		font: draft.font === saved.font ? undefined : draft.font,
		colours: Object.fromEntries(Object.entries(draft.colours).filter(([id, colour]) => saved.colours[id] !== colour)),
	}
}

function Artist({ id, looks, onSaved, onBack }: { id: string; looks: Looks; onSaved: () => void; onBack: () => void }) {
	const t = useT()
	const { ask, box } = useConfirm()
	const { data: artist, error, mutate } = useSWR([LOOKS, "artist", id], () => getArtistLooks(id), { shouldRetryOnError: false })
	const [draft, setDraft] = useState(NOTHING)
	const [saving, setSaving] = useState(false)
	const [choosing, setChoosing] = useState(false)
	const [picked, setPicked] = useState<string | null>(null)
	const changed = draft.font !== undefined || Object.keys(draft.colours).length > 0
	const back = (
		<Button variant="ghost" size="sm" icon={<ArrowLeft aria-hidden className="size-4" />} onClick={() => (changed ? ask({ title: t("look.leave"), body: t("admin.unsaved"), label: t("admin.discard"), yes: onBack }) : onBack())} className="-ml-2 self-start justify-self-start">{t("look.allArtists")}</Button>
	)
	if (!artist)
		return (
			<div className="grid grid-cols-1 gap-3">
				{back}
				{error ? <Notice tone="critical">{t("look.loadFailed")}</Notice> : <Skeleton className="h-64" />}
			</div>
		)

	const { name, albums } = artist
	const added = (font: TitleFont | null) => {
		const own = font && looks.fonts.find(({ id }) => font.family === `added:${id}`)
		return font && (own ? { ...font, ...fontOf(own) } : font)
	}
	const font = draft.font !== undefined ? draft.font : added(artist.fontByHand)
	const chosen = added(artist.fontChosen)
	const album = albums.find(one => (one.id ?? NO_ALBUM) === picked) ?? albums[0]
	const song = album?.song
	const savedColour = song?.colour ?? null
	const colour = album?.id && draft.colours[album.id] !== undefined ? draft.colours[album.id] : savedColour
	const from = font ?? chosen ?? USUAL
	const settings = { weight: from.weight, slant: from.slant, spacing: from.spacing }
	const fonts = [
		...Object.entries(FAMILIES).map(([family, { name }]) => ({ name, font: { family, ...settings } as TitleFont })),
		...looks.fonts.map(one => ({ name: one.name, font: { ...settings, ...fontOf(one) } as TitleFont })),
	]
	const nameOf = (one: TitleFont) => fonts.find(({ font }) => font.family === one.family)?.name ?? FAMILIES.plain.name
	const title = song?.title ?? name
	const hasLogo = albums.some(({ song }) => song.artistLogo)
	const setFont = (font: TitleFont | null) => setDraft(last => ({ ...last, font }))
	const setColour = (colour: string | null) => album?.id && setDraft(last => ({ ...last, colours: { ...last.colours, [album.id!]: colour } }))
	const refresh = async () => {
		onSaved()
		await mutate().catch(() => {})
	}

	async function save() {
		setSaving(true)
		const now = draft
		const done = await Promise.all([
			now.font === undefined || saveFont(id, name, now.font),
			...Object.entries(now.colours).map(([albumId, colour]) => saveColour(albumId, albums.find(({ id }) => id === albumId)?.song.album ?? "", colour)),
		])
		if (!done.includes(false)) await refresh()
		setSaving(false)
		if (done.includes(false)) return notify.error(t("common.saveFailed"), { action: retry(t, () => void save()) })
		notify.success(t("look.saved"), { description: t("look.savedHint") })
		setDraft(last => without(last, now))
	}

	async function chooseAnew() {
		setChoosing(true)
		const { font } = draft
		const done = await chooseAgain(id)
		if (done) await refresh()
		setChoosing(false)
		if (!done) return notify.error(t("common.saveFailed"), { action: retry(t, () => void chooseAnew()) })
		notify.success(t("look.choosing"), { description: t("look.choosingHint") })
		setDraft(last => without(last, { font, colours: {} }))
	}

	return (
		<div className="flex min-w-0 flex-col gap-4">
			{box}
			{back}
			<div className="grid grid-cols-1 gap-x-6 gap-y-4 lg:grid-cols-2 lg:items-start">
				{/* Stays in view, however far the fonts are scrolled */}
				<div className="sticky top-[calc(var(--sticky-top,0px)+0.5rem)] z-20 min-w-0 lg:top-4">
					<Preview song={song} artist={name} title={title} videoId={album?.videoId} font={font ?? (song?.artistLogo ? chosen : null)} colour={colour} />
				</div>
				<div className="flex min-w-0 flex-col gap-4">
					<Part title={t("look.font")} hint={t("look.fontHint", { artist: name })}>
						<RadioGroup
							aria-label={t("look.font")}
							value={font?.family ?? AUTOMATIC}
							onValueChange={family => setFont(fonts.find(one => one.font.family === family)?.font ?? null)}
							className="max-h-80 grid-cols-1 overflow-y-auto overscroll-contain p-1 -m-1 sm:grid-cols-2"
						>
							<RadioItem value={AUTOMATIC} description={chosen ? t("look.chose", { font: nameOf(chosen) }) : t(looks.canChoose && hasLogo ? "look.notYet" : "look.usual")} className="sm:col-span-2">
								{t("look.automatic")}
							</RadioItem>
							{fonts.map(({ name, font }) => (
								<RadioItem key={font.family} value={font.family} description={name}>
									<Sample font={font} title={title} />
								</RadioItem>
							))}
						</RadioGroup>
						{font && <Settings font={font} onChange={setFont} />}
						{looks.canChoose && hasLogo && (artist.fontByHand || artist.fontChosen) && (
							<Button variant="outline" size="sm" icon={<Sparkles aria-hidden className="size-4" />} loading={choosing} onClick={() => void chooseAnew()} className="self-start">{t("look.again")}</Button>
						)}
					</Part>
					{albums.length > 0 && (
						<Part title={t("look.colour")} hint={album?.id ? t("look.colourHint", { album: song?.album ?? title }) : t("look.noAlbum", { title })}>
							{albums.length > 1 && (
								<Combobox
									aria-label={t("look.album")}
									value={album?.id ?? NO_ALBUM}
									onValueChange={setPicked}
									options={albums.map(({ id, song }) => ({ value: id ?? NO_ALBUM, label: song.album ?? song.title, hint: (id && draft.colours[id] !== undefined ? draft.colours[id] : song.colour) ? t("look.ownColour") : undefined }))}
								/>
							)}
							{album?.id && (
								<>
									<Segmented aria-label={t("look.colour")} value={colour !== null} onChange={own => setColour(own ? (savedColour ?? FIRST) : null)} options={[{ value: false, label: t("look.fromCover") }, { value: true, label: t("look.ownColour") }]} className="self-start" />
									{colour !== null && <ColorInput aria-label={t("look.ownColour")} value={colour} onChange={setColour} />}
									{colour !== null && <p className="text-xs text-zinc-500">{t("look.readable")}</p>}
								</>
							)}
						</Part>
					)}
				</div>
			</div>
			<div className={cn("sticky bottom-0 z-20 -mx-4 flex items-center gap-2 border-t border-ink/10 bg-page/90 px-4 py-3 backdrop-blur-xl max-sm:[&>button]:px-3", !changed && "hidden")}>
				<Button icon={<Check aria-hidden className="size-4" />} loading={saving} onClick={() => void save()}>{t("look.save")}</Button>
				<Button variant="ghost" icon={<RotateCcw aria-hidden className="size-4" />} disabled={saving} onClick={() => setDraft(NOTHING)}>{t("look.drop")}</Button>
			</div>
		</div>
	)
}

/** The player in small, as over a full-screen cover: the song's name, the artist's logo, and the page's colour in its bar */
function Preview({ song, artist, title, videoId, font, colour }: { song: SongInfo | undefined; artist: string; title: string; videoId: string | undefined; font: TitleFont | null; colour: string | null }) {
	const t = useT()
	const logoRef = useRef<HTMLButtonElement>(null)
	const [picture, setPicture] = useState<{ image: HTMLImageElement } | null>(null)
	const tint = useCoverColour(picture, false, colour)
	const logo = useLogoLook(song?.artistLogo ?? null, null)
	const look = useTitleFont(font ? { title, font } : null, null)
	const src = albumCoversOf(song)[0] ?? (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null)
	const release = [song?.album, song?.year].filter(Boolean).join(" · ")
	return (
		<figure
			aria-label={t("look.preview")}
			data-look-preview
			data-tint-here={tint ? "" : undefined}
			style={tint ? ({ "--amhra-tint": `rgb(${tint.join(" ")})`, "--amhra-tinted": "100%" } as CSSProperties) : undefined}
			className="flex aspect-[16/10] flex-col overflow-hidden rounded-2xl bg-page text-zinc-100 shadow-xl shadow-shade ring-1 ring-ink/10"
		>
			<div className="relative isolate flex min-h-0 flex-1 flex-col justify-between gap-3 p-4">
				<div className="absolute inset-0 -z-10 overflow-hidden">
					<Picture key={src} src={src} onShow={image => setPicture({ image })}><MeshCanvas /></Picture>
					<div className="absolute inset-0 bg-linear-to-b from-page/75 via-page/10 to-page/75" />
				</div>
				<div className="min-w-0">
					<div className="text-2xl leading-tight tracking-tight sm:text-3xl sm:leading-tight">
						<p data-look-title style={look?.look} className="-mx-[0.3em] line-clamp-2 px-[0.3em] pb-[0.1em] font-bold">{title}</p>
					</div>
					{release && <p className="mt-1 truncate text-xs text-zinc-200">{release}</p>}
				</div>
				{logo && logoWidth(logo, "phone") ? <ArtistLogo ref={logoRef} look={logo} name={artist} place="phone" /> : logo !== undefined && <p className="truncate text-sm text-zinc-200">{song?.artist ?? artist}</p>}
			</div>
			<div aria-hidden className="flex shrink-0 items-center gap-3 border-t border-ink/10 bg-bar px-4 py-2.5">
				<span className="grid size-7 place-items-center rounded-full bg-chosen"><Play className="size-3.5 fill-current" /></span>
				<span className="h-1.5 flex-1 overflow-hidden rounded-full bg-(--amhra-track)"><span className="block h-full w-2/5 rounded-full bg-zinc-300" /></span>
				<span className="text-xs tabular-nums text-zinc-400">1:24</span>
			</div>
		</figure>
	)
}

function Part({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
	return (
		<section className="flex min-w-0 flex-col gap-3 border-t border-ink/5 pt-4">
			<div>
				<h3 className="font-medium">{title}</h3>
				<p className="text-sm text-zinc-500">{hint}</p>
			</div>
			{children}
		</section>
	)
}

/** Those settings that a font has */
function Settings({ font, onChange }: { font: TitleFont; onChange: (font: TitleFont) => void }) {
	const t = useT()
	const { hand, weights: [thinnest, thickest] } = familyOf(font)
	// One that is not variable has only some between
	const steps = font.added && !font.added.variable ? font.added.weights.filter(weight => weight >= thinnest) : null
	return (
		<div className="grid gap-3">
			{thickest > thinnest && (
				<Setting label={t("look.weight")} shown={String(lookOf(font).fontWeight)}>
					{id => <Slider id={id} min={thinnest} max={thickest} step={steps ? 100 : 10} value={lookOf(font).fontWeight} onChange={event => {
						const wanted = Number(event.target.value)
						onChange({ ...font, weight: steps ? steps.reduce((best, one) => (Math.abs(one - wanted) < Math.abs(best - wanted) ? one : best)) : wanted })
					}} />}
				</Setting>
			)}
			{!hand && (
				<>
					<Setting label={t("look.spacing")} shown={`${Math.round(font.spacing * 100)}%`}>
						{id => <Slider id={id} min={-5} max={40} value={Math.round(font.spacing * 100)} onChange={event => onChange({ ...font, spacing: Number(event.target.value) / 100 })} />}
					</Setting>
					<Segmented aria-label={t("look.slant")} value={font.slant >= LEANS} onChange={leans => onChange({ ...font, slant: leans ? LEANING : 0 })} options={[{ value: false, label: t("look.upright") }, { value: true, label: <i>{t("look.slanted")}</i>, name: t("look.slanted") }]} className="self-start justify-self-start" />
				</>
			)}
		</div>
	)
}

function Setting({ label, shown, children }: { label: string; shown: string; children: (id: string) => ReactNode }) {
	const id = useId()
	return (
		<div className="grid gap-1.5">
			<div className="flex justify-between text-sm"><label htmlFor={id}>{label}</label><span className="tabular-nums text-zinc-400">{shown}</span></div>
			{children(id)}
		</div>
	)
}

// ---- The fonts there are ----

const failed = (t: T, reason: FontError, what: string) => notify.error(t("look.addFailed", { name: what }), { description: t(ERRORS[reason]) })

/** Fonts to add from Google Fonts and Fontsource, and those that were */
function Library({ looks, onChanged }: { looks: Looks; onChanged: () => void }) {
	const t = useT()
	const { ask, box } = useConfirm()
	async function again() {
		if (!(await chooseAgain())) return notify.error(t("common.saveFailed"), { action: retry(t, () => void again()) })
		notify.success(t("look.choosing"), { description: t("look.choosingAllHint") })
		onChanged()
	}
	return (
		<Fold title={t("look.more")} hint={<span className="whitespace-normal">{t("look.moreHint", { count: looks.fonts.length, max: looks.maxFonts })}</span>} icon={<Plus />}>
			<div className="grid grid-cols-1 gap-4">
				<Search full={looks.fonts.length >= looks.maxFonts} onChanged={onChanged} />
				{looks.fonts.length > 0 && (
					<ul className="grid grid-cols-1 gap-2">
						{looks.fonts.map(font => <Added key={font.id} font={font} max={looks.maxLook} onChanged={onChanged} />)}
					</ul>
				)}
				{looks.canChoose && (
					<Button variant="outline" size="sm" icon={<Sparkles aria-hidden className="size-4" />} onClick={() => ask({ title: t("look.againAllTitle"), body: t("look.againAllBody"), label: t("look.againAll"), yes: () => void again() })} className="justify-self-start">{t("look.againAll")}</Button>
				)}
				{box}
			</div>
		</Fold>
	)
}

function Search({ full, onChanged }: { full: boolean; onChanged: () => void }) {
	const t = useT()
	const [text, setText] = useState("")
	const asked = useTyped(text)
	const { data: found, isLoading, mutate } = useSWR(asked ? ["fonts", asked] : null, () => findFonts(asked).catch((): FontError => "failed"), { keepPreviousData: true, revalidateOnFocus: false })
	const [adding, setAdding] = useState<string | null>(null)

	async function add({ id, name }: FoundFont) {
		setAdding(id)
		const reason = await addFont(id)
		setAdding(null)
		if (reason) return failed(t, reason, name)
		notify.success(t("look.added", { name }), { description: t("look.addedHint") })
		onChanged()
		void mutate()
	}

	return (
		<div className="grid grid-cols-1 gap-2">
			<Input type="search" value={text} onChange={event => setText(event.target.value)} placeholder={t("look.search")} aria-label={t("look.search")} />
			<p className="text-xs text-zinc-500">{t("look.searchHint")}</p>
			{full && <Notice tone="warning">{t("look.error.full")}</Notice>}
			{asked && isLoading && !found && <Skeleton className="h-24" />}
			{asked && typeof found === "string" && <Notice tone="critical">{t(ERRORS[found])}</Notice>}
			{asked && Array.isArray(found) && (found.length ? (
				<ul className="grid max-h-80 grid-cols-1 gap-1.5 overflow-y-auto overscroll-contain">
					{found.map(font => (
						<li key={font.id} className="flex items-center gap-3 rounded-xl border border-ink/5 bg-panel px-3 py-2">
							<div className="min-w-0 flex-1">
								<FoundName font={font} />
								<Facts name={font.name} languages={font.languages} />
							</div>
							<Button variant="outline" size="icon-sm" loading={adding === font.id} disabled={font.added || full || adding !== null} aria-label={t("look.add", { name: font.name })} title={t("look.add", { name: font.name })} onClick={() => void add(font)}>
								{font.added ? <Check aria-hidden /> : <Plus aria-hidden />}
							</Button>
						</li>
					))}
				</ul>
			) : <p className="text-sm text-zinc-500">{t("common.noResults")}</p>)}
		</div>
	)
}

function Facts({ name, languages, children }: { name: string; languages: string[]; children?: ReactNode }) {
	const t = useT()
	return (
		<div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-zinc-500">
			<span className="mr-1">{name}</span>
			<Languages of={languages} tag={LANG_TAGS[t.lang]} />
			{children}
		</div>
	)
}

/** Its name in its own letters, which the bot gets from Google's */
function FoundName({ font: { id, name, google } }: { font: FoundFont }) {
	const [ready, setReady] = useState(false)
	const family = `sample-${id}`
	useEffect(() => {
		if (!google) return
		let here = true
		const face = new FontFace(family, `url(${sampleUrl(id)})`)
		face.load().then(
			() => {
				if (!here) return
				document.fonts.add(face)
				setReady(true)
			},
			() => {},
		)
		return () => {
			here = false
			document.fonts.delete(face)
		}
	}, [family, id, google])
	return <p style={ready ? { fontFamily: `"${family}", var(--page-fonts)` } : undefined} className="truncate text-xl/8 text-zinc-100">{name}</p>
}

/** One that was added: how the model is told of it, and removing it */
function Added({ font, max, onChanged }: { font: AddedFont; max: number; onChanged: () => void }) {
	const t = useT()
	const [look, setLook] = useState(font.look)
	const { name } = font
	async function describe() {
		const next = look.trim()
		if (!next || next === font.look) return setLook(font.look)
		if (await describeFont(font.id, next)) return onChanged()
		notify.error(t("common.saveFailed"), { action: retry(t, () => void describe()) })
	}
	async function remove() {
		if (!(await removeFont(font.id))) return notify.error(t("look.removeFailed", { name }), { action: retry(t, () => void remove()) })
		notify.success(t("look.removed", { name }))
		onChanged()
	}
	return (
		<li className="grid gap-2 rounded-xl border border-ink/5 bg-panel p-3">
			<div className="flex items-start gap-3">
				<div className="min-w-0 flex-1">
					<Sample font={{ ...USUAL, ...fontOf(font) }} title={name} />
					<Facts name={name} languages={font.languages}><span>· {formatBytes(font.bytes)}</span></Facts>
				</div>
				<ConfirmButton variant="destructive" icon={<Trash2 aria-hidden className="size-4" />} label={t("common.remove")} title={t("look.removeTitle", { name })} body={font.uses ? t.plural("look.removeUsed", font.uses) : t("look.removeBody")} onConfirm={() => void remove()} />
			</div>
			<label className="grid gap-1 text-xs text-zinc-500">
				{t("look.describe")}
				<Input value={look} maxLength={max} onChange={event => setLook(event.target.value)} onBlur={() => void describe()} onKeyDown={event => event.key === "Enter" && event.currentTarget.blur()} />
			</label>
		</li>
	)
}
