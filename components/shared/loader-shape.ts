/*
  The moving shapes of the loading icon, read from its SVG files. The page
  keeps their clock, rather than the browser, so what comes after loading can
  go on from the very shape the icon has: an SVG used as a picture starts over
  whenever it is touched, and does not tell how far it is.
*/

export interface LoaderShape {
	/** Seconds one round takes */
	seconds: number
	/** When each frame is reached, from 0 to 1 */
	times: number[]
	/** The points of each frame: a start, then three points for every curve */
	frames: Float32Array[]
	/** How many numbers belong to each closed line of the shape */
	lines: number[]
}

/** How wide the icon's own drawing is; its middle is 0, 0 */
export const SPAN = 228

// The icon at rest (public/loaders/loader-still.svg)
const REST =
	"M-47.3,63.3 C-47.9,63.5 -48.5,63.6 -49.2,63.6 -56.9,63.6 -64.7,63.6 -72.5,63.6 -80.2,63.6 -88,63.6 -95.8,63.6 -97.4,63.6 -98.9,63.1 -100.1,62.2 -101.4,61.3 -102.3,60 -102.9,58.5 -103.4,57 -103.9,55.4 -104.1,53.7 -104.4,52.1 -104.6,50.4 -104.6,48.7 -104.6,40.5 -101.2,33.1 -95.8,27.7 -90.5,22.3 -83,19 -74.8,19 -70.9,19 -67.1,19.7 -63.7,21.1 -60.2,22.5 -57.1,24.5 -54.5,27 -53.7,27.7 -52.8,28.3 -51.8,28.6 -50.8,28.9 -49.8,29.1 -48.7,28.9 -47.6,28.8 -46.6,28.5 -45.7,28 -44.8,27.4 -44,26.7 -43.5,25.8 -36.7,16.1 -24.8,-1 -13.2,-17.7 -1.6,-34.4 9.7,-50.6 15.2,-58.6 15.6,-59.1 16.1,-59.6 16.7,-59.9 17.3,-60.2 18,-60.4 18.7,-60.4 19.4,-60.4 20.1,-60.2 20.6,-59.9 21.2,-59.5 21.8,-59.1 22.1,-58.5 28.4,-49.2 42.6,-28.2 57.5,-6.2 72.3,15.8 87.8,38.8 96.8,52.1 97.6,53.3 98,54.6 98.1,55.9 98.2,57.2 97.9,58.5 97.2,59.7 96.6,60.9 95.7,61.9 94.5,62.5 93.4,63.2 92.1,63.6 90.8,63.6 80.9,63.6 71.1,63.6 61.2,63.6 51.4,63.6 41.5,63.6 31.6,63.6 30.1,63.6 28.6,63.1 27.4,62.2 26.2,61.4 25.3,60.2 24.7,58.7 24.2,57.1 23.7,55.5 23.4,53.8 23.1,52.1 23,50.4 23,48.7 23,40.5 26.3,33.1 31.7,27.7 37.1,22.3 44.5,19 52.8,19 52.9,19 53,19 53.2,19 53.3,19 53.5,19 53.6,19 53.8,19 53.9,18.9 54.1,18.9 54.2,18.8 54.4,18.6 54.5,18.5 54.5,18.3 54.6,18.2 54.6,18 54.6,17.8 54.5,17.6 54.4,17.5 53,15.1 50.1,10.4 46.5,4.5 43,-1.4 38.7,-8.3 34.7,-15 33,-17.8 30.6,-20 27.9,-21.6 25.1,-23.1 22,-23.9 18.7,-23.9 15.5,-23.9 12.3,-23.1 9.6,-21.6 6.8,-20 4.5,-17.8 2.8,-15 -5.1,-2 -14.8,13.9 -23.4,27.9 -31.9,42 -39.4,54.3 -42.9,60.1 -43.2,60.6 -43.6,61.1 -44.1,61.5 -44.5,62 -45,62.3 -45.6,62.6 -46.1,63 -46.7,63.2 -47.3,63.3ZM-47.3,63.3 C-47.9,63.5 -48.5,63.6 -49.2,63.6 -56.9,63.6 -64.7,63.6 -72.5,63.6 -80.2,63.6 -88,63.6 -95.8,63.6 -97.4,63.6 -98.9,63.1 -100.1,62.2 -101.4,61.3 -102.3,60 -102.9,58.5 -103.4,57 -103.9,55.4 -104.1,53.7 -104.4,52.1 -104.6,50.4 -104.6,48.7 -104.6,40.5 -101.2,33.1 -95.8,27.7 -90.5,22.3 -83,19 -74.8,19 -70.9,19 -67.1,19.7 -63.7,21.1 -60.2,22.5 -57.1,24.5 -54.5,27 -53.7,27.7 -52.8,28.3 -51.8,28.6 -50.8,28.9 -49.8,29.1 -48.7,28.9 -47.6,28.8 -46.6,28.5 -45.7,28 -44.8,27.4 -44,26.7 -43.5,25.8 -36.7,16.1 -24.8,-1 -13.2,-17.7 -1.6,-34.4 9.7,-50.6 15.2,-58.6 15.6,-59.1 16.1,-59.6 16.7,-59.9 17.3,-60.2 18,-60.4 18.7,-60.4 19.4,-60.4 20.1,-60.2 20.6,-59.9 21.2,-59.5 21.8,-59.1 22.1,-58.5 28.4,-49.2 42.6,-28.2 57.5,-6.2 72.3,15.8 87.8,38.8 96.8,52.1 97.6,53.3 98,54.6 98.1,55.9 98.2,57.2 97.9,58.5 97.2,59.7 96.6,60.9 95.7,61.9 94.5,62.5 93.4,63.2 92.1,63.6 90.8,63.6 80.9,63.6 71.1,63.6 61.2,63.6 51.4,63.6 41.5,63.6 31.6,63.6 30.1,63.6 28.6,63.1 27.4,62.2 26.2,61.4 25.3,60.2 24.7,58.7 24.2,57.1 23.7,55.5 23.4,53.8 23.1,52.1 23,50.4 23,48.7 23,40.5 26.3,33.1 31.7,27.7 37.1,22.3 44.5,19 52.8,19 52.9,19 53,19 53.2,19 53.3,19 53.5,19 53.6,19 53.8,19 53.9,18.9 54.1,18.9 54.2,18.8 54.4,18.6 54.5,18.5 54.5,18.3 54.6,18.2 54.6,18 54.6,17.8 54.5,17.6 54.4,17.5 53,15.1 50.1,10.4 46.5,4.5 43,-1.4 38.7,-8.3 34.7,-15 33,-17.8 30.6,-20 27.9,-21.6 25.1,-23.1 22,-23.9 18.7,-23.9 15.5,-23.9 12.3,-23.1 9.6,-21.6 6.8,-20 4.5,-17.8 2.8,-15 -5.1,-2 -14.8,13.9 -23.4,27.9 -31.9,42 -39.4,54.3 -42.9,60.1 -43.2,60.6 -43.6,61.1 -44.1,61.5 -44.5,62 -45,62.3 -45.6,62.6 -46.1,63 -46.7,63.2 -47.3,63.3Z"

