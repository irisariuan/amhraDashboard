"use client"
import { useEffect, useId, useRef, useState } from "react"
import { useMotionValue, useMotionValueEvent, useReducedMotion } from "framer-motion"
import { Check, RotateCcw, X } from "lucide-react"
import { useT } from "@/components/i18n/i18n-provider"
import { useContextActions } from "@/hooks/use-context-actions"
import { cn } from "@/lib/utils"
import { MeshFill } from "@/components/shared/mesh-seed"
import { DefaultTick, ResetButton } from "@/components/shared/default-tick"
import { Moving } from "@/components/shared/motion-blur"
import { SPRING } from "@/components/shared/slide-highlight"

// Knob size and travel in px, inside a 44 x 24 track
const KNOB = 20
const TRAVEL = 20
// Space around it
const EDGE = 2
const STRETCH = 4
// Travel of the stretched knob
const REACH = TRAVEL - STRETCH
// Close behind the pointer, without jumping to it
const FOLLOW = { type: "spring", stiffness: 1600, damping: 76, mass: 0.9 } as const

/** The switch itself. Its knob can be dragged too. */
export function Switch({
	id,
	label,
	checked,
	onChange,
	disabled,
	gray,
	className,
}: {
	id?: string
	label: string
	checked: boolean
	/** `dragged` when the knob was dragged to that side, which names it, unlike a click on a gray one */
	onChange: (value: boolean, dragged?: boolean) => void
	disabled?: boolean
	/** It shows a default, which nobody chose */
	gray?: boolean
	className?: string
}) {
	const reduce = useReducedMotion()
	const [pressed, setPressed] = useState(false)
	// Where the knob is held while it is dragged, in px
	const [held, setHeld] = useState<number | null>(null)
	const drag = useRef<{ x: number; from: number; at: number | null } | null>(null)
	// Swallows the click that ends a drag
	const dragged = useRef(false)
	const on = held === null ? checked : held > REACH / 2
	const button = useRef<HTMLButtonElement>(null)
	// Where the knob is right now. The colours close in on it, and open up from it
	const x = useMotionValue(checked ? TRAVEL : 0)
	const width = useMotionValue(KNOB)
	const aim = () => button.current?.style.setProperty("--amhra-knob", `${EDGE + x.get() + width.get() / 2}px`)
	useMotionValueEvent(x, "change", aim)
	useMotionValueEvent(width, "change", aim)
	useEffect(aim)

	function down(event: React.PointerEvent<HTMLButtonElement>) {
		if (!event.isPrimary || event.button !== 0) return
		event.currentTarget.setPointerCapture(event.pointerId)
		dragged.current = false
		drag.current = { x: event.clientX, from: checked ? REACH : 0, at: null }
		setPressed(true)
	}
	function move(event: React.PointerEvent) {
		const current = drag.current
		if (!current) return
		const far = event.clientX - current.x
		if (current.at === null && Math.abs(far) < 3) return
		dragged.current = true
		current.at = Math.min(Math.max(current.from + far, 0), REACH)
		setHeld(current.at)
	}
	function letGo() {
		const at = drag.current?.at ?? null
		cancel()
		if (at !== null && at > REACH / 2 !== checked) onChange(!checked, true)
	}
	function cancel() {
		drag.current = null
		setPressed(false)
		setHeld(null)
		// Once that click has passed, as a click on the label comes with no press here
		setTimeout(() => {
			dragged.current = false
		})
	}
	return (
		<button
			ref={button}
			id={id}
			type="button"
			role="switch"
			aria-checked={checked}
			aria-label={label}
			disabled={disabled}
			onClick={event => {
				// Keys have no pointer (detail 0) and always count
				if (dragged.current && event.detail > 0) return
				onChange(!checked)
			}}
			onPointerDown={down}
			onPointerMove={move}
			onPointerUp={letGo}
			onPointerCancel={cancel}
			onLostPointerCapture={cancel}
			data-held={held === null ? undefined : ""}
			// The colours come in as the knob crosses, also under a finger
			style={{ "--amhra-in": gray ? 0 : held === null ? Number(checked) : held / REACH } as React.CSSProperties}
			className={cn(
				// The switch keeps its own focus ring
				"amhra-draw-in relative isolate h-6 w-11 shrink-0 touch-pan-y overflow-hidden rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:opacity-50",
				on
					? gray
						? ""
						: "shadow-[0_0_18px_-4px_rgba(92,225,255,0.55),0_0_22px_-8px_rgba(163,92,255,0.5)]"
					: "bg-ink/10 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-ink)_10%,transparent)]",
				className,
			)}
		>
			<MeshFill aria-hidden="true" className="amhra-draw-in-fill absolute inset-0 -z-10" />
			<span
				aria-hidden="true"
				className={cn(
					"absolute inset-0 -z-10 bg-zinc-500/70 transition-opacity duration-200",
					on && gray ? "opacity-100" : "opacity-0",
				)}
			/>
			{/* The knob rides a spring, so a quick second tap turns it mid-way. Held down, it stretches toward where it will go, and follows the pointer */}
			<Moving
				as="span"
				aria-hidden="true"
				initial={false}
				animate={{
					x: held ?? (checked ? (pressed ? REACH : TRAVEL) : 0),
					width: KNOB + (pressed ? STRETCH : 0),
				}}
				transition={reduce ? { duration: 0 } : held === null ? SPRING : FOLLOW}
				style={{ x, width }}
				className="absolute top-0.5 left-0.5 h-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
			/>
		</button>
	)
}

