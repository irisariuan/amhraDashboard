/**
 * Water over a picture, which the cursor or a finger stirs. The waves are worked out here on
 * a coarse grid, which costs next to nothing, and the picture is bent by them
 * with WebGL, since Safari bends no video with SVG filters.
 */

/** Where the picture shows on the canvas, in CSS pixels */
export interface Spot {
	left: number
	top: number
	width: number
	height: number
	/** How far it leans to the right and down, -1 to 1: at 1 the last of what is cut off there shows */
	lean: { x: number; y: number }
}

export interface Layer {
	source: HTMLVideoElement | HTMLImageElement
	/** Of what is seen; all of them make 1 */
	share: number
	/** How much larger it is than its place, from the middle of the canvas */
	scale: number
	/** How far out of focus it is (px) */
	blur: number
}

/** Pixels across a cell */
const CELL = 10
/** Cells beyond each side, where waves run on unseen and die, as they would come back from an edge */
const BEYOND = 24
/** How much of them the last of those cells takes in a step; the first ones hardly any, or that would be an edge too */
const TAKES = 0.15
/** The waves move on this often (ms), whatever the screen's pace */
const STEP_MS = 1000 / 60
/** How fast they spread: cells a step, squared. Over 0.75 they would blow up */
const SPREAD = 0.4
/** What is left of them after a step. They die down over about two seconds */
const LEFT = 0.985
/** How wide a dent is: cells from its middle to where it ends. A passing cursor's is wider, for its wake to be one */
const DENT = 2.4
const WAKE = 4
/** The fastest that still counts (px a ms), and how deep that goes for each cell of the way */
const FAST = 2.5
const DEPTH = 0.015
/** The share of the way to the cursor, and of the change in speed, that is made up for in a step: it comes in jumps, a wake must not */
const CHASE = 0.3
const EASE = 0.12
/** And of a click or a finger that comes down: a ring that is clearly stronger */
const DROP = 0.32
/** The steepest slope that is told apart */
const STEEP = 0.15
/** Pixels that the picture is bent by at most, as through a lens */
const BEND = 22
/** The share of the steepest slope that bends it half as much. Small, for a ring to still bend it once it is wide and flat */
const HALF = 0.14
/** How much further blue is bent than red, as in glass */
const SPLIT = 0.3
/** Lower than this nothing of it is seen */
const FLAT = 0.003

export class Water {
	columns = 0
	rows = 0
	private now = new Float32Array(0)
	private before = new Float32Array(0)
	/** What is left of a wave after a step, for each cell */
	private left = new Float32Array(0)
	private rest = 0
	/** The slopes, as a picture: across in red, down in green, 128 is flat */
	slopes = new Uint8Array(0)
	/** How high the highest wave is */
	height = 0

	fit(width: number, height: number) {
		const columns = Math.ceil(width / CELL) + BEYOND * 2
		const rows = Math.ceil(height / CELL) + BEYOND * 2
		if (columns === this.columns && rows === this.rows) return
		this.columns = columns
		this.rows = rows
		this.now = new Float32Array(columns * rows)
		this.before = new Float32Array(columns * rows)
		this.slopes = new Uint8Array(columns * rows * 4).fill(128)
		this.height = 0
		this.left = Float32Array.from({ length: columns * rows }, (_, at) => {
			const [column, row] = [at % columns, Math.floor(at / columns)]
			const out = Math.max(BEYOND - Math.min(column, row, columns - 1 - column, rows - 1 - row), 0) / BEYOND
			return LEFT * (1 - TAKES * out ** 2)
		})
	}

	/** What leaves the wake, and where it is on its way to (px) */
	private at = { x: 0, y: 0 }
	private to = { x: 0, y: 0 }
	private speed = 0

	/** The cursor is here now, having come from elsewhere: no wake to it */
	enter(x: number, y: number) {
		this.at = { x, y }
		this.to = { x, y }
		this.speed = 0
	}

