"use client"
import { ArrowLeftToLine, ArrowRightToLine } from "lucide-react"
import { animate, motion, type MotionValue, useMotionValue, useReducedMotion, useTransform } from "framer-motion"
import { useEffect, useRef, useState } from "react"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { Moving } from "@/components/shared/motion-blur"
import { NumberDisplay } from "@/components/ui/number-display"
import { DAMPED_SPRING, FINE, SPRING } from "@/components/shared/slide-highlight"
import { Sparks } from "@/components/shared/sparks"
import { DepthDot, StepDots } from "@/components/shared/step-dots"
import { useFadedEnds } from "@/components/ui/slider"
import { useT } from "@/components/i18n/i18n-provider"
import { useContextActions } from "@/hooks/use-context-actions"
import { useSliderWheel } from "@/hooks/use-slider-wheel"
import { AWAY, toView, useSliderZoom, type SliderView } from "@/hooks/use-slider-zoom"
import { liveSender } from "@/lib/live-sender"
import { DragPace } from "@/lib/drag-pace"
import { DEEP_FROM, nearestStep, restStep, stepShares, stopsEvery } from "@/lib/slider-steps"
import { cn } from "@/lib/utils"

const clamp = (value: number) => Math.min(Math.max(value, 0), 1)

// Pressing this close to the thumb (px) picks it up instead of moving it
const GRAB = 9

// A drag that comes back this close to where it began (px) snaps onto it
const SNAP = 8
// Once on it, it holds on for this much longer (px), or a slow hand would send it on and off
const CLING = 6

// A finger has gone this far (px) before it counts as going along the bar or across it
const DECIDE = 6

// Without steps of its own, zoomed in there is a dot at every hundredth of it
const HUNDREDTH = 0.01

// How long (ms) a press where it cannot go yet says why
const TELL = 2000

const BUBBLE =
	"absolute bottom-full -translate-x-1/2 select-none whitespace-nowrap rounded-md border border-ink/10 bg-zinc-950/95 px-1.5 py-0.5 text-xs tabular-nums shadow-lg transition-opacity duration-150 motion-reduce:transition-none"

/** Keeps a long bubble within the bar's ends: the nearer to one, the further it hangs to the other side */
const inside = (place: number) => ({ translate: `${-place * 100}% 0` })

/** A part of the slider that stands out, in the slider's own values */
export type Marker = {
	/** What the part is; for a closed one, why it cannot go there */
	label: string
	from: number
} & (
	| { closed?: false; to: number }
	/** It cannot go to `from` or beyond for now, which may move at any time. Striped, up to the end */
	| { closed: true }
)

/**
 * An open part: solid on the track, where the fill goes over it, and with
 * `framed` a frame around it that shows once the fill has reached it. The gap
 * keeps the frame apart from the fill, whatever colour that has there
 */
function Part({ from, to, view, framed }: { from: number; to: number; view: MotionValue<SliderView>; framed?: boolean }) {
	const out = framed === undefined ? 0 : 3
	const left = useTransform(view, view => `calc(${toView(from, view) * 100}% - ${out}px)`)
	const width = useTransform(view, view => `calc(${(to - from) * view.zoom * 100}% + ${2 * out}px)`)
	return (
		<motion.div
			data-marker
			className={cn(
				"absolute rounded-full",
				framed === undefined
					? "inset-y-0 min-w-1.5 bg-[#ffc21a]/50"
					: "-inset-y-[3px] border-[1.5px] border-[#ffc21a] transition-opacity duration-200 motion-reduce:transition-none",
				framed === false && "opacity-0",
			)}
			style={{ left, width }}
		/>
	)
}

/**
 * The player's slider, for seeking, volume, speed and fades. Click or tap
 * anywhere to jump there, drag to fine-tune, or use the keyboard; Escape
 * drops a drag. While dragging, a mark shows the current value; the thumb
 * snaps back onto it, and letting go there changes nothing. The value is sent once, on release, and the bar holds it
 * until `onRelease` settles, so it never flicks back to the old value. With `onDrag` it
 * is sent all along the way too, and a drag that is dropped sends the old one again. With
 * `steps`, it only stops at every so many, shown as white dots, which
 * hold on to the thumb as it is dragged past. Holding it still zooms in around the pointer, for a finer choice; without
 * `steps`, it then goes from dot to dot, or slowly to anywhere between them.
 * Scrolling sideways moves it too, and up and down once it has the focus.
 * `markers` show parts of it, each named when it is pointed at or dragged over.
 */
