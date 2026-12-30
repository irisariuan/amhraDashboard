"use client"
import { type ReactNode, useEffect, useId, useRef, useState } from "react"
import { Check, Palette, Plus, RotateCcw, Sparkles, Trash2, X } from "lucide-react"
import useSWR from "swr"
import { useT } from "@/components/i18n/i18n-provider"
import { Button } from "@/components/ui/button"
import { ColorInput } from "@/components/ui/color-input"
import { ConfirmButton, useConfirm } from "@/components/ui/confirm"
import { Empty } from "@/components/ui/empty"
import { Fold } from "@/components/ui/fold"
import { Input } from "@/components/ui/input"
import { Notice } from "@/components/ui/notice"
import { Pill } from "@/components/ui/pill"
import { RadioGroup, RadioItem } from "@/components/ui/radio-group"
import { Segmented } from "@/components/ui/segmented"
import { Slider } from "@/components/ui/slider"
import { Skeleton } from "@/components/ui/skeleton"
import { notify, retry } from "@/components/ui/toast"
import { type AddedFont, addFont, chooseAgain, describeFont, findFonts, type FontError, type FoundFont, getLooks, type Looks, looksKey, removeFont, sampleUrl, saveColour, saveFont } from "@/lib/api/looks"
import type { SongInfo, SongReply, TitleFont } from "@/lib/api/types"
import { formatBytes } from "@/lib/format"
import { LANG_TAGS } from "@/lib/i18n/config"
import type { MessageKey, T } from "@/lib/i18n/translate"
import { doneWith, openEditor, tryLook, useLookEditor } from "@/lib/look-draft"
import { FAMILIES, familyOf, LEANS, loadFont, lookOf } from "@/lib/title-font"
import { cn } from "@/lib/utils"

/** The bot's automatic choice, among the fonts to pick from */
const AUTOMATIC = "auto"
/** For an artist whose logo tells nothing of its letters */
const USUAL = { weight: 700, slant: 0, spacing: 0 }
/** What a browser leans at, whatever is asked for (degrees) */
const LEANING = 12
/** Before a typed name is searched for (ms) */
const TYPING = 350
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

/** The song the editor is open on. It stays there while something is not saved, also when the next one plays */
interface Subject {
	link: string | undefined
	title: string
	info: SongInfo | null
}

/**
 * How the player looks with an artist's songs, for everyone: the font of the title over a full-screen cover and
 * the page's colour. In place of the lists, so that the player beside it shows each step at once. For admins.
 */
