"use client"
import { useEffect, useRef } from "react"
import { cn } from "@/lib/utils"

/*
  Amhra's grid mesh gradient. The colours are sixteen key points of the
  brand mesh (a 4 x 4 grid, from the Amhra design file), mixed in OKLab so
  neighbours meet without going grey.

  To make it flow, the outer ring of colours travels around the edge one way
  and the middle four the other way, and the whole surface swirls a little.
  Colours blend along smooth Catmull-Rom curves, so no lines show. Each mesh starts at its own
  random point and pace. It is drawn small and stretched by the browser,
  which keeps it smooth and cheap; all meshes share one animation loop,
  which skips meshes that are off screen and stops when motion is reduced.

  Near the cursor, or a finger that is down, the colours are brighter and
  more vivid, the closer the more.

  The light theme has sixteen colours of its own, and a change of theme
  blends from one set to the other.
*/

// Sixteen key colours picked from the brand mesh, row by row from the top
const GRID = [
	["#dd524b", "#9b558a", "#e16932", "#dc524b"],
	["#844ba0", "#4754e5", "#d03c79", "#d36f61"],
	["#3b44e8", "#5a95e8", "#675ac2", "#a14aa2"],
	["#ede863", "#96f1dc", "#68bdea", "#7747e5"],
]
// The same places in the light theme: brighter, like a morning sky
const LIGHT_GRID = [
	["#ff7a9c", "#ffa36b", "#ff8f7a", "#f871b5"],
	["#b07bff", "#5aa8ff", "#ff86c0", "#ffb457"],
	["#6d8bff", "#4cc9f0", "#9a8cff", "#f58ad6"],
	["#4fd6b8", "#7be0c0", "#58bdf5", "#a77bf7"],
]
const N = 4

type Lab = [number, number, number]

function hexToLab(hex: string): Lab {
	const n = parseInt(hex.slice(1), 16)
	const lin = (c: number) => {
		const v = c / 255
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
	}
	const r = lin((n >> 16) & 255)
	const g = lin((n >> 8) & 255)
	const b = lin(n & 255)
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	]
}

function labToRgb([L, A, B]: Lab): [number, number, number] {
	const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
	const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
	const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
	const out = [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	].map((v) => {
		const c = Math.min(1, Math.max(0, v))
		return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))
	})
	return out as [number, number, number]
}

const DARK = GRID.map((row) => row.map(hexToLab))
const LIGHT = LIGHT_GRID.map((row) => row.map(hexToLab))
// The colours in use, and how far they are from the dark (0) to the light set (1)
let LAB = DARK
let tone = 0
const wanted = () => (document.documentElement.classList.contains("light") ? 1 : 0)

function setTone(to: number) {
	if (to === tone) return
	tone = to
	LAB = to === 0 ? DARK : to === 1 ? LIGHT : DARK.map((row, r) => row.map((c, i) => mix(c, LIGHT[r][i], to)))
}

// The rings of grid points, each listed going round clockwise
function ring(k: number): [number, number][] {
	const lo = k
	const hi = N - 1 - k
	const out: [number, number][] = []
	for (let c = lo; c < hi; c++) out.push([lo, c])
	for (let r = lo; r < hi; r++) out.push([r, hi])
	for (let c = hi; c > lo; c--) out.push([hi, c])
	for (let r = hi; r > lo; r--) out.push([r, lo])
	return out
}
const RINGS = [ring(0), ring(1)]
// Points a second each ring travels; alternate rings flow the other way
const RING_SPEED = [0.45, -0.6]

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
// Catmull-Rom weights: the surface passes through every colour, and with
// evenly spaced points the cells meet smoothly, with no line between them
function weights(f: number): [number, number, number, number] {
	const f2 = f * f
	const f3 = f2 * f
	return [(-f3 + 2 * f2 - f) / 2, (3 * f3 - 5 * f2 + 2) / 2, (-3 * f3 + 4 * f2 + f) / 2, (f3 - f2) / 2]
}
const CHROMA = 1.15
const clampIdx = (i: number) => Math.min(Math.max(i, 0), N - 1)
const mix = (a: Lab, b: Lab, t: number): Lab => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

// Drawn this small, then stretched smooth by the browser. A small element
// shows few of these pixels, so its canvas has fewer still
const W = 36
const H = 24
const LEAST = 5

// The mesh has a fixed size on screen (in CSS pixels). A smaller element
// shows a slice of it, so a switch or a slider gets a calm patch of a few
// colours instead of the whole mesh squeezed in; a bigger one scales it up.
const MESH_W = 300
const MESH_H = 200

