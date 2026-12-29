"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Copy, Share2, TextSelect } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { SPRING } from "@/components/shared/slide-highlight"
import { HOLD, STILL } from "@/components/ui/action-menu"
import { useCopyOut } from "@/hooks/use-copy-out"
import { between, heldText, holdText, isText, spotAt, textsIn, watchHeldText, wordAt, wordsIn, type Spot } from "@/lib/held-text"
import { lieOver } from "@/lib/lie-over"
import { betweenBars } from "@/lib/page-bars"
import { visibleScreen } from "@/lib/visible-screen"
import { cn } from "@/lib/utils"

// Room (px) a finger needs around a handle, and between the bar and the text
const TOUCH = 44
const APART = 14
const GAP = 8
// Dragged this near (px) to the top or bottom, the page scrolls along, at most this fast (px a frame)
const EDGE = 64
const PACE = 12
// A finger covers what it points at, so a handle counts as held this far (px) above it
const LIFT = 22

type Which = "start" | "end"
const endOf = (range: Range, which: Which): Spot =>
	which === "start"
		? { node: range.startContainer as Text, offset: range.startOffset }
		: { node: range.endContainer as Text, offset: range.endOffset }

/** Where the line stands at an end of what is selected */
function lineAt(range: Range, which: Which) {
	const { node, offset } = endOf(range, which)
	const one = document.createRange()
	// The letter inside the selection, so that at a line's end it stays on that line
	const from = which === "start" ? Math.min(offset, node.length - 1) : Math.max(offset - 1, 0)
	one.setStart(node, from)
	one.setEnd(node, from + 1)
	const boxes = [...one.getClientRects()]
	const box = which === "start" ? boxes[0] : boxes.at(-1)
	return box && { x: which === "start" ? box.left : box.right, top: box.top, height: box.height }
}

const scrollerOf = (el: Element | null) => {
	for (let up = el; up && up !== document.body; up = up.parentElement)
		if (up.scrollHeight > up.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(up).overflowY)) return up
	return document.scrollingElement!
}

/**
 * Selecting text with a finger, in Amhra's own look: hold a word to select it
 * and go on dragging, or drag the two handles, and a small bar offers what to do
 * with it. Text fields keep the phone's own, which a page cannot replace.
 */