export function ScrubBar({
	label,
	now: nowTold,
	totalValue: totalTold,
	onRelease,
	onDrag,
	enabled = false,
	steps,
	sparks,
	seeks,
	scrolls,
	gray,
	markers,
	formatter,
}: {
	/** What the bar sets, read out by screen readers */
	label?: string
	now: number
	totalValue: number
	/** Return a promise that settles once `now` is up to date again */
	onRelease?: (value: number) => unknown
	/** Hears the value while it is still held, a few times a second; false when it was refused. `onRelease` always comes after */
	onDrag?: (value: number) => Promise<boolean>
	enabled?: boolean
	steps?: number
	/** Sparks fly off the thumb as it moves */
	sparks?: boolean
	/** It is a place in a song: its end would end the song, so the menu offers only the start */
	seeks?: boolean
	/** In something that scrolls: a finger going up or down scrolls it, and changes nothing here */
	scrolls?: boolean
	/** It shows a default, which nobody chose. A press on the thumb, or Enter, keeps that value as a choice */
	gray?: boolean
	/** Parts that stand out. An empty list when they may come later, so that they glide in */
	markers?: Marker[]
	formatter: (value: number) => string
}) {
	const t = useT()
	const reduce = useReducedMotion()
	// What `onDrag` changes comes back in `now`, and may change the scale. Until
	// it is let go, the bar keeps those it began with
	const [kept, setKept] = useState<{ now: number; totalValue: number } | null>(null)
	const { now, totalValue } = kept ?? { now: nowTold, totalValue: totalTold }
	const [live] = useState(liveSender)
	/** This drag has been heard, so dropping it has to be too */
	const heard = useRef(false)
	const stops = stepShares(steps, 0, totalValue)
	// All positions below are fractions of the track, 0 to 1
	const actual = totalValue > 0 ? clamp(now / totalValue) : 0
	// How far it can go. Where it is may be past that: a song can wait there for its audio
	const closed = markers?.filter(marker => marker.closed).sort((a, b) => a.from - b.from)[0]
	const limit = !closed || totalValue <= 0 ? 1 : clamp(closed.from / totalValue)
	const open = totalValue > 0 ? (markers ?? []).filter(marker => !marker.closed) : []
	// The nearest to `to` that it can go to. From past the limit, that is where it is for what lies ahead
	const within = (to: number, from: number) => (to <= limit ? to : from > limit && to >= from ? from : limit)
	// The open part a place is in
	const partAt = (share: number) => open.find(({ from, to }) => share * totalValue >= from && share * totalValue < to)?.label
	// Where a press was turned down, for a moment
	const [denied, setDenied] = useState<number | null>(null)
	// The drag wants to go further than it can
	const [over, setOver] = useState(false)
	useEffect(() => {
		if (denied === null) return
		const id = setTimeout(() => setDenied(null), TELL)
		return () => clearTimeout(id)
	}, [denied])
	const [held, setHeld] = useState<number | null>(null)
	// Back on the mark; it then follows the mark, as a song keeps playing
	const [snapped, setSnapped] = useState(false)
	const [sent, setSent] = useState<number | null>(null)
	const [hover, setHover] = useState<number | null>(null)
	const press = useRef<{
		pointer: number
		/** Where a finger landed that may still turn out to be scrolling */
		landed: { x: number; y: number } | null
		/** Where on the shown part the pointer is, 0 to 1 */
		place: number
		offset: number
		at: number
		moved: boolean
		/** Has been away from the mark, so coming near it snaps */
		away: boolean
		snapped: boolean
	} | null>(null)
	const [pace] = useState(() => new DragPace())
	const sends = useRef(0)
	const rootRef = useRef<HTMLDivElement>(null)
	// Where scrolling has brought it, until that is sent
	const scrolled = useRef<number | null>(null)
	// Where that scroll began
	const began = useRef(0)

	const dragging = held !== null && enabled
	// The value a drag can go back to
	const mark = sent ?? actual
	const shown = dragging && !snapped ? held : mark

	// The thumb and fill chase `shown` on a spring that can turn mid-way
	const position = useMotionValue(shown)
	const trackRef = useRef<HTMLDivElement>(null)
	const zoom = useSliderZoom({ length: trackRef, step: steps && steps / (totalValue || 1), rest: () => shown, thumb: position, onPan: () => follow() })
	const { gliding } = zoom
	// Of the steps, a drag stops at those that have a dot
	const stopAt = (share: number, from?: number) => {
		const unit = (steps ?? 0) / (totalValue || 1)
		const close = zoom.view.get().zoom
		const rest = (unit: number) => restStep(share, unit, stopsEvery(unit, trackRef.current?.clientWidth ?? 0, close), from)
		if (unit) return rest(unit)
		// The dots show only zoomed in, and a slow drag may stop between them
		return close >= DEEP_FROM && pace.snaps ? rest(HUNDREDTH) : share
	}
	const seen = useTransform(() => clamp(toView(position.get(), zoom.view.get())))
	const left = useTransform(seen, p => `${p * 100}%`)
	const markLeft = useTransform(zoom.view, view => `${toView(mark, view) * 100}%`)
	// Zoomed in, it can lie beyond the ends
	const markOpacity = useTransform(zoom.view, view => (Math.abs(toView(mark, view) - 0.5) > 0.5001 ? 0 : 1))
	const maskImage = useFadedEnds(zoom.view)
	// The mesh spans the whole track and is cut at the value, so its colours
	// stay put. The negative insets leave room for the glow around it; without
	// a thumb to cover the cut, the fill drops the glow for a round end
	const room = enabled ? "-10px" : "0px"
	const clipPath = useTransform(
		seen,
		p => `inset(${room} ${100 - p * 100}% ${room} ${room} round 9999px)`,
	)
	useEffect(() => {
		if (gliding()) return
		// The small steps of a playing song need no spring
		const step = Math.abs(shown - position.get())
		if (reduce || (step < 0.005 && !position.isAnimating())) position.jump(shown)
		else animate(position, shown, { ...(steps && dragging ? DAMPED_SPRING : SPRING), ...FINE })
	}, [shown, position, reduce, steps, dragging, gliding])

	// What it can go to glides out as it grows, and is there at once for another song
	const fetched = useMotionValue(limit)
	useEffect(() => {
		if (reduce || limit < fetched.get()) fetched.jump(limit)
		else animate(fetched, limit, { ...SPRING, ...FINE })
	}, [limit, fetched, reduce])
	const restClip = useTransform(() => `inset(0 0 0 ${clamp(toView(fetched.get(), zoom.view.get())) * 100}% round 9999px)`)

	function fractionAt(track: HTMLElement, clientX: number) {
		const { left, width } = track.getBoundingClientRect()
		return width > 0 ? clamp((clientX - left) / width) : 0
	}

	// Without the tail that shares of a whole leave, as in 31.000000000000004
	const valueAt = (fraction: number) => Number((fraction * totalValue).toFixed(6))

	async function send(fraction: number) {
		const turn = ++sends.current
		setSent(fraction)
		heard.current = false
		try {
			await live.settle()
			// Only the last one, if another was let go of meanwhile
			if (onDrag && turn !== sends.current) return
			await onRelease?.(valueAt(fraction))
		} catch {
			// Falls back to the real value below
		}
		// A newer value may have been sent meanwhile; that one clears itself
		if (turn === sends.current) {
			setSent(null)
			// Another drag may be on, with this one's scale
			if (!heard.current) setKept(null)
		}
	}

	/** Has the value heard while it is held */
	function hear(fraction: number) {
		if (!onDrag) return
		if (!heard.current) setKept({ now: valueAt(mark), totalValue })
		heard.current = true
		const value = valueAt(fraction)
		live.push(() => onDrag(value))
	}

	/** Lets go without a change, and takes back what was heard of it */
	function drop() {
		cancel()
		if (heard.current) void send(mark)
	}

	function down(event: React.PointerEvent<HTMLDivElement>) {
		if (!enabled || !event.isPrimary || event.button !== 0) return
		const track = event.currentTarget
		const { left, width } = track.getBoundingClientRect()
		const fromThumb = event.clientX - (left + clamp(toView(shown, zoom.view.get())) * width)
		const grabbed = Math.abs(fromThumb) <= GRAB
		const offset = grabbed ? fromThumb : 0
		const place = fractionAt(track, event.clientX - offset)
		const at = grabbed ? shown : stopAt(zoom.toShare(place))
		const refused = !grabbed && at > limit
		setDenied(refused ? place : null)
		if (refused) return
		const landed = scrolls && event.pointerType === "touch" ? { x: event.clientX, y: event.clientY } : null
		press.current = { pointer: event.pointerId, landed, place, offset, at, moved: !grabbed, away: !grabbed, snapped: false }
		// Keeps the drag going when the pointer leaves the bar
		track.setPointerCapture(event.pointerId)
		setHover(null)
		setHeld(at)
		pace.press(event.clientX, event.clientY, event.timeStamp)
		zoom.press(place)
	}

	function move(event: React.PointerEvent<HTMLDivElement>) {
		const current = press.current
		if (!current) {
			if (enabled && event.pointerType === "mouse") setHover(stopAt(fractionAt(event.currentTarget, event.clientX)))
			return
		}
		if (event.pointerId !== current.pointer) return
		if (current.landed) {
			const along = Math.abs(event.clientX - current.landed.x)
			const across = Math.abs(event.clientY - current.landed.y)
			if (Math.max(along, across) < DECIDE) return
			// The browser takes over only where there is more to scroll to, so at the end this drops it
			if (across > along) return drop()
			current.landed = null
		}
		pace.move(event.clientX, event.clientY, event.timeStamp)
		const place = fractionAt(event.currentTarget, event.clientX - current.offset)
		const box = event.currentTarget.getBoundingClientRect()
		const off = Math.max(box.top - event.clientY, event.clientY - box.bottom, box.left - event.clientX, event.clientX - box.right)
		zoom.move(place, off > AWAY)
		if (place === current.place) return
		current.place = place
		follow()
	}

	function follow() {
		const current = press.current
		if (!current) return
		const pointer = zoom.toShare(current.place)
		const wanted = stopAt(pointer, current.at)
		const at = within(wanted, mark)
		setOver(wanted > limit)
		// Small changes next to the mark stay possible: it only pulls once the
		// drag has been away from it
		const near = Math.abs(pointer - mark) * zoom.view.get().zoom * (trackRef.current?.offsetWidth ?? 0) <= SNAP + (current.snapped ? CLING : 0)
		if (!near) current.away = true
		// Held where it waits, past the limit, it has gone nowhere
		const snap = (near && current.away) || (at === mark && mark > limit)
		if (at === current.at && snap === current.snapped) return
		current.at = at
		current.moved = true
		current.snapped = snap
		setSnapped(snap)
		setHeld(at)
		hear(snap ? mark : at)
	}

	function up(event: React.PointerEvent<HTMLDivElement>) {
		const current = press.current
		if (!current || event.pointerId !== current.pointer) return
		cancel()
		// Picking the thumb up and putting it down again changes nothing
		if (enabled && current.moved && !current.snapped) send(current.at)
		else if (heard.current || (enabled && gray && !current.moved)) send(mark)
	}

	function cancel() {
		if (press.current) zoom.release(press.current.snapped ? mark : press.current.at)
		press.current = null
		setOver(false)
		setSnapped(false)
		setHeld(null)
	}

	useSliderWheel({
		root: rootRef,
		length: () => trackRef.current?.offsetWidth ?? 0,
		step: steps && steps / (totalValue || 1),
		share: shown,
		disabled: !enabled,
		onTurn(to, side) {
			if (scrolled.current === null) began.current = shown
			const at = within(side ? stopAt(to, shown) : nearestStep(to, stops), mark)
			scrolled.current = at
			setHover(null)
			setHeld(at)
			hear(at)
		},
		onEnd() {
			const at = scrolled.current
			scrolled.current = null
			setHeld(null)
			// Back where it began: the song has played on meanwhile, but nobody moved it
			if (!heard.current && (at === null || !enabled || Math.abs(at - began.current) < 1e-6)) return
			send(at ?? mark)
		},
		onCancel() {
			scrolled.current = null
			setHeld(null)
			if (heard.current) void send(mark)
		},
	})

	const last = stops.at(-1) ?? 1
	useContextActions(rootRef, () => {
		if (!enabled) return []
		return [
			{ label: t(seeks ? "menu.toStart" : "menu.lowest"), hint: formatter(0), icon: <ArrowLeftToLine />, disabled: mark <= 0, run: () => void send(0) },
			...(seeks ? [] : [{ label: t("menu.highest"), hint: formatter(valueAt(last)), icon: <ArrowRightToLine />, disabled: mark >= last, run: () => void send(last) }]),
		]
	})

	// Arrow keys move a twentieth of the way, Page keys a fifth. Steps start
	// (or are its own) from what is shown, so quick presses add up before the server answers
	function key(event: React.KeyboardEvent) {
		if (!enabled) return
		if (press.current) {
			if (event.key !== "Escape") return
			// Only drops the drag, without also closing a dialog around it
			event.preventDefault()
			event.stopPropagation()
			drop()
			return
		}
		if (gray && (event.key === "Enter" || event.key === " ")) {
			event.preventDefault()
			return void send(mark)
		}
		const one = stops[1] ?? 0.05
		const page = Math.max(0.2, one)
		const moves: Record<string, number> = {
			ArrowRight: shown + one,
			ArrowUp: shown + one,
			ArrowLeft: shown - one,
			ArrowDown: shown - one,
			PageUp: shown + page,
			PageDown: shown - page,
			Home: 0,
			End: 1,
		}
		if (!(event.key in moves)) return
		event.preventDefault()
		const to = nearestStep(clamp(moves[event.key]), stops)
		if (to > limit) setDenied(limit)
		// At the end of what it can go to, another press would only start that spot over
		if (to > limit && shown >= limit && to >= shown) return
		send(within(to, shown))
	}

	const told = denied ?? hover
	const barred = !!closed && told !== null && (denied !== null || told > limit)
	// The names of the parts that are pointed at and that the thumb is in
	const toldPart = told === null || barred ? undefined : partAt(told)
	const shownPart = partAt(shown)

	return (
		<div
			ref={rootRef}
			// A sideways drag moves the bar, not the page. The box is
			// taller than the track, for an easy target
			className={cn(
				"group relative flex h-7.5 w-full select-none items-center focus-visible:outline-none",
				scrolls ? "touch-pan-y" : "touch-none",
				enabled ? (barred ? "cursor-not-allowed" : "cursor-pointer") : "opacity-60",
				"transition-[filter] duration-200",
				gray && !dragging && sent === null && "grayscale",
			)}
			data-dragging={dragging || undefined}
			data-rubber={enabled ? "ends" : undefined}
			role="slider"
			aria-label={label}
			aria-valuemin={0}
			aria-valuemax={totalValue}
			aria-valuenow={valueAt(shown)}
			aria-valuetext={[formatter(shown * totalValue), shownPart].filter(Boolean).join(", ")}
			aria-disabled={!enabled || undefined}
			tabIndex={enabled ? 0 : -1}
			onKeyDown={key}
			onPointerDown={down}
			onPointerMove={move}
			onPointerUp={up}
			onPointerCancel={drop}
			onLostPointerCapture={() => press.current && drop()}
			onPointerLeave={() => setHover(null)}
		>
			<motion.div
				ref={trackRef}
				style={{ maskImage }}
				aria-hidden
				className="pointer-events-none relative h-1.5 w-full rounded-full bg-ink/10 transition-[height] duration-200 ease-out group-hover:h-2.5 group-focus-visible:h-2.5 group-focus-visible:ring-2 group-focus-visible:ring-sky-300/60 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-zinc-950 group-data-[dragging]:h-2.5 group-aria-disabled:h-1.5 motion-reduce:transition-none"
			>
				{open.length > 0 && (
					<div className="absolute inset-0 overflow-hidden rounded-full">
						{open.map(({ from, to }) => (
							<Part key={`${from}-${to}`} from={from / totalValue} to={to / totalValue} view={zoom.view} />
						))}
					</div>
				)}
				<motion.div
					className="absolute inset-0 overflow-hidden rounded-full shadow-[0_0_14px_-3px_rgba(92,225,255,0.65)]"
					style={{ clipPath }}
				>
					<MeshCanvas className="rounded-full" />
				</motion.div>
				{markers && (
					<div className="absolute inset-0 overflow-hidden rounded-full">
						{/* What it cannot go to yet */}
						<motion.div
							data-beyond
							className="absolute inset-0 bg-zinc-950/60 bg-[repeating-linear-gradient(135deg,transparent_0_4px,--alpha(var(--color-ink)/18%)_4px_6px)]"
							style={{ clipPath: restClip }}
						/>
					</div>
				)}
				{totalValue > 0 && <StepDots unit={steps ? steps / totalValue : HUNDREDTH} view={zoom.view} zoomedOnly={!steps} />}
			</motion.div>
			{open.length > 0 && (
				// As wide as the track and what the frames stick out, and as high as the track within
				<motion.div aria-hidden className="pointer-events-none absolute inset-y-0 -inset-x-[3px] flex items-center overflow-x-clip px-[3px]" style={{ maskImage }}>
					<div className="relative h-1.5 w-full transition-[height] duration-200 ease-out group-hover:h-2.5 group-focus-visible:h-2.5 group-data-[dragging]:h-2.5 group-aria-disabled:h-1.5 motion-reduce:transition-none">
						{open.map(({ from, to }) => (
							<Part key={`${from}-${to}`} from={from / totalValue} to={to / totalValue} view={zoom.view} framed={shown * totalValue > from} />
						))}
					</div>
				</motion.div>
			)}
			{enabled && (
				<>
					<div
						aria-hidden
						className={cn(
							"pointer-events-none absolute inset-y-0 z-10 transition-opacity duration-150",
							told === null || dragging ? "opacity-0" : "opacity-100",
						)}
						style={{ left: `${(told ?? shown) * 100}%` }}
					>
						<div className="absolute top-1/2 h-4 w-px -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink/40" />
						<span className={cn(BUBBLE, "text-zinc-400")} style={barred || toldPart ? inside(told ?? 0) : undefined}>
							{barred ? closed.label : <NumberDisplay value={valueAt(told ?? shown)} format={formatter} />}
							{toldPart && ` · ${toldPart}`}
						</span>
					</div>
					{/* The mark at the current value, a dot inside the track. Snapped on, the thumb covers it and swells */}
					<motion.div
						aria-hidden
						className={cn(
							"pointer-events-none absolute top-1/2 z-10 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_3px_rgb(0_0_0/0.55)] transition-[scale] duration-200 ease-out motion-reduce:transition-none",
							dragging ? "scale-100" : "scale-0",
						)}
						style={{ left: markLeft, opacity: markOpacity }}
					/>
					{/* The thumb blurs as it moves; its value beside it stays sharp */}
					<Moving
						aria-hidden
						sharp={dragging && !!steps}
						className="pointer-events-none absolute top-1/2 z-20 -mt-[7px] -ml-[7px] size-3.5"
						style={{ left }}
					>
						<div
							className={cn(
								"size-3.5 rounded-full bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.5),0_0_10px_-2px_rgba(92,225,255,0.7)] transition-transform duration-200 ease-out group-hover:scale-110 group-focus-visible:scale-110 motion-reduce:transition-none",
								snapped ? "group-data-[dragging]:scale-150" : "group-data-[dragging]:scale-125",
							)}
						>
							<DepthDot view={zoom.view} />
						</div>
					</Moving>
					{sparks && (
						<Sparks
							moves={seen}
							place={() => [seen.get() * (rootRef.current?.clientWidth ?? 0), (rootRef.current?.clientHeight ?? 0) / 2]}
							share={() => position.get()}
						/>
					)}
					<motion.div aria-hidden className="pointer-events-none absolute inset-y-0 z-20" style={{ left }}>
						<span
							className={cn(
								BUBBLE,
								"text-zinc-100",
								dragging ? "opacity-100" : "opacity-0",
								told === null && "group-focus-visible:opacity-100",
							)}
							style={(over && closed) || shownPart ? inside(clamp(toView(shown, zoom.view.get()))) : undefined}
						>
							{over && closed ? closed.label : <NumberDisplay value={valueAt(shown)} format={formatter} />}
							{!(over && closed) && shownPart && ` · ${shownPart}`}
						</span>
					</motion.div>
				</>
			)}
		</div>
	)
}