	/** The cursor went here (px): the faster, the deeper its wake */
	follow(x: number, y: number) {
		this.to = { x, y }
	}

	private chase() {
		const { at, to } = this
		const [x, y] = [(to.x - at.x) * CHASE, (to.y - at.y) * CHASE]
		const way = Math.hypot(x, y)
		this.speed += (Math.min(way / STEP_MS, FAST) - this.speed) * EASE
		if (way < 0.1) return
		const dents = Math.ceil(way / CELL)
		const depth = (DEPTH * (this.speed / FAST) * way) / dents / CELL
		for (let i = 1; i <= dents; i++) this.dent(at.x + (x * i) / dents, at.y + (y * i) / dents, depth, WAKE)
		this.at = { x: at.x + x, y: at.y + y }
	}

	/** A click, or a finger that came down, here (px) */
	drop(x: number, y: number) {
		this.dent(x, y, DROP, DENT)
	}

	private dent(left: number, top: number, depth: number, wide: number) {
		const x = left / CELL + BEYOND
		const y = top / CELL + BEYOND
		const far = Math.ceil(wide * 2.6)
		for (let row = Math.max(1, Math.round(y) - far); row <= Math.min(this.rows - 2, Math.round(y) + far); row++)
			for (let column = Math.max(1, Math.round(x) - far); column <= Math.min(this.columns - 2, Math.round(x) + far); column++) {
				// The water it pushes away stands around it, so that none is missing: else the whole surface would sink and rise
				const out = ((column - x) ** 2 + (row - y) ** 2) / wide ** 2
				this.now[row * this.columns + column] -= depth * (1 - out) * Math.exp(-out)
			}
		this.height = Math.max(this.height, depth)
	}

	/** Lets the waves run on. False once it is still */
	flow(ms: number) {
		this.rest = Math.min(this.rest + ms, STEP_MS * 6)
		const { columns, rows, left } = this
		for (; this.rest >= STEP_MS; this.rest -= STEP_MS) {
			this.chase()
			const { now, before } = this
			for (let row = 1; row < rows - 1; row++)
				for (let at = row * columns + 1; at < (row + 1) * columns - 1; at++)
					// Diagonal neighbours count half, so that rings are round. What was before
					// fades twice, as it is two steps old: else the water would wobble in place
					before[at] =
						(2 * now[at] -
							before[at] * left[at] +
							SPREAD * ((2 * (now[at - 1] + now[at + 1] + now[at - columns] + now[at + columns]) + now[at - columns - 1] + now[at - columns + 1] + now[at + columns - 1] + now[at + columns + 1]) / 3 - 4 * now[at])) *
						left[at]
			this.now = before
			this.before = now
		}
		const { now, slopes } = this
		let height = 0
		for (let row = 1; row < rows - 1; row++)
			for (let at = row * columns + 1; at < (row + 1) * columns - 1; at++) {
				height = Math.max(height, Math.abs(now[at]))
				slopes[at * 4] = 128 + Math.min(Math.max((now[at + 1] - now[at - 1]) / 2 / STEEP, -1), 1) * 127
				slopes[at * 4 + 1] = 128 + Math.min(Math.max((now[at + columns] - now[at - columns]) / 2 / STEEP, -1), 1) * 127
			}
		this.height = height
		if (height > FLAT || Math.hypot(this.to.x - this.at.x, this.to.y - this.at.y) > 1) return true
		this.now.fill(0)
		this.before.fill(0)
		return false
	}

	/** 0 when it is about to be still, for the canvas to fade with */
	get strength() {
		return Math.min(Math.max((this.height - FLAT) / (FLAT * 2), 0), 1)
	}
}

/** This many can go over into each other at once: the shader has a texture for each */
const LAYERS = 3
/** So many places make up one that is out of focus */
const TAPS = 14

const VERTEX = `attribute vec2 at; varying vec2 px; uniform highp vec2 size;
void main() { px = vec2(at.x, 1. - at.y) * size; gl_Position = vec4(at * 2. - 1., 0., 1.); }`

