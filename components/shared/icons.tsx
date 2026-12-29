"use client"
import { useEffect, useRef, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import * as Radix from "@radix-ui/react-icons"
import { loopArrows } from "@/components/shared/icon-acts"
import { TICKED } from "@/components/shared/plus-tick"
import { SPRING } from "@/components/shared/slide-highlight"

/*
  The icons that need parts of their own to move in an icon button. How they
  move is in app/amhra-ui.css, "Icon buttons", which finds them by `data-icon`
  and Lucide's own by their class. These look like Radix's, which are drawn in
  one piece.
*/

type Props = React.SVGAttributes<SVGSVGElement>
type RadixIcon = typeof Radix.PlusIcon

/** An icon that moves as a whole only needs its name */
const named = (Icon: RadixIcon, name: string) =>
	function NamedIcon(props: Props) {
		return <Icon data-icon={name} {...(props as React.ComponentProps<RadixIcon>)} />
	}
export const Cross2Icon = named(Radix.Cross2Icon, "x")
export const ResetIcon = named(Radix.ResetIcon, "undo")
export const ExternalLinkIcon = named(Radix.ExternalLinkIcon, "external")
export const MagnifyingGlassIcon = named(Radix.MagnifyingGlassIcon, "search")
export const DragHandleDots2Icon = named(Radix.DragHandleDots2Icon, "grip")

function Drawn({ name, children, ...props }: Props & { name: string }) {
	return (
		<svg
			width="15"
			height="15"
			viewBox="0 0 15 15"
			fill="none"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			data-icon={name}
			{...props}
		>
			{children}
		</svg>
	)
}

export function TrashIcon(props: Props) {
	return (
		<Drawn name="trash" {...props}>
			<g data-part="lid">
				<path d="M5.5 1.5h4" />
				<path d="M3.5 3.5h8" />
			</g>
			<path d="M4.5 3.5V12a.5.5 0 0 0 .5.5h5a.5.5 0 0 0 .5-.5V3.5" />
		</Drawn>
	)
}

// The two lines of a plus become the two of a tick
const PLUS = ["M2.75 7.5L12.25 7.5", "M7.5 12.25L7.5 2.75"]
const TICK = ["M3.5 8L6.25 11.25", "M6.25 11.25L11.75 3.75"]
const SMALL_PLUS = ["M4.5 7.5L10.5 7.5", "M7.5 10.5L7.5 4.5"]
const SMALL_TICK = ["M5 7.8L6.8 9.7", "M6.8 9.7L10.2 5.3"]

function Lines({ of }: { of: string[] }) {
	const reduce = useReducedMotion()
	return of.map((d, i) => <motion.path key={i} initial={false} animate={{ d }} transition={reduce ? { duration: 0 } : SPRING} />)
}

type Added = Props & { /** It has been added: a tick instead (useAdded) */ done?: boolean }

export function PlusIcon({ done, ...props }: Added) {
	return (
		<Drawn name="plus" data-done={done || undefined} {...props}>
			<g>
				<Lines of={done ? TICK : PLUS} />
			</g>
		</Drawn>
	)
}

export function PlusCircledIcon({ done, ...props }: Added) {
	return (
		<Drawn name="plus-circled" data-done={done || undefined} {...props}>
			<circle cx="7.5" cy="7.5" r="6.15" strokeWidth={0.95} />
			<g data-part="plus">
				<Lines of={done ? SMALL_TICK : SMALL_PLUS} />
			</g>
		</Drawn>
	)
}

/** Whether something was added just now, for the `done` of a plus, and what says so */
export function useAdded(): [done: boolean, added: () => void] {
	const [done, setDone] = useState(false)
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
	useEffect(() => () => clearTimeout(timer.current), [])
	return [
		done,
		() => {
			clearTimeout(timer.current)
			setDone(true)
			timer.current = setTimeout(() => setDone(false), TICKED)
		},
	]
}

export function TrackNextIcon(props: Props) {
	return (
		<Drawn name="next" {...props}>
			<path d="M2.5 2.75 11.5 7.5l-9 4.75z" />
			<path data-part="bar" d="M12.5 2.75v9.5" strokeWidth={1.1} />
		</Drawn>
	)
}

const LOOP = loopArrows(0)

export function LoopIcon(props: Props) {
	return (
		<Drawn name="loop" {...props}>
			<path d={LOOP[0]} />
			<path d={LOOP[1]} />
		</Drawn>
	)
}

export function StopIcon(props: Props) {
	return (
		<Drawn name="stop" {...props}>
			<rect x="2.5" y="2.5" width="10" height="10" rx="0.5" />
		</Drawn>
	)
}

export function ExitIcon(props: Props) {
	return (
		<Drawn name="exit" {...props}>
			<path d="M10.5 1.5H3a.5.5 0 0 0-.5.5v11a.5.5 0 0 0 .5.5h7.5" />
			<path data-part="arrow" d="M6.5 7.5h8M12.25 5.25l2.25 2.25-2.25 2.25" />
		</Drawn>
	)
}

/** Two sliders, whose knobs change sides. The lines are longer than what is seen of them, so that they can move along */
export function MixerHorizontalIcon(props: Props) {
	return (
		<Drawn name="sliders" {...props}>
			{/* A nested svg cuts its content off, without an id that would have to be unique */}
			<svg x="1" y="0" width="13" height="15" viewBox="1 0 13 15" overflow="hidden">
				<path data-part="top" d="M-6 4.5h9.5M7.5 4.5H21M7.5 4.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />
				<path data-part="bottom" d="M-6 10.5h13.5M11.5 10.5H21M11.5 10.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />
			</svg>
		</Drawn>
	)
}

// Pause as two lines, of which one bends into the other two sides of the triangle
const PAUSE = ["M5.5 2.75L5.5 7.5L5.5 12.25", "M9.5 2.75L9.5 7.5L9.5 12.25"]
const PLAY = ["M3.5 2.75L3.5 7.5L3.5 12.25", "M3.5 2.75L12.5 7.5L3.5 12.25"]

/** Play while `paused`, else pause. One turns into the other */
export function PlayPauseIcon({ paused, ...props }: Props & { paused: boolean }) {
	return (
		<Drawn name="play" {...props}>
			<Lines of={paused ? PLAY : PAUSE} />
		</Drawn>
	)
}

/** A speaker with its sound, or a cross in its place while `muted` */
export function SpeakerIcon({ muted, ...props }: Props & { muted: boolean }) {
	return (
		<Drawn name="speaker" data-muted={muted || undefined} {...props}>
			<path d="M7.25 1.5v12L3.53 10.6a.5.5 0 0 0-.3-.1H1.5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h1.73a.5.5 0 0 0 .3-.1z" />
			<path data-part="wave" d="M10.55 4.25a5.9 5.9 0 0 1 0 6.5" strokeWidth={0.8} />
			<path data-part="wave" d="M12.4 1.7a9 9 0 0 1 0 11.6" strokeWidth={0.8} />
			<path data-part="cross" d="m10.5 5.5 4 4M14.5 5.5l-4 4" />
		</Drawn>
	)
}

/** Lucide's lock, whose shackle opens */
export function LockIcon({ locked, className, ...props }: Props & { locked: boolean }) {
	return (
		<Drawn name="lock" width="24" height="24" viewBox="0 0 24 24" strokeWidth={2} data-open={!locked || undefined} className={className} {...props}>
			<rect width="18" height="11" x="3" y="11" rx="2" />
			<path data-part="shackle" pathLength={1} d="M7 11V7a5 5 0 0 1 10 0v4" />
		</Drawn>
	)
}