// How far (CSS px) the cursor lights the colours up
const REACH = 190
// What it adds right under it, in the dark and the light theme: to the lightness, and to the colour (a share)
const BRIGHTER = [0.13, 0.05]
const VIVIDER = [0.45, 0.6]
/** Where the light is, a little behind the cursor, and how strong (0 to 1) */
const glow = { x: 0, y: 0, power: 0 }
const cursor = { x: 0, y: 0, on: false }

function followCursor() {
	const at = (event: PointerEvent) => {
		// It comes up where the cursor is, not from where it was last
		if (glow.power < 0.02) Object.assign(glow, { x: event.clientX, y: event.clientY })
		Object.assign(cursor, { x: event.clientX, y: event.clientY, on: true })
	}
	const off = (event: PointerEvent) => {
		if (event.pointerType !== "mouse") cursor.on = false
	}
	const left = () => (cursor.on = false)
	const passive = { passive: true, capture: true }
	window.addEventListener("pointermove", at, passive)
	window.addEventListener("pointerdown", at, passive)
	window.addEventListener("pointerup", off, passive)
	window.addEventListener("pointercancel", off, passive)
	document.documentElement.addEventListener("pointerleave", left)
	return () => {
		window.removeEventListener("pointermove", at, passive)
		window.removeEventListener("pointerdown", at, passive)
		window.removeEventListener("pointerup", off, passive)
		window.removeEventListener("pointercancel", off, passive)
		document.documentElement.removeEventListener("pointerleave", left)
		glow.power = 0
		cursor.on = false
	}
}

interface Mesh {
	canvas: HTMLCanvasElement
	ctx: CanvasRenderingContext2D
	image: ImageData
	seed: number
	speed: number
	visible: boolean
	/** The slice of the mesh this element shows, 0 to 1 */
	view: { x: number; y: number; w: number; h: number }
	/** Where in the mesh the slice sits, picked at random once */
	spot: { x: number; y: number }
}

function fit(mesh: Mesh, width: number, height: number) {
	if (!width || !height) return
	const scale = Math.max(1, width / MESH_W, height / MESH_H)
	const w = width / (MESH_W * scale)
	const h = height / (MESH_H * scale)
	mesh.view = { x: mesh.spot.x * (1 - w), y: mesh.spot.y * (1 - h), w, h }
	const across = Math.max(Math.ceil(W * w), LEAST)
	const down = Math.max(Math.ceil(H * h), LEAST)
	if (across === mesh.image.width && down === mesh.image.height) return
	mesh.image = mesh.ctx.createImageData(across, down)
	// This empties the canvas, so it is drawn again right away
	mesh.canvas.width = across
	mesh.canvas.height = down
	draw(mesh, performance.now() / 1000)
}

function draw(mesh: Mesh, time: number) {
	const t = time * mesh.speed + mesh.seed
	// Colours of the points right now: each ring shifted along itself
	const now: Lab[][] = LAB.map((row) => row.slice())
	RINGS.forEach((points, k) => {
		const shift = t * RING_SPEED[k]
		const len = points.length
		points.forEach(([r, c], i) => {
			const pos = (((i - shift) % len) + len) % len
			const from = points[Math.floor(pos) % len]
			const to = points[(Math.floor(pos) + 1) % len]
			now[r][c] = mix(LAB[from[0]][from[1]], LAB[to[0]][to[1]], pos - Math.floor(pos))
		})
	})
	const { data, width, height } = mesh.image
	const view = mesh.view
	// The cursor in here, unless it is too far off to matter
	const box = glow.power > 0.01 ? mesh.canvas.getBoundingClientRect() : null
	const lit =
		!!box &&
		Math.hypot(Math.max(box.left - glow.x, glow.x - box.right, 0), Math.max(box.top - glow.y, glow.y - box.bottom, 0)) < REACH
	const brighter = lerp(BRIGHTER[0], BRIGHTER[1], tone) * glow.power
	const vivider = lerp(VIVIDER[0], VIVIDER[1], tone) * glow.power
	for (let py = 0; py < height; py++) {
		const v0 = view.y + (py / (height - 1)) * view.h
		for (let px = 0; px < width; px++) {
			const u0 = view.x + (px / (width - 1)) * view.w
			// A gentle, smooth wobble of the whole surface so the colours drift
			const u = Math.min(1, Math.max(0, u0 + Math.sin(v0 * 5 + t * 0.35) * 0.09 + Math.sin(v0 * 9 - t * 0.5) * 0.03))
			const v = Math.min(1, Math.max(0, v0 + Math.sin(u0 * 5.5 + t * 0.3 + 1.3) * 0.09 + Math.sin(u0 * 8 + t * 0.45) * 0.03))
			const gx = u * (N - 1)
			const gy = v * (N - 1)
			const ix = Math.min(Math.floor(gx), N - 2)
			const iy = Math.min(Math.floor(gy), N - 2)
			const wx = weights(gx - ix)
			const wy = weights(gy - iy)
			let L = 0
			let A = 0
			let B = 0
			for (let j = 0; j < 4; j++) {
				const row = now[clampIdx(iy - 1 + j)]
				for (let i = 0; i < 4; i++) {
					const w = wy[j] * wx[i]
					const c = row[clampIdx(ix - 1 + i)]
					L += c[0] * w
					A += c[1] * w
					B += c[2] * w
				}
			}
			// A touch more colour, so the blends stay lively
			let chroma = CHROMA
			if (lit) {
				const far = Math.hypot(box.left + (px / (width - 1)) * box.width - glow.x, box.top + (py / (height - 1)) * box.height - glow.y)
				const near = Math.max(1 - far / REACH, 0) ** 1.6
				L += brighter * near
				chroma *= 1 + vivider * near
			}
			const [R, G, Bl] = labToRgb([L, A * chroma, B * chroma])
			const o = (py * width + px) * 4
			data[o] = R
			data[o + 1] = G
			data[o + 2] = Bl
			data[o + 3] = 255
		}
	}
	mesh.ctx.putImageData(mesh.image, 0, 0)
}