/** What a right-click on the row of a switch offers */
export function useSwitchActions(
	row: React.RefObject<HTMLElement | null>,
	{
		checked,
		onChange,
		disabled,
		onReset,
		resetLabel,
	}: {
		checked: boolean
		onChange: (value: boolean, dragged?: boolean) => void
		disabled?: boolean
		/** Left out when there is nothing to put back */
		onReset?: () => void
		resetLabel?: string
	},
) {
	const t = useT()
	useContextActions(row, () => [
		// It names a side, as a drag does
		{ label: t(checked ? "menu.turnOff" : "menu.turnOn"), icon: checked ? <X /> : <Check />, disabled, run: () => onChange(!checked, true) },
		...(onReset ? [{ label: resetLabel ?? t("admin.useDefault"), icon: <RotateCcw />, disabled, run: onReset }] : []),
	])
}

/**
 * Labelled switch row used across settings. With `isDefault` it shows gray,
 * with the "Default" tick: nobody chose it, and it follows the default.
 * `onReset` offers "Use default" on a chosen one.
 */
export function Toggle({
	label,
	description,
	checked,
	onChange,
	disabled,
	isDefault,
	defaultLabel,
	onReset,
	resetLabel,
}: {
	label: string
	description?: string
	checked: boolean
	/** `dragged` when the knob was dragged to that side, which names it, unlike a click on a gray one */
	onChange: (value: boolean, dragged?: boolean) => void
	disabled?: boolean
	isDefault?: boolean
	/** Screen-reader words for the tick, such as "Not set, using the default (on)" */
	defaultLabel?: string
	onReset?: () => void
	resetLabel?: string
}) {
	const id = useId()
	const row = useRef<HTMLDivElement>(null)
	useSwitchActions(row, { checked, onChange, disabled, onReset: isDefault ? undefined : onReset, resetLabel })
	return (
		<div ref={row} data-switch-row="" className="flex items-center justify-between gap-4 py-4">
			<div className="min-w-0">
				{/* The words are a tap target too, as the switch is small on a phone */}
				<label htmlFor={id} className="block cursor-pointer">
					<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
						<span className="font-medium">{label}</span>
						{isDefault && <DefaultTick value={checked} label={defaultLabel} />}
					</span>
					{description && <span className="block text-sm text-zinc-500">{description}</span>}
				</label>
				{onReset && !isDefault && <ResetButton onReset={onReset} label={resetLabel} />}
			</div>
			<Switch id={id} label={label} checked={checked} onChange={onChange} disabled={disabled} gray={isDefault} />
		</div>
	)
}
