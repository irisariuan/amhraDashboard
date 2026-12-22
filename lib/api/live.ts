/**
 * The page's one live connection to the bot (GET /api/stream): what is on
 * screen says which topics it wants, and hears each change as it happens.
 *
 * It is a bonus over polling, never needed: while it is down (an older bot, a
 * network that blocks it) `isLive` says so and the hooks ask every few
 * seconds, as they used to. One connection for the whole page, and none while
 * the tab is hidden, as browsers allow only six per site over HTTP/1.1.
 */

import { LOG_PART } from "./logs"

type Listener = (data: unknown) => void

/** The bot says something at least every 15 s; after this long it is gone. */
const SILENCE_MS = 40_000
/** Changing tabs for a moment keeps the connection. */
const HIDDEN_MS = 10_000
const RETRY_MIN_MS = 1_000
const RETRY_MAX_MS = 60_000

const topics = new Map<string, Set<Listener>>()
const watchers = new Set<() => void>()

let source: EventSource | null = null
/** The topics `source` was opened for. */
let asked = ""
/** Topics that have been heard on this connection. */
let live = new Set<string>()
let retryMs = RETRY_MIN_MS
let settle: ReturnType<typeof setTimeout> | null = null
let retry: ReturnType<typeof setTimeout> | null = null
let silence: ReturnType<typeof setTimeout> | null = null
let hidden: ReturnType<typeof setTimeout> | null = null

function tell() {
	for (const watcher of watchers) watcher()
}

function close() {
	source?.close()
	source = null
	asked = ""
	if (silence) clearTimeout(silence)
	if (retry) clearTimeout(retry)
	silence = retry = null
	if (live.size) {
		live = new Set()
		tell()
	}
}

function failed() {
	close()
	// Spread out, so pages do not all come back at once after a restart
	retry = setTimeout(connect, retryMs * (0.75 + Math.random() / 2))
	retryMs = Math.min(retryMs * 2, RETRY_MAX_MS)
}

function listen() {
	if (silence) clearTimeout(silence)
	silence = setTimeout(failed, SILENCE_MS)
}

function connect() {
	const wanted = [...topics.keys()].sort().join(",")
	if (source && wanted === asked) return
	close()
	if (!wanted || document.hidden) return
	asked = wanted
	const opened = new EventSource(`/api/stream?topics=${encodeURIComponent(wanted)}&lines=${LOG_PART}`)
	source = opened
	listen()
	opened.onmessage = event => {
		if (source !== opened) return
		listen()
		retryMs = RETRY_MIN_MS
		const { topic, data } = JSON.parse(event.data) as { topic: string; data: unknown }
		const listeners = topics.get(topic)
		if (!listeners) return
		for (const listener of listeners) listener(data)
		if (!live.has(topic)) {
			live = new Set(live).add(topic)
			tell()
		}
	}
	// Its own reconnecting gives up on an error answer and never slows down
	opened.onerror = () => {
		if (source === opened) failed()
	}
}

function onVisibility() {
	if (hidden) clearTimeout(hidden)
	hidden = null
	if (document.hidden) hidden = setTimeout(close, HIDDEN_MS)
	else if (!source) {
		retryMs = RETRY_MIN_MS
		connect()
	}
}

/** Moving between views swaps topics: one new connection, not one for each. */
function changed() {
	if (settle) clearTimeout(settle)
	settle = setTimeout(connect, 50)
}

/** Hears every message on a topic until the returned function is called. */
export function subscribeLive(topic: string, listener: Listener): () => void {
	if (!topics.size) document.addEventListener("visibilitychange", onVisibility)
	const listeners = topics.get(topic) ?? new Set()
	listeners.add(listener)
	topics.set(topic, listeners)
	if (listeners.size === 1) changed()
	return () => {
		listeners.delete(listener)
		if (listeners.size) return
		topics.delete(topic)
		if (!topics.size) {
			document.removeEventListener("visibilitychange", onVisibility)
			// Nothing would reopen what this closed once the page is shown again
			if (hidden) clearTimeout(hidden)
			hidden = null
		}
		changed()
	}
}

/** Whether a topic is being heard right now. */
export function isLive(topic: string) {
	return live.has(topic)
}

export function watchLive(watcher: () => void): () => void {
	watchers.add(watcher)
	return () => void watchers.delete(watcher)
}