/** What both programs know of the covers */
const COVERS = `precision highp float;
varying vec2 px;
uniform vec4 spot;
uniform vec3 shares, ratios, scales, blurs;
uniform vec2 lean, size;
uniform sampler2D first, second, third;
// Fills the spot like object-fit: cover; past its edge it goes back, so that no edge shows
vec2 fit(vec2 p, float ratio, float scale) {
	p = (p - size / 2.) / scale + size / 2.;
	vec2 full = spot.z / spot.w > ratio ? vec2(spot.z, spot.z / ratio) : vec2(spot.w * ratio, spot.w);
	return 1. - abs(1. - abs((p - spot.xy - spot.zw / 2. + lean * (full - spot.zw) / 2.) / full + .5));
}
// All layers together, each by its share, and looked at off to the side by as much as it is out of focus
vec3 at(vec2 p, vec2 way) {
	vec3 sum = vec3(0.);
	if (shares.x > 0.) sum += shares.x * texture2D(first, fit(p + way * blurs.x, ratios.x, scales.x)).rgb;
	if (shares.y > 0.) sum += shares.y * texture2D(second, fit(p + way * blurs.y, ratios.y, scales.y)).rgb;
	if (shares.z > 0.) sum += shares.z * texture2D(third, fit(p + way * blurs.z, ratios.z, scales.z)).rgb;
	return sum;
}`

/**
 * What is out of focus: places all over a disc around it. It has no fine lines, so it is
 * drawn small, and only for as long as one cover goes over into the next.
 */
const SOFT = `${COVERS}
void main() {
	vec3 sum = vec3(0.);
	for (float i = .5; i < ${TAPS}.; i++) sum += at(px, sqrt(i / ${TAPS}.) * vec2(cos(i * 2.4), sin(i * 2.4)) * 1.6);
	gl_FragColor = vec4(sum / ${TAPS}., 1.);
}`

const FRAGMENT = `${COVERS}
uniform vec2 cells;
uniform float softened;
uniform sampler2D water, soft;
vec2 slopeAt(vec2 p) { return texture2D(water, (p / ${CELL}. + ${BEYOND}.5) / cells).rg * 255. / 127. - 128. / 127.; }
void main() {
	// Four places around it, as the cells would show otherwise
	vec2 near = vec2(${CELL / 2}., ${-CELL / 2}.);
	vec2 slope = (slopeAt(px + near.xx) + slopeAt(px + near.xy) + slopeAt(px + near.yx) + slopeAt(px + near.yy)) / 4.;
	slope /= length(slope) + ${HALF};
	vec2 bend = slope * ${BEND}.;
	vec3 color = vec3(at(px + bend * ${1 - SPLIT / 2}, vec2(0.)).r, at(px + bend, vec2(0.)).g, at(px + bend * ${1 + SPLIT / 2}, vec2(0.)).b);
	if (softened > 0.) {
		vec2 p = (px + bend) / size;
		color += texture2D(soft, vec2(p.x, 1. - p.y)).rgb;
	}
	// Slopes that face the light, at the upper left, catch a little of it
	gl_FragColor = vec4(color * (1. + dot(slope, vec2(.09, .12))) + max(dot(slope, vec2(.6, .8)) - .4, 0.) * .06, 1.);
}`

/** The part that is out of focus is this many times smaller, each way */
const SMALLER = 4
/** How much of a layer is taken from there: nothing up to the first blur (px), all from the second */
const SOFT_FROM = 1
const SOFT_ALL = 5
const softOf = ({ blur }: Layer) => {
	const at = Math.min(Math.max((blur - SOFT_FROM) / (SOFT_ALL - SOFT_FROM), 0), 1)
	return at * at * (3 - 2 * at)
}

/** Sharp enough for a moment, on large screens too */
const MOST_PIXELS = 2_200_000
/** A video that says nothing of a new frame for this long is sent anyway */
const OLD_MS = 120

