/*
  How much of the window a phone's keyboard covers. The browser only tells once
  the keyboard has slid in, which is too late for a popup that opens together
  with it. So from the tap on a text field until then, it is taken to be as high
  as it was last time. A tap after which no keyboard comes, as with a real one
  attached, stops the guessing until one is seen. Going from one field to the
  next, as with the arrows above an iPhone's keyboard, counts as a tap too.
*/

const STORE = "amhra-keyboard"
// Less than this (px) is a browser's own bar coming or going
const LEAST = 120
// A focus this soon (ms) after a tap belongs to it
const TAP = 120
// Between two fields the focus may be nowhere for this long (ms)
const BETWEEN = 100
// By then (ms) the keyboard has slid in, if there is one
const SLIDE = 900
// Fields that bring no keyboard for letters or digits
const PRESSED = /^(button|checkbox|color|date|datetime-local|file|hidden|image|month|radio|range|reset|submit|time|week)$/

let started = false
let guess = 0
// How far (px) an iPhone has moved the page around this one up for the field
let moved = 0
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

/**
 * Where (px from the top of the window) the part above the keyboard begins, as
 * far as the browser does not tell. Inside another page that is moved by an
 * iPhone itself, which brings the field to the middle of what the keyboard
 * leaves free, at most by the height of the keyboard, and says so nowhere.
 */
export const keyboardShift = () => (guess ? moved : 0)
function shiftFor(field: HTMLElement) {
	if (!framed() || !navigator.vendor.startsWith("Apple")) return 0
	const free = window.innerHeight - guess
	const { top, bottom } = field.getBoundingClientRect()
	// Still coming in from below, as in a sheet that opens: it will be lifted by then
	if (bottom > window.innerHeight) return 0
	// An iPad leaves a field where it is as long as it can be seen
	if (Math.min(screen.width, screen.height) >= 600 && bottom < free) return 0
	return Math.min(Math.max((top + bottom) / 2 - free / 2, 0), guess)
}

/** Whether a press in this field brings a phone's keyboard */
function brings(el: EventTarget | null) {
	if (!(el instanceof HTMLElement) || el.inputMode === "none") return false
	if (el instanceof HTMLInputElement) return !el.readOnly && !PRESSED.test(el.type)
	return el instanceof HTMLTextAreaElement ? !el.readOnly : el.isContentEditable
}

const isField = (el: EventTarget | null) => el instanceof HTMLElement && el.matches("input, textarea, select, [contenteditable]")

/** For what stands at the bottom or in the middle of the screen (sheet, dialog, toasts) */
function tell() {
	const view = window.visualViewport
	const high = keyboardHeight()
	const top = high ? (view?.offsetTop ?? 0) + keyboardShift() : 0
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
	let touched = false
	let left = -Infinity
	let late = 0
	let gone = 0
	let roomAtFocus = 0

	const tap = (event: PointerEvent) => {
		touched = event.pointerType !== "mouse"
		tapped = touched ? performance.now() : -Infinity
	}
	document.addEventListener("pointerdown", tap, true)
	document.addEventListener("pointerup", tap, true)
	document.addEventListener("click", () => tapped > -Infinity && (tapped = performance.now()), true)

	/** By then it is there, or does not come */
	const settle = () => {
		clearTimeout(late)
		late = window.setTimeout(() => {
			showField()
			// Inside another page nothing tells whether it came
			if (!guess || framed()) return
			comes = seen() > 0
			guess = 0
			tell()
		}, SLIDE)
	}
	document.addEventListener("focusin", (event) => {
		if (!brings(event.target)) return
		clearTimeout(gone)
		const now = performance.now()
		const stepped = touched && (isField(event.relatedTarget) || now - left < BETWEEN)
		if (!comes || seen() || (now - tapped > TAP && !stepped)) {
			// Leaving the last field stopped the end of its guess
			if (guess) {
				moved = shiftFor(event.target as HTMLElement)
				tell()
				settle()
			}
			return
		}
		roomAtFocus = window.innerHeight
		guess = Math.round(shares[way()] * window.innerHeight)
		moved = shiftFor(event.target as HTMLElement)
		tell()
		settle()
	})
	document.addEventListener("focusout", (event) => {
		if (isField(event.target)) left = performance.now()
		if (!guess || brings(event.relatedTarget)) return
		clearTimeout(late)
		clearTimeout(gone)
		// The next field may be about to get it
		gone = window.setTimeout(
			() => {
				guess = 0
				tell()
			},
			event.relatedTarget ? 0 : BETWEEN,
		)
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
