"use client"
import { useEffect, useRef, useState } from "react"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { heldText, textsIn, watchHeldText } from "@/lib/held-text"
import { copyText, TEXT_FIELDS, type TextField } from "@/lib/field-text"
import { lieOver } from "@/lib/lie-over"
import { shownWindow, watchScreen, wholeWindow } from "@/lib/visible-screen"

interface Line {
	left: number
	top: number
	right: number
	bottom: number
}

// More pieces of text than this keep the browser's plain highlight
const MOST = 3000
// How round (px) the highlight's corners are
const ROUND = 4
// How wide the one on an empty line is, as a share of its height
const EMPTY = 0.4
// Things can move without a scroll; look again this often (ms)
const AGAIN = 200

/** The part of a line that its scrolling parents let through, or nothing */
function cut(line: Line, el: Element | null, seen: Map<Element, Line>) {
	let box = el && seen.get(el)
	if (el && !box) {
		box = wholeWindow() as Line
		for (let up: Element | null = el; up && up !== document.body; up = up.parentElement) {
			if (getComputedStyle(up).overflow === "visible") continue
			const own = up.getBoundingClientRect()
			box = {
				left: Math.max(box.left, own.left),
				top: Math.max(box.top, own.top),
				right: Math.min(box.right, own.right),
				bottom: Math.min(box.bottom, own.bottom),
			}
		}
		seen.set(el, box)
	}
	if (!box) return null
	const left = Math.max(line.left, box.left)
	const top = Math.max(line.top, box.top)
	const right = Math.min(line.right, box.right)
	const bottom = Math.min(line.bottom, box.bottom)
	return right - left > 0.5 && bottom - top > 0.5 ? { left, top, right, bottom } : null
}

/** Whether a line can be seen there, and is not under something such as the header */
function onTop(line: Line, el: Element, view: Line) {
	// Only what shows can be asked about: zoomed in, that is not all of the window
	const [left, top, right, bottom] = [Math.max(line.left, view.left), Math.max(line.top, view.top), Math.min(line.right, view.right), Math.min(line.bottom, view.bottom)]
	if (left >= right || top >= bottom) return true
	// The handles and the bar of a finger's selection cover it without being in its way
	const hit = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2).find(each => !each.closest("[data-text-end], [data-text-bar]"))
	return !!hit && (el.contains(hit) || hit.contains(el))
}

/** Empty lines have nothing to colour, so each selected one gets a box as wide as a letter */
function emptyLines(text: Text, from: number, to: number): DOMRect[] {
	const { data } = text
	const boxes: DOMRect[] = []
	const range = document.createRange()
	for (let at = data.indexOf("\n", from); at >= 0 && at < to; at = data.indexOf("\n", at + 1)) {
		if (at > 0 && data[at - 1] !== "\n") continue
		range.setStart(text, at)
		range.setEnd(text, at + 1)
		const spot = range.getClientRects()[0]
		if (spot) boxes.push(new DOMRect(spot.left, spot.top, spot.height * EMPTY, spot.height))
	}
	return boxes
}

/** The selected text in a field */
function inField(field: TextField, copy: HTMLElement): Line[] {
	const { selectionStart: from, selectionEnd: to } = field
	if (from === null || to === null || from === to) return []
	const text = copyText(field, copy).text as Text
	const range = document.createRange()
	range.setStart(text, from)
	range.setEnd(text, to)
	const own = copy.getBoundingClientRect()
	const box = field.getBoundingClientRect()
	const scale = box.width / field.offsetWidth || 1
	const many = field instanceof HTMLTextAreaElement
	const view = shownWindow()
	const seen = new Map<Element, Line>()
	return [...range.getClientRects(), ...(many ? emptyLines(text, from, to) : [])].flatMap(spot => {
		// One line sits in the middle of its field, whatever its height
		const top = many ? spot.top - own.top - field.scrollTop : (field.offsetHeight - spot.height) / 2
		const left = spot.left - own.left - field.scrollLeft
		const line = {
			left: box.left + left * scale,
			top: box.top + top * scale,
			right: box.left + (left + spot.width) * scale,
			bottom: box.top + (top + spot.height) * scale,
		}
		const shown = cut(line, field, seen)
		return shown && onTop(shown, field, view) ? [shown] : []
	})
}