/** Reads a path made of M, C or c, and Z; `lines` is filled with the length of each closed line */
function points(path: string, lines?: number[]): Float32Array {
	const out: number[] = []
	let x = 0
	let y = 0
	let from = 0
	for (const [, command, rest] of path.matchAll(/([MCcZz])([^MCcZz]*)/g)) {
		if (command === "Z" || command === "z") {
			lines?.push(out.length - from)
			from = out.length
			continue
		}
		const numbers = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number)
		for (let i = 0; i < numbers.length; i += 2) {
			out.push(numbers[i] + (command === "c" ? x : 0), numbers[i + 1] + (command === "c" ? y : 0))
			// Every third point of a curve is where it ends and the next begins
			if (command === "M" || i % 6 === 4) [x, y] = out.slice(-2)
		}
	}
	return new Float32Array(out)
}

let resting: LoaderShape | null = null
/** The icon that does not move */
export function restingShape(): LoaderShape {
	if (!resting) {
		const lines: number[] = []
		resting = { seconds: 1, times: [0], frames: [points(REST, lines)], lines }
	}
	return resting
}

const files = new Map<string, Promise<LoaderShape>>()
const ready = new Map<string, LoaderShape>()
/** The same, if it is there already */
export const loadedShape = (src: string) => ready.get(src)
/** The shape in one of the loader files, fetched once */
export function loadShape(src: string): Promise<LoaderShape> {
	let file = files.get(src)
	if (!file) {
		file = fetch(src)
			.then((reply) => (reply.ok ? reply.text() : Promise.reject(new Error(`loader ${reply.status}`))))
			.then((text) => {
				const of = (name: string) => text.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? ""
				const lines: number[] = []
				const frames = of("values")
					.split(";")
					.filter((frame) => frame.trim())
					.map((frame, i) => points(frame, i === 0 ? lines : undefined))
				const times = of("keyTimes").split(";").map(Number)
				if (!frames.length || frames.length !== times.length) throw new Error("loader not understood")
				const shape = { seconds: parseFloat(of("dur")), times, frames, lines }
				ready.set(src, shape)
				return shape
			})
		// Asked for again next time if it could not be had
		file.catch(() => files.delete(src))
		files.set(src, file)
	}
	return file
}

