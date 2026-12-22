"use client";
import {
	animate,
	LayoutGroup,
	motion,
	MotionConfig,
	useMotionValue,
	useReducedMotion,
	useTransform,
} from "framer-motion";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Moving } from "@/components/shared/motion-blur";
import { cn } from "@/lib/utils";

export interface PhoneTab<Id extends string> {
	id: Id;
	/** The text under the icon */
	label: string;
	/** Read by screen readers; defaults to the label */
	ariaLabel?: string;
	icon: React.ReactNode;
}

/** Side padding of one tab, in px (px-1.5) */
const TAB_PAD = 12;
/** Space between tabs, in px (gap-1) */
const TAB_GAP = 4;
/** Width of a radix icon, in px */
const ICON = 15;
/** How far a finger moves before a press becomes a drag, in px */
const DRAG_START = 6;
/** How far the highlight can lean toward the finger, at most, in px */
const PULL_LIMIT = 24;
/** Apple's rubber-band stiffness: lower feels heavier */
const RUBBER = 0.55;

/**
 * Apple's rubber band: follows the finger closely at first, then resists
 * more the further it is pulled, never passing the limit.
 */
const rubberBand = (offset: number) =>
	Math.sign(offset) *
	(1 - 1 / ((Math.abs(offset) * RUBBER) / PULL_LIMIT + 1)) *
	PULL_LIMIT;

/** Bouncy, and picks up from wherever it is when interrupted */
const SPRING = { type: "spring", stiffness: 520, damping: 30, mass: 0.9 } as const;
/**
 * The same spring with just enough damping not to overshoot, for tab
 * widths: an overshooting selected tab would push the row past the nav
 */
const WIDTH_SPRING = {
	...SPRING,
	damping: 2 * Math.sqrt(SPRING.stiffness * SPRING.mass),
} as const;

/**
 * The phone tab row.
 *
 * - The selected tab always shows its whole label. When every label fits,
 *   all of them show; when they don't, the other tabs drop their labels
 *   and shrink to share what's left.
 * - Dragging along the row slides the highlight from tab to tab under the
 *   finger. It snaps to the nearest tab and leans toward the finger with
 *   Apple's rubber band, stretching past the ends. Letting go opens that
 *   tab and springs back.
 * - Every movement is a spring, so a new change starts from wherever the
 *   last one had got to.
 */