// One loop for every mesh on the page, about 30 frames a second, that stops
// drawing this long (ms) into a frame
const BUDGET = 7
const meshes = new Set<Mesh>()
let frame = 0
let last = 0
let unfollow: (() => void) | undefined
function loop(now: number) {
	frame = requestAnimationFrame(loop)
	if (now - last < 33) return
	last = now
	glow.x += (cursor.x - glow.x) * 0.4
	glow.y += (cursor.y - glow.y) * 0.4
	glow.power += ((cursor.on ? 1 : 0) - glow.power) * 0.2
	const way = wanted() - tone
	setTone(Math.abs(way) < 0.02 ? wanted() : tone + way * 0.18)
	// With more of them than there is time for, the ones that waited longest go
	// first next time: they take turns rather than slow the page down
	const start = performance.now()
	for (const mesh of [...meshes]) {
		if (!mesh.visible) continue
		draw(mesh, now / 1000)
		meshes.delete(mesh)
		meshes.add(mesh)
		if (performance.now() - start > BUDGET) break
	}
}
function reduced() {
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/**
 * Fills its (positioned) parent with the flowing brand mesh. Meshes with the
 * same `seed` (0 to 1) flow alike; `row` (0 to 1) is how far down in it one sits.
 */
export function MeshCanvas({ className, seed, row }: { className?: string; seed?: number; row?: number }) {
	const ref = useRef<HTMLCanvasElement>(null)
	useEffect(() => {
		const canvas = ref.current
		const ctx = canvas?.getContext("2d")
		if (!canvas || !ctx) return
		const mesh: Mesh = {
			canvas,
			ctx,
			image: ctx.createImageData(W, H),
			seed: (seed ?? Math.random()) * 1000,
			speed: seed === undefined ? 0.8 + Math.random() * 0.5 : 1,
			visible: true,
			view: { x: 0, y: 0, w: 1, h: 1 },
			spot: { x: seed ?? Math.random(), y: row ?? seed ?? Math.random() },
		}
		// With other meshes about, the loop below may be half way through a change
		if (meshes.size === 0) setTone(wanted())
		fit(mesh, canvas.clientWidth, canvas.clientHeight)
		draw(mesh, performance.now() / 1000)
		const still = reduced()
		const sized = new ResizeObserver(([entry]) => {
			fit(mesh, entry.contentRect.width, entry.contentRect.height)
			if (still) draw(mesh, performance.now() / 1000)
		})
		sized.observe(canvas)
		if (still) {
			const theme = new MutationObserver(() => {
				setTone(wanted())
				draw(mesh, performance.now() / 1000)
			})
			theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
			return () => {
				sized.disconnect()
				theme.disconnect()
			}
		}
		const seen = new IntersectionObserver(([entry]) => {
			mesh.visible = entry.isIntersecting
		})
		seen.observe(canvas)
		meshes.add(mesh)
		unfollow ??= followCursor()
		if (!frame) frame = requestAnimationFrame(loop)
		const stop = () => {
			sized.disconnect()
			seen.disconnect()
			meshes.delete(mesh)
			if (meshes.size === 0) {
				cancelAnimationFrame(frame)
				frame = 0
				unfollow?.()
				unfollow = undefined
			}
		}
		// At the end of loading (loading-end.ts) the colours flow on until they have left
		return () => void requestAnimationFrame(() => (canvas.closest("[data-loading-end]") ? setTimeout(stop, 900) : stop()))
	}, [seed, row])
	return (
		<canvas
			ref={ref}
			width={W}
			height={H}
			aria-hidden
			className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
		/>
	)
}
