/*
  How round the corners of an iPhone's screen are, so that what lies next to
  them (sheets, toasts) can follow them. The browser does not tell, but the
  size of the screen gives it away. Values as the phones report them:
  https://github.com/kylebshr/ScreenCorners and https://screens.guide
*/

/** Width and height of the screen, upright, and the radius of its corners (px) */
const CORNERS: Record<string, number> = {
	// 12 mini and 13 mini; the older X, XS and 11 Pro have 39
	"375x812": 44,
	"390x844": 47.33,
	"393x852": 55,
	"402x874": 62,
	// 11 and XR; the 11 Pro Max and XS Max have 39
	"414x896": 41.5,
	"420x912": 62,
	"428x926": 53.33,
	"430x932": 55,
	"440x956": 62,
	// The Duo, closed and open
	"466x678": 59,
	"669x951": 55,
}
// Taller than this for its width, it has no home button and so round corners
const TALL = 1.9

function measure() {
	const wide = Math.min(screen.width, screen.height)
	const high = Math.max(screen.width, screen.height)
	// A new one is most likely as round as the latest
	const corner = CORNERS[`${wide}x${high}`] ?? (high / wide > TALL ? 62 : 0)
	const root = document.documentElement
	root.toggleAttribute("data-iphone", corner > 0)
	root.style.setProperty("--screen-corner", `${corner}px`)
}

let done = false

/**
 * Marks the page as shown on an iPhone with round corners, for the styles in
 * app/amhra-ui.css. Only if the browser can draw the same curve: with plain
 * round corners the gap to the screen's edge would not be equal all around.
 */
export function fitIphone() {
	if (done || !/iPhone/.test(navigator.userAgent) || !CSS.supports("corner-shape", "superellipse(1.7)")) return
	done = true
	measure()
	// One that folds has two screens
	window.addEventListener("resize", measure)
}