export function PhoneTabBar<Id extends string>({
	tabs,
	current,
	onSelect,
	label,
	className,
}: {
	tabs: PhoneTab<Id>[];
	current: Id;
	onSelect: (id: Id) => void;
	label: string;
	className?: string;
}) {
	const groupId = useId();
	const navRef = useRef<HTMLElement>(null);
	const measureRef = useRef<HTMLDivElement>(null);
	const tabRefs = useRef(new Map<Id, HTMLButtonElement>());
	// Each tab's width with its whole label showing; null until measured
	const [natural, setNatural] = useState<number[] | null>(null);
	const [navWidth, setNavWidth] = useState(0);
	// The tab under the finger while dragging
	const [hover, setHover] = useState<Id | null>(null);
	const drag = useRef<{
		pointerId: number;
		startX: number;
		moved: boolean;
	} | null>(null);
	// The tab the finger was last over, to tell when it crosses into another
	const lastHit = useRef<Id | null>(null);
	const pull = useMotionValue(0);
	const reduce = useReducedMotion();
	/** Springs the lean to a value, or jumps there when motion is reduced */
	const pullTo = (v: number) => {
		if (reduce) pull.set(v);
		else animate(pull, v, SPRING);
	};
	// The highlight stretches a little in the direction it is pulled
	const stretch = useTransform(pull, (v) => 1 + Math.abs(v) / 120);
	// The lean goes on the CSS translate property, which browsers apply after
	// the layout animation's transform, so its scale doesn't magnify the lean
	const leanCss = useTransform(pull, (v) => `${v}px 0px`);

	const labelKey = tabs.map((t) => t.label).join("\u0000");

	useLayoutEffect(() => {
		const nav = navRef.current;
		const box = measureRef.current;
		if (!nav || !box) return;
		const measure = () => {
			const widths = Array.from(box.children).map(
				(el) =>
					Math.ceil(
						Math.max(ICON, (el as HTMLElement).getBoundingClientRect().width),
					) + TAB_PAD,
			);
			setNatural(widths);
			setNavWidth(nav.clientWidth);
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(nav);
		// Labels change width once the web font arrives
		document.fonts?.ready.then(measure).catch(() => {});
		return () => ro.disconnect();
	}, [labelKey]);

	const gaps = TAB_GAP * Math.max(0, tabs.length - 1);
	const fitsAll =
		natural !== null &&
		natural.reduce((a, b) => a + b, 0) + gaps <= navWidth;
	// Before measuring, fall back to equal widths with every label shown
	const squish = natural !== null && navWidth > 0 && !fitsAll;
	// Room left for the selected tab when every other tab is down to its icon
	const room = navWidth - gaps - (tabs.length - 1) * ICON;
	const currentIndex = tabs.findIndex((t) => t.id === current);
	const selectedBasis =
		natural?.[currentIndex] !== undefined
			? Math.min(natural[currentIndex], Math.max(room, ICON + TAB_PAD))
			: 0;
	// On a very narrow row the other tabs give up some of their minimum too,
	// so the row is never wider than the nav
	const minSquished =
		tabs.length > 1
			? Math.min(
					ICON,
					Math.max(
						0,
						Math.floor((navWidth - gaps - selectedBasis) / (tabs.length - 1)),
					),
				)
			: ICON;

	/** The tab nearest to a point on screen, and how far off its middle */
	const tabAt = (clientX: number) => {
		let best: { id: Id; offset: number } | null = null;
		for (const t of tabs) {
			const el = tabRefs.current.get(t.id);
			if (!el) continue;
			const r = el.getBoundingClientRect();
			const offset = clientX - (r.left + r.width / 2);
			const inside = clientX >= r.left && clientX <= r.right;
			if (inside) return { id: t.id, offset };
			if (!best || Math.abs(offset) < Math.abs(best.offset))
				best = { id: t.id, offset };
		}
		return best;
	};

	const onPointerDown = (e: React.PointerEvent) => {
		if (e.button !== 0 || drag.current) return;
		drag.current = { pointerId: e.pointerId, startX: e.clientX, moved: false };
	};

	const onPointerMove = (e: React.PointerEvent) => {
		const d = drag.current;
		if (!d || d.pointerId !== e.pointerId) return;
		// The button came up somewhere we never heard about
		if (e.pointerType === "mouse" && e.buttons === 0) {
			drag.current = null;
			lastHit.current = null;
			setHover(null);
			pullTo(0);
			return;
		}
		if (!d.moved) {
			if (Math.abs(e.clientX - d.startX) < DRAG_START) return;
			d.moved = true;
			navRef.current?.setPointerCapture(e.pointerId);
		}
		const hit = tabAt(e.clientX);
		if (!hit) return;
		setHover(hit.id);
		// Lean toward the finger. Past the first or last tab this is what
		// stretches the highlight out like Apple's rubber band.
		const lean = rubberBand(hit.offset);
		// Crossing into another tab springs over from the current lean
		// instead of jumping from one side to the other
		// Once the spring has caught up, track the finger directly so the
		// lean doesn't trail behind on fast drags
		if (
			hit.id !== lastHit.current ||
			(pull.isAnimating() && Math.abs(pull.get() - lean) > 1)
		)
			pullTo(lean);
		else {
			pull.stop();
			pull.set(lean);
		}
		lastHit.current = hit.id;
	};

	const endDrag = (e: React.PointerEvent, commit: boolean) => {
		const d = drag.current;
		if (!d || d.pointerId !== e.pointerId) return;
		drag.current = null;
		lastHit.current = null;
		if (!d.moved) return; // a plain tap; the button's click handles it
		const hit = commit ? tabAt(e.clientX) : null;
		setHover(null);
		pullTo(0);
		if (hit) onSelect(hit.id);
	};

	// While dragging, the highlight sits on the tab under the finger
	const lit = hover ?? current;

	return (
		<MotionConfig
			transition={reduce ? { duration: 0 } : SPRING}
			reducedMotion="user"
		>
			<LayoutGroup id={groupId}>
				<nav
					ref={navRef}
					data-no-rubber=""
					aria-label={label}
					onPointerDown={onPointerDown}
					onPointerMove={onPointerMove}
					onPointerUp={(e) => endDrag(e, true)}
					onPointerCancel={(e) => endDrag(e, false)}
					// Only the nav's own capture ending counts; on touch the
					// inner element loses its implicit capture when the nav
					// takes it, and that event bubbles up here too
					onLostPointerCapture={(e) => {
						if (e.target === e.currentTarget) endDrag(e, false);
					}}
					// Leave vertical page scrolling to the browser
					style={{ touchAction: "pan-y" }}
					className={cn(
						"relative flex select-none items-center gap-1",
						className,
					)}
				>
					{/* Unseen copies of the labels, to learn how wide each one is */}
					<div
						ref={measureRef}
						aria-hidden
						className="pointer-events-none invisible absolute left-0 top-0 flex h-0 overflow-hidden"
					>
						{tabs.map((t) => (
							<span
								key={t.id}
								className="whitespace-nowrap text-[11px] leading-none"
							>
								{t.label}
							</span>
						))}
					</div>
					{tabs.map((t, i) => {
						const selected = t.id === current;
						const showLabel = selected || !squish;
						const w = natural?.[i];
						let basis = 0;
						let grow = 1;
						if (w !== undefined && !squish) basis = w;
						else if (w !== undefined && selected) {
							basis = selectedBasis;
							grow = 0;
						}
						// The selected label can't fit whole: end it with dots
						const cramped = squish && selected && w !== undefined && w > room;
						return (
							<motion.button
								key={t.id}
								ref={(el) => {
									if (el) tabRefs.current.set(t.id, el);
									else tabRefs.current.delete(t.id);
								}}
								type="button"
								aria-label={t.ariaLabel ?? t.label}
								aria-current={selected ? "page" : undefined}
								onClick={() => onSelect(t.id)}
								initial={false}
								transition={
									reduce
										? { duration: 0 }
										: { default: SPRING, flexBasis: WIDTH_SPRING }
								}
								animate={{
									flexBasis: `${basis}px`,
									flexGrow: grow,
									// Squished tabs give up their side padding to keep the icon
									paddingLeft: squish && !selected ? 0 : TAB_PAD / 2,
									paddingRight: squish && !selected ? 0 : TAB_PAD / 2,
								}}
								style={{
									flexShrink: selected && squish ? 0 : 1,
									minWidth: squish && !selected ? minSquished : 0,
								}}
								className={cn(
									"relative flex h-12 flex-col items-center justify-center rounded-lg px-1.5 text-zinc-400 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/40 active:text-ink",
									t.id !== lit && "hover:text-ink",
									t.id === lit && "text-ink",
								)}
							>
								{t.id === lit && (
									<Moving
										as="span"
										layoutId="tab-highlight"
										aria-hidden
										style={{ translate: leanCss }}
										className="pointer-events-none absolute inset-0 -z-0 rounded-lg"
									>
										<motion.span
											className="absolute inset-0 rounded-lg bg-ink/10"
											style={{ scaleX: stretch }}
										/>
									</Moving>
								)}
								<span className="relative shrink-0">{t.icon}</span>
								{/* Folds away when the label is hidden */}
								<motion.span
									aria-hidden
									initial={false}
									animate={{
										height: showLabel ? "auto" : 0,
										opacity: showLabel ? 1 : 0,
										marginTop: showLabel ? 4 : 0,
									}}
									className="relative flex w-full justify-center overflow-hidden"
								>
									<span
										className={cn(
											"max-w-full whitespace-nowrap text-[11px] leading-none",
											// Clip with dots only before the first measure
											(w === undefined || cramped) && "truncate",
										)}
									>
										{t.label}
									</span>
								</motion.span>
							</motion.button>
						);
					})}
				</nav>
			</LayoutGroup>
		</MotionConfig>
	);
}