const blend = (a: Float32Array, b: Float32Array, share: number) => a.map((n, i) => n + (b[i] - n) * share)

/** The shape some seconds after its start */
export function shapeAt({ seconds, times, frames }: LoaderShape, clock: number): Float32Array {
	const at = (clock / seconds) % 1
	const next = times.findIndex((time) => time > at)
	if (next < 1) return frames[0]
	return blend(frames[next - 1], frames[next], (at - times[next - 1]) / (times[next] - times[next - 1]))
}

/** Hands each line of a shape to the caller: its start, its curves and its end */
function trace(shape: Float32Array, lines: number[], move: (i: number) => void, curve: (i: number) => void, close: () => void) {
	let from = 0
	for (const length of lines) {
		move(from)
		for (let i = from + 2; i < from + length; i += 6) curve(i)
		close()
		from += length
	}
}

/** For CSS `clip-path`, on a square box this wide (px) */
export function clipPath(shape: Float32Array, lines: number[], width: number): string {
	const px = (i: number) => Math.round((shape[i] / SPAN + 0.5) * width * 100) / 100
	let path = ""
	trace(
		shape,
		lines,
		(i) => (path += `M${px(i)} ${px(i + 1)}`),
		(i) => (path += `C${px(i)} ${px(i + 1)} ${px(i + 2)} ${px(i + 3)} ${px(i + 4)} ${px(i + 5)}`),
		() => (path += "Z"),
	)
	return `path("${path}")`
}

/** For a canvas, in the icon's own units */
export function canvasPath(shape: Float32Array, lines: number[]): Path2D {
	const path = new Path2D()
	trace(
		shape,
		lines,
		(i) => path.moveTo(shape[i], shape[i + 1]),
		(i) => path.bezierCurveTo(shape[i], shape[i + 1], shape[i + 2], shape[i + 3], shape[i + 4], shape[i + 5]),
		() => path.closePath(),
	)
	return path
}

// Which shape an icon on the page shows, and since when
const shown = new WeakMap<Element, { shape: LoaderShape; since: number }>()
export const shownBy = (icon: Element) => shown.get(icon)

// Icons that have just gone. When React puts a new one in the place of an old
// one, as with a change of page while loading, it goes on where that was
const HANDOVER = 700
let gone: { src: string; since: number; at: number }[] = []
export function takeOver(src?: string) {
	const now = performance.now()
	gone = gone.filter(({ at }) => now - at < HANDOVER)
	const i = gone.findIndex((each) => !src || each.src === src)
	return i < 0 ? null : gone.splice(i, 1)[0]
}

const moving = new Map<HTMLElement, number>()
let frame = 0
function loop() {
	frame = requestAnimationFrame(loop)
	for (const [el, width] of moving) cut(el, width)
}
function cut(el: HTMLElement, width: number) {
	const { shape, since } = shown.get(el)!
	if (width) el.style.clipPath = clipPath(shapeAt(shape, (performance.now() - since) / 1000), shape.lines, width)
}

/** Gives `el` the moving shape of `src` that began at `since`, until what it returns is called */
export function wearShape(el: HTMLElement, shape: LoaderShape, src: string, since = performance.now()): () => void {
	shown.set(el, { shape, since })
	// In place of the logo that stands in until now
	el.style.maskImage = el.style.webkitMaskImage = "none"
	const sized = new ResizeObserver(() => moving.set(el, el.clientWidth))
	sized.observe(el)
	moving.set(el, el.clientWidth)
	cut(el, el.clientWidth)
	frame ||= requestAnimationFrame(loop)
	return () => {
		sized.disconnect()
		moving.delete(el)
		gone.push({ src, since, at: performance.now() })
		if (moving.size > 0) return
		cancelAnimationFrame(frame)
		frame = 0
	}
}