/** The text a finger selected; a number that rolls counts as one */
function byFinger(range: Range): Line[] | null {
	const view = shownWindow()
	const seen = new Map<Element, Line>()
	const figures = new Set<Element>()
	const lines: Line[] = []
	let many = 0
	for (const node of textsIn(range.commonAncestorContainer, range)) {
		if (++many > MOST) return null
		const el = node.parentElement!
		const figure = el.closest("[data-figure]")
		if (figure && figures.has(figure)) continue
		if (figure) figures.add(figure)
		const part = document.createRange()
		part.setStart(node, node === range.startContainer ? range.startOffset : 0)
		part.setEnd(node, node === range.endContainer ? range.endOffset : node.length)
		for (const spot of figure ? [figure.getBoundingClientRect()] : part.getClientRects()) {
			const line = cut(spot, el, seen)
			if (line && onTop(line, el, view)) lines.push(line)
		}
	}
	return lines
}

/** The selected text on the page; nothing if there is too much of it */
function inPage(selection: Selection): Line[] | null {
	if (selection.isCollapsed || !selection.rangeCount) return []
	const range = selection.getRangeAt(0)
	const root = range.commonAncestorContainer
	const nodes: Text[] = []
	if (root instanceof Text) nodes.push(root)
	else {
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (!range.intersectsNode(node)) continue
			if (nodes.length >= MOST) return null
			if (node.nodeValue?.trim()) nodes.push(node as Text)
		}
	}
	const view = shownWindow()
	const seen = new Map<Element, Line>()
	return nodes.flatMap(node => {
		const el = node.parentElement
		if (!el) return []
		const part = document.createRange()
		const from = node === range.startContainer ? range.startOffset : 0
		const to = node === range.endContainer ? range.endOffset : node.length
		part.setStart(node, from)
		part.setEnd(node, to)
		const style = getComputedStyle(el)
		const empty = style.whiteSpace.startsWith("pre") ? emptyLines(node, from, to) : []
		const lines = [...part.getClientRects(), ...empty].flatMap(spot => cut(spot, el, seen) ?? [])
		if (!lines.length || style.userSelect === "none") return []
		return lines.filter(line => onTop(line, el, view))
	})
}