export function LookEditor({ data }: { data: SongReply }) {
	const t = useT()
	const { draft } = useLookEditor()
	const playing: Subject = { link: data.song?.link, title: data.songInfo?.title ?? data.song?.title ?? "", info: data.songInfo ?? null }
	const [subject, setSubject] = useState(playing)
	const changed = draft?.font !== undefined || draft?.colour !== undefined
	const moved = subject.link !== playing.link
	// Also what is found out of the same song later, such as its name
	if (moved ? !changed : subject.info !== playing.info || subject.title !== playing.title) setSubject(playing)
	const key = looksKey(subject.link)
	const { data: looks, error, mutate } = useSWR<Looks | null>(key, () => getLooks(subject.link), { shouldRetryOnError: false })
	// What was found out of the song meanwhile
	const song = looks?.song
	useEffect(() => {
		if (looks && !looks.song && data.songInfo) void mutate()
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [data.songInfo?.url])

	// On a phone it is below the song, where whoever opened it cannot see it
	const box = useRef<HTMLElement>(null)
	useEffect(() => {
		if (window.matchMedia("(max-width: 1023px)").matches) box.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
	}, [])

	return (
		<section ref={box} data-look-editor aria-label={t("look.title")} className="flex min-w-0 flex-col gap-4 rounded-2xl border border-ink/10 bg-page/80 p-4 backdrop-blur-xl sm:p-5 lg:max-h-full lg:overflow-y-auto lg:overscroll-contain">
			<header className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<h2 className="text-lg font-semibold">{t("look.title")}</h2>
					<p className="text-sm text-zinc-400">{t("look.hint")}</p>
				</div>
				<Button variant="ghost" size="icon" aria-label={t("common.close")} title={t("common.close")} onClick={() => openEditor(false)} className="-mr-2 -mt-1.5 shrink-0"><X aria-hidden className="size-4" /></Button>
			</header>
			{looks === null ? (
				<Notice tone="info">{t("look.oldBot")}</Notice>
			) : error && !looks ? (
				<Notice tone="critical">{t("look.loadFailed")}</Notice>
			) : !looks ? (
				<Skeleton className="h-64" />
			) : (
				<>
					{moved && <Notice tone="info">{t("look.stillOn", { title: subject.title })}</Notice>}
					{song ? <Song key={subject.link} subject={subject} looks={looks} song={song} onSaved={() => void mutate()} /> : <Empty small icon={<Palette />} title={t("look.noSong")}>{t("look.noSongHint")}</Empty>}
					<Library looks={looks} onChanged={() => void mutate()} />
				</>
			)}
		</section>
	)
}

function Song({ subject, looks, song, onSaved }: { subject: Subject; looks: Looks; song: NonNullable<Looks["song"]>; onSaved: () => void }) {
	const t = useT()
	const { draft } = useLookEditor()
	const [saving, setSaving] = useState(false)
	const [choosing, setChoosing] = useState(false)
	const link = subject.link ?? ""
	const added = (font: TitleFont | null) => {
		const own = font && looks.fonts.find(({ id }) => font.family === `added:${id}`)
		return font && (own ? { ...font, ...fontOf(own) } : font)
	}
	const saved = added(song.fontByHand)
	const font = draft?.font !== undefined ? draft.font : saved
	const colour = draft?.colour !== undefined ? draft.colour : song.colour
	const change = (part: { font?: TitleFont | null; colour?: string | null }) => tryLook({ link, font: draft?.font, colour: draft?.colour, ...part })
	const changed = draft?.font !== undefined || draft?.colour !== undefined
	const chosen = added(song.fontChosen)
	const from = font ?? chosen ?? USUAL
	const settings = { weight: from.weight, slant: from.slant, spacing: from.spacing }
	const fonts = [
		...Object.entries(FAMILIES).map(([family, { name }]) => ({ name, font: { family, ...settings } as TitleFont })),
		...looks.fonts.map(one => ({ name: one.name, font: { ...settings, ...fontOf(one) } as TitleFont })),
	]
	const nameOf = (one: TitleFont) => fonts.find(({ font }) => font.family === one.family)?.name ?? FAMILIES.plain.name
	// Not kept for the next time it is opened, nor for another song
	useEffect(() => () => tryLook(null), [])

	async function save() {
		setSaving(true)
		const done = await Promise.all([
			draft?.font === undefined || saveFont(song.artistId, song.artist, draft.font),
			draft?.colour === undefined || !song.albumId || saveColour(song.albumId, song.album ?? "", draft.colour),
		])
		setSaving(false)
		if (done.includes(false)) return notify.error(t("common.saveFailed"), { action: retry(t, () => void save()) })
		notify.success(t("look.saved"), { description: t("look.savedHint") })
		onSaved()
		// The player shows it as saved in a moment, or 2 s where it has to ask for it: until then as tried out
		if (draft) setTimeout(() => doneWith(draft), 2500)
	}

	async function again() {
		setChoosing(true)
		const done = await chooseAgain(song.artistId)
		setChoosing(false)
		if (!done) return notify.error(t("common.saveFailed"), { action: retry(t, () => void again()) })
		notify.success(t("look.choosing"), { description: t("look.choosingHint") })
		doneWith({ link, font: draft?.font })
		onSaved()
	}

	return (
		<>
			<Part title={t("look.font")} hint={t("look.fontHint", { artist: song.artist })}>
				<RadioGroup
					aria-label={t("look.font")}
					value={font?.family ?? AUTOMATIC}
					onValueChange={family => change({ font: fonts.find(one => one.font.family === family)?.font ?? null })}
					className="max-h-80 grid-cols-1 overflow-y-auto overscroll-contain p-1 -m-1 sm:grid-cols-2"
				>
					<RadioItem value={AUTOMATIC} description={chosen ? t("look.chose", { font: nameOf(chosen) }) : t(looks.canChoose && subject.info?.artistLogo ? "look.notYet" : "look.usual")} className="sm:col-span-2">
						{t("look.automatic")}
					</RadioItem>
					{fonts.map(({ name, font }) => (
						<RadioItem key={font.family} value={font.family} description={name}>
							<Sample font={font} title={subject.title} />
						</RadioItem>
					))}
				</RadioGroup>
				{font && <Settings font={font} onChange={font => change({ font })} />}
				{looks.canChoose && subject.info?.artistLogo && (song.fontByHand || song.fontChosen) && (
					<Button variant="outline" size="sm" icon={<Sparkles />} loading={choosing} onClick={() => void again()} className="self-start">{t("look.again")}</Button>
				)}
			</Part>
			{song.albumId && (
				<Part title={t("look.colour")} hint={t("look.colourHint", { album: song.album ?? subject.title })}>
					<Segmented aria-label={t("look.colour")} value={colour !== null} onChange={own => change({ colour: own ? (song.colour ?? FIRST) : null })} options={[{ value: false, label: t("look.fromCover") }, { value: true, label: t("look.ownColour") }]} className="self-start" />
					{colour !== null && <ColorInput aria-label={t("look.ownColour")} value={colour} onChange={colour => change({ colour })} />}
					{colour !== null && <p className="text-xs text-zinc-500">{t("look.readable")}</p>}
				</Part>
			)}
			{/* Stays in view, however far the fonts are scrolled */}
			<div className={cn("sticky bottom-0 z-20 max-sm:bottom-(--playback-bar,0px) -mx-4 flex items-center gap-2 border-t max-sm:[&>button]:px-3 border-ink/10 bg-page/90 px-4 py-3 sm:-mx-5 sm:px-5", !changed && "hidden")}>
				<Button icon={<Check />} loading={saving} onClick={() => void save()}>{t("look.save")}</Button>
				<Button variant="ghost" icon={<RotateCcw />} disabled={saving} onClick={() => tryLook(null)}>{t("look.drop")}</Button>
			</div>
		</>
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
					<Button variant="outline" size="sm" icon={<Sparkles />} onClick={() => ask({ title: t("look.againAllTitle"), body: t("look.againAllBody"), label: t("look.againAll"), yes: () => void again() })} className="justify-self-start">{t("look.againAll")}</Button>
				)}
				{box}
			</div>
		</Fold>
	)
}

