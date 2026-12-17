"use client"

import {
	CheckCircledIcon,
	ClockIcon,
	CrossCircledIcon,
	ExclamationTriangleIcon,
} from "@radix-ui/react-icons"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/**
 * Small pieces shared by the Overview, Pipeline and Helpers views. They live
 * here so helpers-card.tsx does not import overview-view.tsx, which renders it.
 */

export function plural(n: number, word: string) {
	return `${n} ${word}${n === 1 ? "" : "s"}`
}

/** A card with a title row; the shared frame of every section here. */
export function Card({
	title,
	action,
	children,
	className,
}: {
	title: string
	action?: React.ReactNode
	children: React.ReactNode
	className?: string
}) {
	return (
		<section
			className={cn(
				"min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:p-5",
				className,
			)}
		>
			<div className="mb-4 flex flex-wrap items-center justify-between gap-2">
				<h3 className="text-base font-semibold text-zinc-100">{title}</h3>
				{action}
			</div>
			{children}
		</section>
	)
}


export type Tone = "good" | "warning" | "critical" | "neutral"
const TONE: Record<Tone, string> = {
	good: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
	warning: "border-amber-400/30 bg-amber-400/10 text-amber-200",
	critical: "border-red-400/30 bg-red-400/10 text-red-200",
	neutral: "border-white/10 bg-white/5 text-zinc-300",
}
const TONE_ICON: Record<Tone, React.ReactNode> = {
	good: <CheckCircledIcon />,
	warning: <ExclamationTriangleIcon />,
	critical: <CrossCircledIcon />,
	neutral: <ClockIcon />,
}

/** A state, always with an icon and a word so colour is never the only signal. */
export function Pill({
	tone,
	plain,
	children,
}: {
	tone: Tone
	/** A fact rather than a state: no icon. */
	plain?: boolean
	children: React.ReactNode
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
				TONE[tone],
			)}
		>
			{!plain && TONE_ICON[tone]}
			{children}
		</span>
	)
}

export function ConfirmButton({
	label,
	title,
	body,
	disabled,
	variant = "default",
	onConfirm,
}: {
	label: string
	title: string
	body: string
	disabled?: boolean
	variant?: "default" | "outline" | "destructive"
	onConfirm: () => void
}) {
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button variant={variant} size="sm" disabled={disabled}>
					{label}
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{body}</DialogDescription>
				</DialogHeader>
				<DialogFooter className="gap-2">
					<DialogClose asChild>
						<Button variant="outline">Cancel</Button>
					</DialogClose>
					<DialogClose asChild>
						<Button variant={variant === "outline" ? "default" : variant} onClick={onConfirm}>
							{label}
						</Button>
					</DialogClose>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
