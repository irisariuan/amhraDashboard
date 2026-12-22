// Time (ms) speeds are taken over, as single events vary in size and slow frames merge them
const SPAN = 60
// A swipe that rolls on loses its speed evenly: at least this much of it is
// left from event to event, and over this many events it has slowed to this.
// Fingers that come to a stop lose more and more
const ROLLS = 0.86
const EVENTS = 8
const SLOWED = 0.86

/**
 * Tells the swipes of two fingers on a touchpad apart. A swipe's momentum goes
 * on long after the fingers lift, and the next swipe often begins before it is
 * over: the speed has then sunk far below its peak, and climbs again.
 */
export class ScrollMomentum {
	private recent: { at: number; size: number }[]
	private lowest = Infinity
	private climbing = 0
	private falling = 0
	private speeds: number[] = []
	/** px/ms */
	speed = 0
	peak = 0

	/** From the event the swipe is counted from, and the way it goes (-1 or 1) */
	constructor(
		event: WheelEvent,
		size: number,
		private heading: number,
	) {
		this.recent = [{ at: event.timeStamp, size }]
	}

	/** Takes the next event in, and says whether it belongs to a new swipe */
	isNew(event: WheelEvent, size: number, way: number) {
		const { recent } = this
		recent.push({ at: event.timeStamp, size })
		while (recent.length > 2 && event.timeStamp - recent[0].at > SPAN) recent.shift()
		const span = event.timeStamp - recent[0].at
		// Two events close together say little: one may bring what a slow frame held up
		if (span < SPAN / 2) return false
		const speed = recent.slice(1).reduce((sum, one) => sum + one.size, 0) / span
		this.falling = speed < this.speed ? this.falling + 1 : 0
		this.speeds = [...this.speeds, speed].slice(-EVENTS - 1)
		this.speed = speed
		if (speed < this.lowest) {
			this.lowest = speed
			this.peak = Math.max(this.peak, speed)
			this.climbing = 0
		} else if (this.lowest < this.peak * 0.4) {
			// Sunk already: from here on a climb is the next swipe, however fast
			this.climbing = speed > this.lowest * 2.2 + 0.4 ? this.climbing + 1 : 0
		} else if (speed > this.peak) this.peak = this.lowest = speed
		return this.climbing >= 3 || (way !== this.heading && size >= 4)
	}

	/** Whether the fingers have most likely lifted: it slows down evenly */
	get coasting() {
		return this.falling >= 4 && this.speed < this.peak * 0.75
	}

	/** The same, but surer and so a bit later: fingers that only slow down are still on the touchpad */
	get lifted() {
		const { speeds } = this
		if (speeds.length <= EVENTS || this.speed > speeds[0] * SLOWED) return false
		return speeds.every((speed, i) => !i || (speed > speeds[i - 1] * ROLLS && speed < speeds[i - 1] * 1.04))
	}
}
