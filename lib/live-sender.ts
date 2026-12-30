/** Between two values (ms): often enough to hear no steps, as the bot's sound glides from one to the next */
const APART = 80

/**
 * Sends the values a slider passes while it is held. One at a time, always the
 * newest, so a slow connection only makes them fewer and never puts an older
 * one last. After one that failed it sends no more until `settle`, which is for
 * when the slider is let go: nothing more goes out, and none is under way.
 */
export function liveSender() {
	let next: (() => Promise<boolean>) | null = null
	let running = false
	let stopped = false
	let underway: Promise<unknown> = Promise.resolve()

	async function run() {
		running = true
		while (next) {
			const sent = next().catch(() => false)
			next = null
			underway = sent
			const apart = new Promise(done => setTimeout(done, APART))
			if (!(await sent)) {
				stopped = true
				next = null
			}
			await apart
		}
		running = false
	}

	return {
		push(send: () => Promise<boolean>) {
			if (stopped) return
			next = send
			if (!running) void run()
		},
		async settle() {
			next = null
			await underway
			stopped = false
		},
	}
}
