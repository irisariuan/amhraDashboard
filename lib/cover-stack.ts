import { type MotionValue, animate, motionValue } from "framer-motion"

/** Seconds in which one cover goes over into the next, unless another is asked for on the way */
const FADE = 0.9
/** As fast as that ever is (1/s). On a slow device frames far apart make it seem faster, and the next change would begin with a jump */
const FASTEST = 2.2
/** One that is not all there is nearer, and out of focus (px) */
const NEARER = 0.1
const BLUR = 18

export interface StackLayer {
	box: HTMLElement
	video: HTMLVideoElement
	/** How much it is there, 0 to 1 */
	there: MotionValue<number>
	/** Told once nothing of it is left */
	gone?: () => void
}

/** How a layer looks while it is this much there */
const lookOf = (there: number) => ({ scale: 1 + (1 - there) * NEARER, blur: (1 - there) * BLUR })

/**
 * The moving covers that are shown over each other while one goes over into the next. Each has
 * a share of the picture that springs to all or nothing from wherever it is, so
 * a change of mind at any moment just turns it round. They stay in the order
 * they came in: it is the shares alone that say what is seen.
 */
export class CoverStack {
	private layers: StackLayer[] = []
	/** The one that is wanted */
	private top: StackLayer | null = null

	add(box: HTMLElement, video: HTMLVideoElement) {
		const layer: StackLayer = { box, video, there: motionValue(0) }
		this.layers.push(layer)
		this.draw()
		return layer
	}

	remove(layer: StackLayer) {
		layer.there.stop()
		this.layers = this.layers.filter(one => one !== layer)
		if (this.top === layer) {
			// None comes: what was still on its way out would be all there is
			this.top = null
			for (const { gone } of this.layers) gone?.()
		}
		this.draw()
	}

	show(top: StackLayer) {
		if (this.top === top) return
		this.top = top
		// The first one is just there
		if (!this.layers.some(one => one !== top && one.there.get() > 0)) {
			top.there.jump(1)
			return this.draw()
		}
		for (const layer of this.layers)
			animate(layer.there, layer === top ? 1 : 0, {
				type: "spring",
				visualDuration: FADE,
				bounce: 0,
				velocity: Math.min(Math.max(layer.there.getVelocity(), -FASTEST), FASTEST),
				restDelta: 2e-3,
				restSpeed: 1e-2,
				onUpdate: () => this.draw(),
				onComplete: () => layer !== this.top && layer.gone?.(),
			})
	}

	/** Has it go: at once if no other comes, else once it is covered */
	leave(layer: StackLayer, gone: () => void) {
		if (!this.top || this.top === layer || layer.there.get() <= 0) gone()
		else layer.gone = gone
	}

	/** What is seen of each just now; all shares make 1 */
	seen() {
		const all = this.layers.map(({ video, there }) => ({ video, there: Math.min(Math.max(there.get(), 0), 1) })).filter(({ there }) => there > 0)
		const sum = all.reduce((sum, { there }) => sum + there, 0)
		return all.map(({ video, there }) => ({ source: video, share: there / sum, ...lookOf(there) }))
	}

	private draw() {
		// Each covers those below it by its share of what is there up to it, which gives all of them theirs
		let below = 0
		for (const [at, { box, there }] of this.layers.entries()) {
			const now = Math.min(Math.max(there.get(), 0), 1)
			below += now
			const { scale, blur } = lookOf(now)
			// React may put them in another order
			box.style.zIndex = String(at - this.layers.length)
			box.style.opacity = String(now && now / below)
			box.style.transform = now < 1 ? `scale(${scale})` : ""
			box.style.filter = now < 1 ? `blur(${blur}px)` : ""
		}
	}
}
