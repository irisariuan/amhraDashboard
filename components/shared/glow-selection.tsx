"use client"
import { useEffect, useRef, useState } from "react"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { copyText, TEXT_FIELDS, type TextField } from "@/lib/field-text"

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
// Things can move without a scroll; look again this often (ms)
const AGAIN = 200

/** The part of a line that its scrolling parents let through, or nothing */
function cut(line: Line, el: Element | null, seen: Map<Element, Line>) {
	let box = el && seen.get(el)
	if (el && !box) {
		box = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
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
function onTop(line: Line, el: Element) {
	const hit = document.elementFromPoint((line.left + line.right) / 2, (line.top + line.bottom) / 2)
	return !!hit && (el.contains(hit) || hit.contains(el))
}

/** The selected text in a field */
function inField(field: TextField, copy: HTMLElement): Line[] {
	const { selectionStart: from, selectionEnd: to } = field
	if (from === null || to === null || from === to) return []
	const { text } = copyText(field, copy)
	const range = document.createRange()
	range.setStart(text, from)
	range.setEnd(text, to)
	const own = copy.getBoundingClientRect()
	const box = field.getBoundingClientRect()
	const scale = box.width / field.offsetWidth || 1
	const many = field instanceof HTMLTextAreaElement
	const seen = new Map<Element, Line>()
	return Array.from(range.getClientRects()).flatMap(spot => {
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
		return shown && onTop(shown, field) ? [shown] : []
	})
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
	const seen = new Map<Element, Line>()
	return nodes.flatMap(node => {
		const el = node.parentElement
		if (!el) return []
		const part = document.createRange()
		part.setStart(node, node === range.startContainer ? range.startOffset : 0)
		part.setEnd(node, node === range.endContainer ? range.endOffset : node.length)
		const lines = Array.from(part.getClientRects()).flatMap(spot => cut(spot, el, seen) ?? [])
		if (!lines.length || getComputedStyle(el).userSelect === "none") return []
		return lines.filter(line => onTop(line, el))
	})
}

/** One rounded box for each run of text on a line, as the path of a clip */
function outline(lines: Line[]) {
	const runs: Line[] = []
	for (const line of lines) {
		const last = runs.at(-1)
		const same = last && Math.abs(last.top - line.top) < 3 && Math.abs(last.bottom - line.bottom) < 3
		if (same && line.left - last.right < 6 && line.left >= last.left) last.right = Math.max(last.right, line.right)
		else runs.push({ ...line })
	}
	return runs
		.map(({ left, top, right, bottom }) => {
			const x = left - 1
			const w = right - left + 2
			const h = bottom - top
			const r = Math.min(ROUND, w / 2, h / 2)
			return `M${x + r} ${top}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`
		})
		.join("")
}

/**
 * Amhra's highlight for selected text: the flowing colours, cut out around the
 * text. It lies over the page and is blended into it, so it only colours what
 * is behind the letters (.amhra-selection). Touch screens, number and password
 * fields keep the browser's highlight, tinted to match.
 */
export function GlowSelection() {
	const layer = useRef<HTMLDivElement>(null)
	const copy = useRef<HTMLDivElement>(null)
	// Its colours only flow while something is selected
	const [on, setOn] = useState(false)

	useEffect(() => {
		if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(forced-colors: active)").matches) return
		const el = layer.current!
		const html = document.documentElement
		let frame = 0
		let again: ReturnType<typeof setTimeout> | undefined
		const hide = () => {
			delete html.dataset.glowSelection
			el.style.clipPath = "path('M0 0')"
			if (el.matches(":popover-open")) el.hidePopover()
			setOn(false)
		}
		const look = () => {
			frame = 0
			clearTimeout(again)
			const active = document.activeElement
			const field = active?.matches(TEXT_FIELDS) ? (active as TextField) : null
			// These do not tell what is selected in them
			const plain = active?.matches('input:is([type="password"], [type="number"], [type="email"])') ?? false
			const selection = document.getSelection()
			const lines = field && field.selectionStart !== field.selectionEnd ? inField(field, copy.current!) : selection && !field ? inPage(selection) : []
			const some = field ? field.selectionStart !== field.selectionEnd : !!selection && !selection.isCollapsed
			if (!lines || !some || plain) return hide()
			// Popups lie above everything else, so there it has to be one too
			const above = !!(field ?? selection?.anchorNode?.parentElement)?.closest("[popover]")
			if (above !== el.matches(":popover-open")) {
				if (above) el.showPopover()
				else el.hidePopover()
			}
			el.style.clipPath = `path("${outline(lines) || "M0 0"}")`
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
