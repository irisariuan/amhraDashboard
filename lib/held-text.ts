/*
  Text selected by a finger. Phones put their own menu over any text the browser
  has selected, so on touch screens nothing on the page can be selected that way
  (app/amhra-ui.css), and this keeps what is selected instead. Shown by
  components/shared/glow-selection.tsx, changed by components/shared/touch-selection.tsx.
*/

export interface Spot {
	node: Text
	offset: number
}

let held: Range | null = null
const listeners = new Set<() => void>()

/** What is selected by a finger */
export const heldText = () => held
export function holdText(range: Range | null) {
	if (!range && !held) return
	held = range
	listeners.forEach((tell) => tell())
}
export function watchHeldText(tell: () => void) {
	listeners.add(tell)
	return () => void listeners.delete(tell)
}

// Pressed, moved or read as one, so a hold on it does not select its text
const PARTS =
	"button, a, label, select, input, textarea, [contenteditable], [role=button], [role=tab], [role=radio], [role=switch], [role=slider], [role=option], [role=menuitem], [role=gridcell], [role=spinbutton], [data-avatar], [data-hold], [data-badge], [data-tag], [data-page-menu], [data-sonner-toast], [draggable=true], script, style"
// Left out also when a selection goes across it. Titles of sections and songs, links and labels are not
const CROSSED =
	"button:not([data-fold]), select, input, textarea, [contenteditable], [role=tab], [role=radio], [role=switch], [role=slider], [role=option], [role=menuitem], [role=gridcell], [role=spinbutton], [data-avatar], [data-page-menu], [data-sonner-toast], script, style"
// Folded away or only for screen readers
const UNSEEN = "[inert], .sr-only"
const FIGURE = "[data-figure]"

/** Whether an element shows text of its own that a finger can select */
export function isText(el: Element) {
	if (el.closest(PARTS) || el.closest(FIGURE) || el.closest("[aria-hidden=true]") || el.closest("[popover]:not([role=dialog])")) return false
	return [...el.childNodes].some((node) => node instanceof Text && node.data.trim())
}

const shown = (el: Element) =>
	!el.closest(CROSSED) &&
	!el.closest(UNSEEN) &&
	// The digits of a number that rolls are hidden from screen readers, and it is read as one
	(!!el.closest(FIGURE) || !el.closest("[aria-hidden=true]")) &&
	el.checkVisibility?.({ visibilityProperty: true }) !== false

/** The texts in an element, or in a range of it */
export function* textsIn(root: Node, range?: Range): Generator<Text> {
	if (root instanceof Text) {
		yield root
		return
	}
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
	for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
		if (range && !range.intersectsNode(node)) continue
		if (node.data.trim() && node.parentElement && shown(node.parentElement)) yield node
	}
}

const part = (node: Text, from: number, to: number) => {
	const range = document.createRange()
	range.setStart(node, from)
	range.setEnd(node, to)
	return range
}

/** The place between two letters nearest to a point on the screen, or in front of the letter that is there (`letter`) */
export function spotAt(x: number, y: number, least?: Element | null, letter = false): Spot | null {
	let el = document.elementsFromPoint(x, y).find((one) => !one.closest("[data-page-menu]")) ?? null
	if (least && el && !least.contains(el)) el = least
	for (let up = el; up; up = up === least ? null : up.parentElement) {
		let best: { node: Text; line: DOMRect; far: number } | null = null
		for (const node of textsIn(up)) {
			if (node.parentElement!.closest(FIGURE)) continue
			for (const line of part(node, 0, node.length).getClientRects()) {
				if (!line.width) continue
				const down = Math.max(line.top - y, y - line.bottom, 0)
				const aside = Math.max(line.left - x, x - line.right, 0)
				// The right line first, then the nearest text on it
				const far = down * 1000 + aside
				if (!best || far < best.far) best = { node, line, far }
			}
		}
		if (!best) continue
		// Letters come line by line, and along each line from the left
		const { node, line } = best
		const middle = (line.top + line.bottom) / 2
		const before = (at: number) => {
			const box = [...part(node, at, at + 1).getClientRects()].at(-1)
			if (!box) return null
			if (box.bottom < middle) return true
			if (box.top > middle) return false
			return (letter ? box.right : box.left + box.width / 2) < x
		}
		let [low, high] = [0, node.length]
		while (low < high) {
			let at = (low + high) >> 1
			// A space that is not drawn has no place
			while (at < high && before(at) === null) at++
			if (at < high && before(at)) low = at + 1
			else high = Math.min((low + high) >> 1, at)
		}
		// Past the end of a line it is the last letter of that line
		if (letter && low > 0 && (low === node.length || before(low) === null || part(node, low, low + 1).getBoundingClientRect().top > middle)) low--
		return { node, offset: low }
	}
	return null
}