function Search({ full, onChanged }: { full: boolean; onChanged: () => void }) {
	const t = useT()
	const [text, setText] = useState("")
	const [asked, setAsked] = useState("")
	useEffect(() => {
		const timer = setTimeout(() => setAsked(text.trim()), TYPING)
		return () => clearTimeout(timer)
	}, [text])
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
	const { draft } = useLookEditor()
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
		// It may be the one tried out just now
		if (draft?.font?.family === `added:${font.id}`) doneWith({ link: draft.link, font: draft.font })
		onChanged()
	}
	return (
		<li className="grid gap-2 rounded-xl border border-ink/5 bg-panel p-3">
			<div className="flex items-start gap-3">
				<div className="min-w-0 flex-1">
					<Sample font={{ ...USUAL, ...fontOf(font) }} title={name} />
					<Facts name={name} languages={font.languages}><span>· {formatBytes(font.bytes)}</span></Facts>
				</div>
				<ConfirmButton variant="destructive" icon={<Trash2 />} label={t("common.remove")} title={t("look.removeTitle", { name })} body={font.uses ? t.plural("look.removeUsed", font.uses) : t("look.removeBody")} onConfirm={() => void remove()} />
			</div>
			<label className="grid gap-1 text-xs text-zinc-500">
				{t("look.describe")}
				<Input value={look} maxLength={max} onChange={event => setLook(event.target.value)} onBlur={() => void describe()} onKeyDown={event => event.key === "Enter" && event.currentTarget.blur()} />
			</label>
		</li>
	)
}
