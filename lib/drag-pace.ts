// The speed is how far the pointer got within so long (ms)
const WINDOW = 100
// Slower than this (px a second) is slow, and from slow back to normal takes this much
const SLOW = 80
const NORMAL = 160
// Every drag ends slowly. Only one that stays slow for so long (ms) and then still goes on this far (px) is meant to be
const STAYS = 250
const GOES_ON = 3
// After a rest it has been slow for long already, but this long (ms) shows how fast it goes on
const SETTLES = 80
// One move this far (px) is never slow
const LEAP = 8

/**
 * Tells a normal drag, which lands on the steps that a slider shows, from a
 * slow one, which may stop between them. It begins as a normal one. Slowing
 * down to stop somewhere does not make it slow. With `once`, one that was ever
 * faster than slow stays normal, as a scroll runs out slowly by itself.
 */
export class DragPace {
	private seen: { x: number; y: number; time: number }[] = []
	private slowSince = 0
	private from: { x: number; y: number } | null = null
	private free = false
	private fixed = false

	constructor(private once = false) {}

	/** Whether it stops only at the steps that are shown */
	get snaps() {
		return !this.free
	}

	press(x: number, y: number, time: number) {
		this.seen = [{ x, y, time }]
		this.slowSince = time
		this.from = null
		this.free = this.fixed = false
	}

	move(x: number, y: number, time: number) {
		const last = this.seen.at(-1)
		if (!last) return this.press(x, y, time)
		if (x === last.x && y === last.y) return
		if (time - last.time > WINDOW) {
			this.slowSince = Math.max(this.slowSince, time - STAYS + SETTLES)
			this.from = last
		}
		this.seen.push({ x, y, time })
		// The last one from before the window is where it was when that began
		while (this.seen.length > 2 && this.seen[1].time <= time - WINDOW) this.seen.shift()
		const way = (to: { x: number; y: number }) => Math.hypot(x - to.x, y - to.y)
		const speed = (way(this.seen[0]) / WINDOW) * 1000
		if (way(last) >= LEAP || speed > (this.free ? NORMAL : SLOW)) {
			this.slowSince = time
			this.from = null
			this.free = false
			this.fixed = this.once
			return
		}
		if (this.free || this.fixed || time - this.slowSince < STAYS) return
		this.from ??= { x, y }
		this.free = way(this.from) >= GOES_ON
	}
}