/** The word that the letter after a place is in, or else the one before it, also in languages without spaces */
export function wordAt({ node, offset }: Spot): Range {
	const lang = node.parentElement?.closest<HTMLElement>("[lang]")?.lang || undefined
	let last: { index: number; segment: string } | undefined
	for (const word of new Intl.Segmenter(lang, { granularity: "word" }).segment(node.data)) {
		if (word.isWordLike) last = word
		else if (!last) continue
		if (word.index + word.segment.length > offset && last) break
	}
	return last ? part(node, last.index, last.index + last.segment.length) : part(node, 0, node.length)
}

/** From one place to another, whichever comes first */
export function between(a: Spot, b: Spot): Range {
	const range = part(a.node, a.offset, a.offset)
	if (range.comparePoint(b.node, b.offset) < 0) range.setStart(b.node, b.offset)
	else range.setEnd(b.node, b.offset)
	return range
}

const block = (el: Element) => {
	let up: Element = el
	while (up.parentElement && getComputedStyle(up).display.startsWith("inline")) up = up.parentElement
	return up
}

/** What a part says, without what is only there to be seen, as the digits of a number that rolls */
export function textOf(el: Element) {
	let words = ""
	let last: Element | null = null
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const on = node.parentElement!
		if (on.closest("[aria-hidden=true]") && !el.closest("[aria-hidden=true]")) continue
		const around = block(on)
		if (last && around !== last) words += " "
		last = around
		words += node.nodeValue
	}
	return words.replace(/\s+/g, " ").trim()
}

/** The selected text as it is read: each block on a line of its own, numbers as one */
export function wordsIn(range: Range) {
	const top = range.commonAncestorContainer
	const walker = document.createTreeWalker(top instanceof Text ? top.parentNode! : top, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
	let words = ""
	let last: Element | null = null
	const figures = new Set<Element>()
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (!range.intersectsNode(node)) continue
		if (node instanceof HTMLBRElement) words = `${words.trimEnd()}\n`
		const el = node.parentElement
		if (!(node instanceof Text) || !el || !shown(el)) continue
		const figure = el.closest(FIGURE)
		if (figure && figures.has(figure)) continue
		if (figure) figures.add(figure)
		const from = node === range.startContainer ? range.startOffset : 0
		const to = node === range.endContainer ? range.endOffset : node.length
		const raw = figure ? (figure.querySelector(".sr-only") ?? figure).textContent!.trim() : node.data.slice(from, to)
		const pre = getComputedStyle(el).whiteSpace.startsWith("pre")
		if (!raw.trim() && !pre) {
			// The space between two words that look different
			if (raw && !/\s$/.test(words)) words += " "
			continue
		}
		const around = block(figure ?? el)
		if (last && around !== last) words = `${words.trimEnd()}\n`
		last = around
		const text = pre ? raw : raw.replace(/\s+/g, " ")
		words += !pre && /\s$/.test(words) ? text.trimStart() : text
	}
	return words.trim()
}
