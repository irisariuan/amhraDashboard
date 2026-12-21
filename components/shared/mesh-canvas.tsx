"use client"
import { useEffect, useRef } from "react"
import { cn } from "@/lib/utils"

/*
  Amhra's grid mesh gradient. The colours are the points of the brand mesh
  (6 x 6, from the Amhra design file): every pixel is a blend of the four
  points around it, mixed in OKLab so neighbours meet without going grey.

  To make it flow, the points' colours travel around the grid in rings (the
  outer ring one way, the next ring the other way, the centre the first way
  again), and the grid lines sway a little. Each mesh starts at its own
  random point and pace. It is drawn small and stretched by the browser,
  which keeps it smooth and cheap; all meshes share one animation loop,
  which skips meshes that are off screen and stops when motion is reduced.
*/

// The brand mesh, row by row from the top
const GRID = [
	["#dd524b", "#dd524b", "#dc524b", "#dc524c", "#dc524b", "#dc514c"],
	["#9a4c89", "#9a508a", "#9b558a", "#e16932", "#eb7850", "#dc524c"],
	["#844ba0", "#8550a1", "#8556a1", "#d03c79", "#d36f61", "#dc524b"],
	["#010af4", "#4754e5", "#4a5ee6", "#675ac2", "#8c569a", "#dc524c"],
	["#c8fa8c", "#96f1dc", "#5a95e8", "#6383d8", "#756fc7", "#a14aa2"],
	["#ede863", "#aed497", "#68bdea", "#66a2e8", "#6784e6", "#7747e5"],
]
// Where the grid lines sit (0 to 1), as in the design
const XS = [0, 0.103, 0.333, 0.476, 0.648, 1]
const YS = [0, 0.284, 0.381, 0.666, 0.865, 1]
const N = 6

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

const LAB = GRID.map((row) => row.map(hexToLab))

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
const RINGS = [ring(0), ring(1), ring(2)]
// Points a second each ring travels; alternate rings flow the other way
const RING_SPEED = [0.55, -0.4, 0.3]

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
// Catmull-Rom: a smooth curve through each point, so cells meet without a crease
function cr(p0: number, p1: number, p2: number, p3: number, t: number) {
	const t2 = t * t
	return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t2 * t)
}
const crLab = (a: Lab, b: Lab, c: Lab, d: Lab, t: number): Lab => [
	cr(a[0], b[0], c[0], d[0], t),
	cr(a[1], b[1], c[1], d[1], t),
	cr(a[2], b[2], c[2], d[2], t),
]
const mix = (a: Lab, b: Lab, t: number): Lab => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

// Drawn this small, then stretched smooth by the browser
const W = 36
const H = 24

interface Mesh {
	canvas: HTMLCanvasElement
	ctx: CanvasRenderingContext2D
	image: ImageData
	seed: number
	speed: number
	visible: boolean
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
	// The inner grid lines sway a little
	const xs = XS.map((x, i) => (i === 0 || i === N - 1 ? x : x + Math.sin(t * 0.35 + i * 1.7) * 0.05))
	const ys = YS.map((y, i) => (i === 0 || i === N - 1 ? y : y + Math.cos(t * 0.3 + i * 2.3) * 0.04))

	const data = mesh.image.data
	let col = 0
	for (let py = 0; py < H; py++) {
		const v = py / (H - 1)
		let r = 0
		while (r < N - 2 && v > ys[r + 1]) r++
		const ty = (v - ys[r]) / (ys[r + 1] - ys[r] || 1)
		for (let px = 0; px < W; px++) {
			const u = px / (W - 1)
			col = 0
			while (col < N - 2 && u > xs[col + 1]) col++
			const tx = (u - xs[col]) / (xs[col + 1] - xs[col] || 1)
			const c0 = Math.max(col - 1, 0)
			const c3 = Math.min(col + 2, N - 1)
			const row = (i: number) => {
				const g = now[Math.min(Math.max(i, 0), N - 1)]
				return crLab(g[c0], g[col], g[col + 1], g[c3], tx)
			}
			const [R, G, B] = labToRgb(crLab(row(r - 1), row(r), row(r + 1), row(r + 2), ty))
			const o = (py * W + px) * 4
			data[o] = R
			data[o + 1] = G
			data[o + 2] = B
			data[o + 3] = 255
		}
	}
	mesh.ctx.putImageData(mesh.image, 0, 0)
}

// One loop for every mesh on the page, about 30 frames a second
const meshes = new Set<Mesh>()
let frame = 0
let last = 0
function loop(now: number) {
	frame = requestAnimationFrame(loop)
	if (now - last < 33) return
	last = now
	for (const mesh of meshes) if (mesh.visible) draw(mesh, now / 1000)
}
function reduced() {
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/** Fills its (positioned) parent with the flowing brand mesh */
export function MeshCanvas({ className }: { className?: string }) {
	const ref = useRef<HTMLCanvasElement>(null)
	useEffect(() => {
		const canvas = ref.current
		const ctx = canvas?.getContext("2d")
		if (!canvas || !ctx) return
		const mesh: Mesh = {
			canvas,
			ctx,
			image: ctx.createImageData(W, H),
			seed: Math.random() * 1000,
			speed: 0.8 + Math.random() * 0.5,
			visible: true,
		}
		draw(mesh, performance.now() / 1000)
		if (reduced()) return
		const seen = new IntersectionObserver(([entry]) => {
			mesh.visible = entry.isIntersecting
		})
		seen.observe(canvas)
		meshes.add(mesh)
		if (!frame) frame = requestAnimationFrame(loop)
		return () => {
			seen.disconnect()
			meshes.delete(mesh)
			if (meshes.size === 0) {
				cancelAnimationFrame(frame)
				frame = 0
			}
		}
	}, [])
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