/** One rounded box for each run of text on a line, as the path of a clip in a layer that lies at `from` */
function outline(lines: Line[], from: { left: number; top: number }) {
	const runs: Line[] = []
	for (const line of lines) {
		const last = runs.at(-1)
		const same = last && Math.abs(last.top - line.top) < 3 && Math.abs(last.bottom - line.bottom) < 3
		if (same && line.left - last.right < 6 && line.left >= last.left) last.right = Math.max(last.right, line.right)
		else runs.push({ ...line })
	}
	return runs
		.map(({ left, top, right, bottom }) => {
			const x = left - 1 - from.left
			const y = top - from.top
			const w = right - left + 2
			const h = bottom - top
			const r = Math.min(ROUND, w / 2, h / 2)
			return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`
		})
		.join("")
}

/**
 * Amhra's highlight for selected text: the flowing colours, cut out around the
 * text. It lies over the page and is blended into it, so it only colours what
 * is behind the letters (.amhra-selection). On touch screens it shows what
 * TouchSelection selects; there, text fields keep the browser's highlight, as
 * number and password fields do everywhere, tinted to match.
 */
export function GlowSelection() {
	const layer = useRef<HTMLDivElement>(null)
	const copy = useRef<HTMLDivElement>(null)
	// Its colours only flow while something is selected
	const [on, setOn] = useState(false)

	useEffect(() => {
		if (window.matchMedia("(forced-colors: active)").matches) {
			// The system's own colour. What a finger selects, the browser does not know of
			if (typeof Highlight === "undefined") return
			const mark = () => {
				const held = heldText()
				if (held) CSS.highlights.set("amhra-held", new Highlight(held))
				else CSS.highlights.delete("amhra-held")
			}
			const unmark = watchHeldText(mark)
			return () => {
				unmark()
				CSS.highlights.delete("amhra-held")
			}
		}
		const fine = window.matchMedia("(pointer: fine)").matches
		const el = layer.current!
		const html = document.documentElement
		let frame = 0
		let again: ReturnType<typeof setTimeout> | undefined
		const hide = () => {
			delete html.dataset.glowSelection
			el.style.clipPath = "path('M0 0')"
			// Left where it was, it would keep the page as large as the window is now
			el.style.position = el.style.left = el.style.top = el.style.width = el.style.height = ""
			if (el.matches(":popover-open")) el.hidePopover()
			setOn(false)
		}
		const look = () => {
			frame = 0
			clearTimeout(again)
			const held = heldText()
			if (held) {
				return show(byFinger(held), held.startContainer.parentElement)
			}
			if (!fine) return hide()
			const active = document.activeElement
			const field = active?.matches(TEXT_FIELDS) ? (active as TextField) : null
			// These do not tell what is selected in them
			const plain = active?.matches('input:is([type="password"], [type="number"], [type="email"])') ?? false
			const selection = document.getSelection()
			const lines = field && field.selectionStart !== field.selectionEnd ? inField(field, copy.current!) : selection && !field ? inPage(selection) : []
			const some = field ? field.selectionStart !== field.selectionEnd : !!selection && !selection.isCollapsed
			show(some && !plain ? lines : null, field ?? selection?.anchorNode?.parentElement ?? null)
		}
		// Popups lie above everything else, so there (`above`) it has to be one too
		const show = (lines: Line[] | null, under: Element | null) => {
			if (!lines) return hide()
			const above = !!under?.closest("[popover]")
			if (above !== el.matches(":popover-open")) {
				if (above) el.showPopover()
				else el.hidePopover()
			}
			el.style.clipPath = `path("${outline(lines, lieOver(el, under)) || "M0 0"}")`
			html.dataset.glowSelection = ""
			setOn(true)
			again = setTimeout(soon, AGAIN)
		}
		const soon = () => {
			if (!frame) frame = requestAnimationFrame(look)
		}
		const moved = () => {
			if ("glowSelection" in html.dataset) soon()
		}
		const unwatch = watchHeldText(soon)
		const unsee = watchScreen(() => {})
		const zoom = window.visualViewport
		zoom?.addEventListener("resize", moved)
		zoom?.addEventListener("scroll", moved)
		document.addEventListener("selectionchange", soon)
		// Not every browser tells of a selection inside a field with the one above
		document.addEventListener("select", soon, true)
		document.addEventListener("focusin", soon)
		document.addEventListener("focusout", soon)
		document.addEventListener("scroll", moved, { capture: true, passive: true })
		window.addEventListener("resize", moved)
		return () => {
			cancelAnimationFrame(frame)
			clearTimeout(again)
			unwatch()
			unsee()
			zoom?.removeEventListener("resize", moved)
			zoom?.removeEventListener("scroll", moved)
			delete html.dataset.glowSelection
			document.removeEventListener("selectionchange", soon)
			document.removeEventListener("select", soon, true)
			document.removeEventListener("focusin", soon)
			document.removeEventListener("focusout", soon)
			document.removeEventListener("scroll", moved, { capture: true })
			window.removeEventListener("resize", moved)
		}
	}, [])

	return (
		<>
			<div ref={copy} aria-hidden className="pointer-events-none invisible fixed top-0 left-0 -z-50" />
			<div ref={layer} aria-hidden popover="manual" className="amhra-selection" style={{ clipPath: "path('M0 0')" }}>
				{on && <MeshCanvas />}
			</div>
		</>
	)
}