function make() {
	const canvas = document.createElement("canvas")
	const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" })
	if (!gl) return null
	const programs = [FRAGMENT, SOFT].map(fragment => {
		const program = gl.createProgram()
		if (!program) return null
		for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
			const shader = gl.createShader(type)
			if (!shader) return null
			gl.shaderSource(shader, code)
			gl.compileShader(shader)
			gl.attachShader(program, shader)
		}
		gl.bindAttribLocation(program, 0, "at")
		gl.linkProgram(program)
		return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null
	})
	const [whole, soft] = programs
	if (!whole || !soft) return null
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
	gl.enableVertexAttribArray(0)
	gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
	const textures = ["first", "second", "third", "water", "soft"].map((name, unit) => {
		const texture = gl.createTexture()
		gl.activeTexture(gl.TEXTURE0 + unit)
		gl.bindTexture(gl.TEXTURE_2D, texture)
		for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]])
			gl.texParameteri(gl.TEXTURE_2D, name, value)
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
		for (const program of [whole, soft]) {
			gl.useProgram(program)
			gl.uniform1i(gl.getUniformLocation(program, name), unit)
		}
		return texture
	})
	const small = gl.createFramebuffer()
	gl.bindFramebuffer(gl.FRAMEBUFFER, small)
	gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[LAYERS + 1], 0)
	const placesIn = (program: WebGLProgram) => {
		const [size, spot, lean, shares, ratios, scales, blurs, cells, softened] = ["size", "spot", "lean", "shares", "ratios", "scales", "blurs", "cells", "softened"].map(name => gl.getUniformLocation(program, name))
		return { size, spot, lean, shares, ratios, scales, blurs, cells, softened }
	}
	const inWhole = placesIn(whole)
	const inSoft = placesIn(soft)
	/** Has a program draw, small or on the canvas */
	const paint = (program: WebGLProgram, to: WebGLFramebuffer | null, width: number, height: number) => {
		gl.useProgram(program)
		gl.bindFramebuffer(gl.FRAMEBUFFER, to)
		gl.viewport(0, 0, width, height)
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
	}
	// Browsers get a program ready only as it first draws, which would hold up the first wave
	paint(soft, small, 1, 1)
	paint(whole, null, 1, 1)

	const ratioOf = ({ source }: Layer) => (source instanceof HTMLVideoElement ? source.videoWidth / source.videoHeight : source.naturalWidth / source.naturalHeight)
	const send = (unit: number, { source }: Layer) => {
		gl.activeTexture(gl.TEXTURE0 + unit)
		// Never as RGB: Safari then converts each frame of a video by itself, up to ten times slower
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
	}
	/** What each of the textures has, and since when. A picture that is another by now has another `src` */
	const held: ({ source: Layer["source"]; src: string; at: number } | null)[] = Array(LAYERS).fill(null)
	/** Videos with a frame that was not sent yet */
	const fresh = new WeakSet<HTMLVideoElement>()
	const waits = new WeakSet<HTMLVideoElement>()
	/** Whether one was sent in this frame */
	let sent = false
	/** Sends a video only when it has a new frame: the screen is faster, and sending is most of the work */
	const sendVideo = (unit: number, layer: Layer) => {
		const video = layer.source as HTMLVideoElement
		const now = performance.now()
		// Not in browsers of before 2024
		const tells = "requestVideoFrameCallback" in HTMLVideoElement.prototype
		if (tells && !waits.has(video)) {
			waits.add(video)
			video.requestVideoFrameCallback(() => {
				waits.delete(video)
				fresh.add(video)
			})
		}
		// Two in one frame would take too long for it: the other waits for the next
		if (held[unit]?.source === video && now - held[unit].at < OLD_MS && (sent || (tells && !fresh.has(video)))) return
		sent = true
		send(unit, layer)
		fresh.delete(video)
		held[unit] = { source: video, src: "", at: now }
	}
	/** Pixels of its own that a layer has for each of the page's */
	const denseOf = ({ source }: Layer, width: number, height: number) =>
		source instanceof HTMLVideoElement ? Math.min(source.videoWidth / width, source.videoHeight / height) : 1

	return {
		canvas,
		/** False if it cannot be drawn: a picture from another site, or the browser took the canvas back */
		draw(width: number, height: number, place: Spot, all: Layer[], water: Water) {
			if (gl.isContextLost()) return false
			// More than that only for someone who clicks very fast, and then the least of them is hardly seen
			const layers = all.length > LAYERS ? [...all].sort((one, other) => other.share - one.share).slice(0, LAYERS) : all
			const sum = layers.reduce((sum, { share }) => sum + share, 0)
			// No sharper than the video is: more would only cost
			const own = Math.max(...layers.map(layer => denseOf(layer, width, height)), 1)
			const dense = Math.min(devicePixelRatio, own, Math.sqrt(MOST_PIXELS / (width * height)))
			const [w, h] = [Math.round(width * dense), Math.round(height * dense)]
			if (canvas.width !== w || canvas.height !== h) {
				canvas.width = w
				canvas.height = h
				gl.activeTexture(gl.TEXTURE0 + LAYERS + 1)
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, Math.ceil(w / SMALLER), Math.ceil(h / SMALLER), 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
			}
			const units = new Map<Layer, number>()
			try {
				sent = false
				// Each keeps its texture for as long as it is there
				for (const [unit, has] of held.entries()) if (has && !layers.some(({ source }) => source === has.source)) held[unit] = null
				const free = [...held.keys()].filter(unit => !held[unit])
				for (const layer of layers) {
					const own = held.findIndex(has => has?.source === layer.source)
					units.set(layer, own >= 0 ? own : free.shift()!)
				}
				// The one that has waited longest goes first
				for (const [layer, unit] of [...units].sort(([, one], [, other]) => (held[one]?.at ?? 0) - (held[other]?.at ?? 0))) {
					if (layer.source instanceof HTMLVideoElement) sendVideo(unit, layer)
					// A picture stays as it is, a video does not
					else if (held[unit]?.src !== layer.source.currentSrc) {
						send(unit, layer)
						held[unit] = { source: layer.source, src: layer.source.currentSrc, at: performance.now() }
					}
				}
			} catch {
				return false
			}
			gl.activeTexture(gl.TEXTURE0 + LAYERS)
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, water.columns, water.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, water.slopes)
			const softened = layers.some(layer => softOf(layer) > 0)
			const tell = (program: WebGLProgram, to: typeof inWhole, shareOf: (layer: Layer) => number) => {
				gl.useProgram(program)
				gl.uniform2f(to.size, width, height)
				gl.uniform4f(to.spot, place.left, place.top, place.width, place.height)
				gl.uniform2f(to.lean, place.lean.x, place.lean.y)
				for (const [where, of] of [[to.shares, shareOf], [to.ratios, ratioOf], [to.scales, ({ scale }: Layer) => scale], [to.blurs, ({ blur }: Layer) => blur]] as const) {
					// Of a texture that is not used only the share counts
					const values = Array(LAYERS).fill(of === ratioOf ? 1 : 0)
					for (const [layer, unit] of units) values[unit] = of(layer)
					gl.uniform3fv(where, values)
				}
			}
			if (softened) {
				tell(soft, inSoft, layer => (layer.share / sum) * softOf(layer))
				paint(soft, small, Math.ceil(w / SMALLER), Math.ceil(h / SMALLER))
			}
			tell(whole, inWhole, layer => (layer.share / sum) * (1 - softOf(layer)))
			gl.uniform2f(inWhole.cells, water.columns, water.rows)
			gl.uniform1f(inWhole.softened, softened ? 1 : 0)
			paint(whole, null, w, h)
			return true
		},
	}
}

let ripple: ReturnType<typeof make> | undefined

/** The page has one, for whoever needs it. Null where there is no WebGL */
export const getRipple = () => (ripple === undefined ? (ripple = make()) : ripple)