export function TouchSelection() {
	const t = useT()
	const reduce = useReducedMotion()
	const copyOut = useCopyOut()
	const layer = useRef<HTMLDivElement>(null)
	const bar = useRef<HTMLDivElement>(null)
	const handles = useRef<Record<Which, HTMLDivElement | null>>({ start: null, end: null })
	// In a dialog it has to be part of it, or it could not be pressed
	const [host, setHost] = useState<Element | null>(null)
	const [busy, setBusy] = useState(false)
	const [canShare, setCanShare] = useState(false)

	useEffect(() => {
		if (!window.matchMedia("(pointer: coarse)").matches) return
		let timer = 0
		let press: { id: number; x: number; y: number; at: number; target: Element | null } | null = null
		/** The end that stays while the other follows the finger */
		let drag: { fixed: Range; lift: number; x: number; y: number; root: Element } | null = null
		let run = 0
		let rest = 0

		const place = () => {
			const range = heldText()
			if (!range) return
			// What it was in may be gone, or show something else by now
			if (range.collapsed || !range.startContainer.isConnected || !(range.startContainer instanceof Text) || !(range.endContainer instanceof Text)) return holdText(null)
			const around = range.commonAncestorContainer.parentElement
			const over = layer.current
			if (!over) return
			const from = lieOver(over, around)
			// Zoomed in, the handles and the bar stay as large as before
			const small = 1 / Math.max(window.visualViewport?.scale ?? 1, 1)
			over.style.setProperty("--small", `${small}`)
			const root = scrollerOf(around)
			const seen = visibleScreen()
			const box = root === document.scrollingElement ? betweenBars(around, seen) : root.getBoundingClientRect()
			const [low, high] = [Math.max(seen.top, box.top), Math.min(seen.bottom, box.bottom)]
			const ends = (["start", "end"] as const).map((which) => {
				const line = lineAt(range, which)
				const el = handles.current[which]
				const visible = !!line && line.top + line.height > low && line.top < high
				if (el) {
					el.style.visibility = visible ? "" : "hidden"
					if (line) {
						el.style.transform = `translate(${line.x - from.left - (TOUCH * small) / 2}px, ${line.top - from.top}px)`
						el.style.setProperty("--tall", `${line.height}px`)
					}
				}
				return line
			})
			const el = bar.current
			if (!el || !ends[0] || !ends[1]) return
			const [width, height] = [el.offsetWidth * small, el.offsetHeight * small]
			const [apart, gap] = [APART * small, GAP * small]
			const top = ends[0].top
			const bottom = ends[1].top + ends[1].height
			// Above it, else below its lower handle, else over the middle of it
			const above = top - apart - gap - height
			const under = bottom + apart + 12 * small
			const y = above >= low + gap ? above : under + height <= high - gap ? under : (Math.max(top, low) + Math.min(bottom, high) - height) / 2
			const all = range.getBoundingClientRect()
			const x = (all.left + all.right - width) / 2
			// It shrinks around its middle
			el.style.left = `${(width - el.offsetWidth) / 2 + Math.min(Math.max(x, seen.left + gap), seen.right - gap - width) - from.left}px`
			el.style.top = `${(height - el.offsetHeight) / 2 + Math.min(Math.max(y, low + gap), high - gap - height) - from.top}px`
		}
		const quiet = () => {
			// The bar comes back once the finger and the page are at rest
			clearTimeout(rest)
			setBusy(true)
			rest = window.setTimeout(() => !drag && setBusy(false), 180)
		}
		const reach = () => {
			if (!drag) return
			const to = spotAt(drag.x, drag.y - drag.lift, drag.root)
			if (!to) return
			// Whole words stay selected on the side that was held first
			const { fixed } = drag
			const side = fixed.comparePoint(to.node, to.offset)
			if (!side && !fixed.collapsed) return holdText(fixed)
			const before = side < 0
			const next = between(endOf(fixed, before ? "end" : "start"), to)
			if (!next.collapsed) holdText(next)
		}
		/** Near the top or bottom the page goes along */
		const along = () => {
			if (!drag) return
			const around = heldText()?.commonAncestorContainer.parentElement ?? null
			const root = scrollerOf(around)
			const seen = betweenBars(around, visibleScreen())
			const into = drag.y < seen.top + EDGE ? drag.y - seen.top - EDGE : drag.y > seen.bottom - EDGE ? drag.y - seen.bottom + EDGE : 0
			if (into) {
				const was = root.scrollTop
				root.scrollTop += Math.max(-1, Math.min(into / EDGE, 1)) * PACE
				if (root.scrollTop !== was) reach()
			}
			run = requestAnimationFrame(along)
		}
		const begin = (fixed: Range, lift: number, x: number, y: number) => {
			const el = fixed.commonAncestorContainer.parentElement
			drag = { fixed, lift, x, y, root: el?.closest("[role=dialog]") ?? document.body }
			clearTimeout(rest)
			setBusy(true)
			cancelAnimationFrame(run)
			run = requestAnimationFrame(along)
		}
		const finish = () => {
			drag = null
			cancelAnimationFrame(run)
			setBusy(false)
		}

		const start = (event: TouchEvent) => {
			clearTimeout(timer)
			const touch = event.changedTouches[0]
			const target = event.target instanceof Element ? event.target : null
			// Another finger, as to zoom in
			if (event.touches.length > 1) {
				// Lifting one of the two is no tap, which would let go of the text
				press = null
				return finish()
			}
			press = { id: touch.identifier, x: touch.clientX, y: touch.clientY, at: event.timeStamp, target }
			const which = target?.closest<HTMLElement>("[data-text-end]")?.dataset.textEnd as Which | undefined
			const range = heldText()
			if (which && range) {
				const other = endOf(range, which === "start" ? "end" : "start")
				const line = lineAt(range, which)
				// Held a little below the line, it goes on pointing at the line
				begin(between(other, other), line ? touch.clientY - line.top - line.height / 2 : LIFT, touch.clientX, touch.clientY)
				return
			}
			if (!target || !isText(target)) return
			const { clientX: x, clientY: y } = touch
			timer = window.setTimeout(() => {
				const spot = target.isConnected && spotAt(x, y, target, true)
				if (!spot) return
				const word = wordAt(spot)
				setHost(target.closest("[role=dialog]") ?? document.body)
				setCanShare(typeof navigator.share === "function")
				holdText(word)
				begin(word, 0, x, y)
			}, HOLD)
		}
		const move = (event: TouchEvent) => {
			const touch = [...event.changedTouches].find((one) => one.identifier === press?.id)
			if (!touch || !press) return
			if (!drag) {
				if (Math.hypot(touch.clientX - press.x, touch.clientY - press.y) > STILL) clearTimeout(timer)
				return
			}
			// The finger no longer scrolls the page
			if (event.cancelable) event.preventDefault()
			event.stopPropagation()
			// Held and let go, it stays the one word
			if (drag.x === press.x && drag.y === press.y && Math.hypot(touch.clientX - press.x, touch.clientY - press.y) < STILL / 2) return
			drag.x = touch.clientX
			drag.y = touch.clientY
			reach()
		}
		const end = (event: TouchEvent) => {
			clearTimeout(timer)
			if (!press || ![...event.changedTouches].some((one) => one.identifier === press?.id)) return
			const { target, at } = press
			const touch = event.changedTouches[0]
			const tapped = event.type === "touchend" && event.timeStamp - at < HOLD && Math.hypot(touch.clientX - press.x, touch.clientY - press.y) < STILL
			press = null
			if (drag) {
				// No click follows on what is under it
				if (event.cancelable) event.preventDefault()
				return finish()
			}
			if (tapped && !target?.closest("[data-text-bar]")) holdText(null)
		}
		const key = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || !heldText()) return
			event.stopPropagation()
			holdText(null)
		}
		const scroll = () => {
			if (!heldText()) return
			place()
			if (!drag) quiet()
		}
		const change = () => {
			if (!heldText()) {
				finish()
				setHost(null)
			}
			place()
		}
		const unwatch = watchHeldText(change)
		const sizes = new ResizeObserver(place)
		sizes.observe(document.body)
		// Pages can change around the text without a scroll
		const again = setInterval(place, 250)
		const stop = new AbortController()
		const active = { passive: false, capture: true, signal: stop.signal }
		window.addEventListener("touchstart", start, { ...active, passive: true })
		window.addEventListener("touchmove", move, active)
		// Nor does it pull a sheet or turn a page
		window.addEventListener("pointermove", (event) => drag && event.stopPropagation(), { ...active, passive: true })
		window.addEventListener("touchend", end, active)
		window.addEventListener("touchcancel", end, active)
		window.addEventListener("keydown", key, active)
		window.addEventListener("scroll", scroll, { ...active, passive: true })
		window.addEventListener("resize", place, { signal: stop.signal })
		window.visualViewport?.addEventListener("resize", scroll, { signal: stop.signal })
		window.visualViewport?.addEventListener("scroll", scroll, { signal: stop.signal })
		document.addEventListener("focusin", (event) => event.target instanceof Element && event.target.matches("input, textarea") && holdText(null), { signal: stop.signal })
		return () => {
			stop.abort()
			unwatch()
			sizes.disconnect()
			clearInterval(again)
			clearTimeout(timer)
			clearTimeout(rest)
			cancelAnimationFrame(run)
			holdText(null)
		}
	}, [])

	// Shown above everything, then put in its place
	useEffect(() => {
		const el = layer.current
		if (host && el && !el.matches(":popover-open")) el.showPopover()
		window.dispatchEvent(new Event("resize"))
	}, [host, busy])

	const words = () => {
		const range = heldText()
		return range ? wordsIn(range) : ""
	}
	const all = () => {
		const range = heldText()
		const from = range?.commonAncestorContainer.parentElement
		const root = from?.closest("[role=dialog], main") ?? document.body
		const texts = [...textsIn(root)].filter((node) => !node.parentElement!.closest("[data-page-menu], [data-figure]"))
		const last = texts.at(-1)
		if (last) holdText(between({ node: texts[0], offset: 0 }, { node: last, offset: last.length }))
	}
	const choices = [
		{
			name: t("menu.copy"),
			icon: <Copy />,
			run() {
				void copyOut(words())
				holdText(null)
			},
		},
		{ name: t("menu.selectAll"), icon: <TextSelect />, run: all },
		...(canShare
			? [
					{
						name: t("menu.share"),
						icon: <Share2 />,
						run() {
							// Closing the phone's sheet again is no failure
							navigator.share({ text: words() }).catch(() => {})
						},
					},
				]
			: []),
	]

	if (!host) return null
	return createPortal(
		<div ref={layer} popover="manual" data-clear="" data-page-menu="" className="pointer-events-none fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent! p-0">
			{(["start", "end"] as const).map((which) => (
				<div
					key={which}
					ref={(el) => void (handles.current[which] = el)}
					aria-hidden
					data-text-end={which}
					className="pointer-events-auto absolute top-0 left-0 touch-none"
					style={{ width: `calc(${TOUCH}px * var(--small, 1))`, height: "var(--tall)" }}
				>
					{/* More to hold on to than there is to see */}
					<span className={cn("absolute inset-x-0", which === "start" ? "-top-[calc(2.25rem*var(--small,1))] bottom-1/2" : "top-1/2 -bottom-[calc(2.25rem*var(--small,1))]")} />
					<span className="absolute inset-y-0 left-1/2 w-[calc(3px*var(--small,1))] -translate-x-1/2 rounded-full bg-[linear-gradient(#5ce1ff,#7c6cff,#ff7ab8)] shadow-[0_0_10px_rgb(124_108_255/0.7)]" />
					<motion.span
						initial={reduce ? false : { scale: 0 }}
						animate={{ scale: 1 }}
						transition={SPRING}
						className={cn(
							"absolute left-1/2 -ml-[7px] size-3.5 scale-(--small) rounded-full bg-white shadow-[0_1px_4px_rgb(0_0_0/0.5),0_0_10px_-1px_rgb(92_225_255/0.8)]",
							which === "start" ? "-top-3 origin-bottom" : "-bottom-3 origin-top",
						)}
					/>
				</div>
			))}
			<AnimatePresence>
				{!busy && (
					<motion.div
						ref={bar}
						role="toolbar"
						aria-label={t("menu.title")}
						data-text-bar=""
						initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 6 }}
						animate={{ opacity: 1, scale: 1, y: 0 }}
						exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
						transition={reduce ? { duration: 0.1 } : { ...SPRING, opacity: { duration: 0.12 } }}
						className="amhra-ring pointer-events-auto absolute! flex w-max scale-(--small) items-center rounded-xl bg-zinc-950 p-1 text-zinc-100 shadow-[0_18px_48px_-12px_var(--amhra-shade),0_0_30px_-12px_rgba(92,225,255,0.5)]"
					>
						{choices.map(({ name, icon, run }, i) => (
							<div key={i} className="flex items-center">
								{i > 0 && <span aria-hidden className="h-5 w-px bg-ink/10" />}
								<button
									type="button"
									onClick={run}
									className="flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 select-none active:bg-ink/10 [&_svg]:size-4 [&_svg]:text-zinc-400"
								>
									{icon}
									{name}
								</button>
							</div>
						))}
					</motion.div>
				)}
			</AnimatePresence>
		</div>,
		host,
	)
}
