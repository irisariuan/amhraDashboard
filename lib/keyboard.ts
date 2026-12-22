/*
  How much of the window a phone's keyboard covers. The browser only tells once
  the keyboard has slid in, which is too late for a popup that opens together
  with it. So from the tap on a text field until then, it is taken to be as high
  as it was last time. A tap after which no keyboard comes, as with a real one
  attached, stops the guessing until one is seen.
*/

const STORE = "amhra-keyboard"
// Less than this (px) is a browser's own bar coming or going
const LEAST = 120
// A focus this soon (ms) after a tap belongs to it
const TAP = 120
// By then (ms) the keyboard has slid in, if there is one
const SLIDE = 900
// Fields that bring no keyboard for letters or digits
const PRESSED = /^(button|checkbox|color|date|datetime-local|file|hidden|image|month|radio|range|reset|submit|time|week)$/

let started = false
let guess = 0
let comes = true
/** Its height as a share of the window, upright and on its side */
let shares = { tall: 0.45, wide: 0.6 }
const listeners = new Set<() => void>()

const way = () => (window.innerHeight >= window.innerWidth ? "tall" : "wide")
const framed = () => window.parent !== window

/** What the browser itself says is covered at the bottom (px); zooming in with two fingers is none */
function seen() {
	const view = window.visualViewport
	if (!view || view.scale > 1.01) return 0
	const gone = window.innerHeight - view.height
	return gone > LEAST ? gone : 0
}

/** How high (px) the keyboard is or is about to be */
export const keyboardHeight = () => Math.max(seen(), guess)

/** Whether a press in this field brings a phone's keyboard */
function brings(el: EventTarget | null) {
	if (!(el instanceof HTMLElement) || el.inputMode === "none") return false
	if (el instanceof HTMLInputElement) return !el.readOnly && !PRESSED.test(el.type)
	return el instanceof HTMLTextAreaElement ? !el.readOnly : el.isContentEditable
}

/** For what stands at the bottom or in the middle of the screen (sheet, dialog, toasts) */
function tell() {
	const view = window.visualViewport
	const high = keyboardHeight()
	const top = high && view ? view.offsetTop : 0
	const root = document.documentElement.style
	root.setProperty("--keyboard", `${Math.max(high - top, 0)}px`)
	root.setProperty("--keyboard-top", `${top}px`)
	listeners.forEach((each) => each())
}

/** Keeps the field you type in inside the part of a dialog that still shows */
function showField() {
	const at = document.activeElement
	if (keyboardHeight() && brings(at) && at?.closest("[role=dialog]")) at.scrollIntoView({ block: "nearest" })
}

function start() {
	started = true
	try {
		shares = { ...shares, ...JSON.parse(localStorage.getItem(STORE) ?? "{}") }
	} catch {
		// Private windows may refuse, and then it is guessed
	}
	let tapped = -Infinity
	let late = 0
	let roomAtFocus = 0

	const tap = (event: PointerEvent) => {
		tapped = event.pointerType === "mouse" ? -Infinity : performance.now()
	}
	document.addEventListener("pointerdown", tap, true)
	document.addEventListener("pointerup", tap, true)
	document.addEventListener("click", () => tapped > -Infinity && (tapped = performance.now()), true)

	document.addEventListener("focusin", (event) => {
		if (!comes || seen() || !brings(event.target) || performance.now() - tapped > TAP) return
		roomAtFocus = window.innerHeight
		guess = Math.round(shares[way()] * window.innerHeight)
		tell()
		clearTimeout(late)
		late = window.setTimeout(() => {
			showField()
			// Inside another page nothing tells whether it came
			if (!guess || framed()) return
			comes = seen() > 0
			guess = 0
			tell()
		}, SLIDE)
	})
	document.addEventListener("focusout", (event) => {
		if (!guess || brings(event.relatedTarget)) return
		clearTimeout(late)
		guess = 0
		tell()
	})

	const change = () => {
		const now = seen()
		if (now) comes = true
		// The window itself made room, or it is all there
		if (guess && (roomAtFocus - window.innerHeight > LEAST || now >= guess * 0.9)) guess = 0
		tell()
		clearTimeout(rest)
		rest = window.setTimeout(() => {
			showField()
			const high = seen()
			if (!high) return
			shares[way()] = Math.min(high / window.innerHeight, 0.75)
			try {
				localStorage.setItem(STORE, JSON.stringify(shares))
			} catch {
				// Then it is learnt again next time
			}
		}, 250)
	}
	let rest = 0
	window.visualViewport?.addEventListener("resize", change)
	window.visualViewport?.addEventListener("scroll", tell)
	window.addEventListener("resize", change)
}

/** Starts watching for it; `heard` is told of each change */
export function watchKeyboard(heard: () => void) {
	if (!started) start()
	listeners.add(heard)
	return () => void listeners.delete(heard)
}
