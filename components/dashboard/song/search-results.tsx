"use client"
import { useEffect, useId, useRef, useState, type RefObject } from "react"
import type { SearchHit } from "@/lib/api/types"
import { searchYoutubeMany } from "@/lib/api/videos"
import { useSlidePick } from "@/hooks/use-slide-pick"
import { useT } from "@/components/i18n/i18n-provider"
import { MENU_LINE, MenuPanel } from "@/components/ui/menu-panel"
import { cn } from "@/lib/utils"
import { Spinner } from "@/components/shared/spinner"
import { VideoThumb } from "./video-card"

/** Quiet period after the last keystroke before a search is sent */
const DEBOUNCE_MS = 300
/** Below this, a query matches too much to be worth a request */
const MIN_QUERY_LENGTH = 2
/** Matches asked for at first, enough for the list to scroll, and each time its end comes near */
const FIRST = 10
const MORE = 20

const optionId = (list: string, index: number) => `${list}-${index}`

/**
 * A debounced live YouTube search for an input, with the dropdown's open and
 * highlighted state. `loadMore` adds further matches at the end.
 * `enabled` false (say, the input holds a link) searches nothing and shows no
 * matches.
 */
export function useYoutubeSearch(
	query: string,
	enabled = true,
) {
	// Results remember the query they answer, so a stale one is never shown
	const [found, setFound] = useState<{ query: string; hits: SearchHit[]; next: number | null } | null>(null)
	// The further matches that are being loaded, or did not come
	const [asked, setAsked] = useState<{ query: string; failed: boolean } | null>(null)
	const asking = useRef<AbortController>(undefined)
	const listId = useId()
	const [open, setOpen] = useState(false)
	const [highlighted, setHighlighted] = useState(0)

	const trimmed = query.trim()
	const canSearch = enabled && trimmed.length >= MIN_QUERY_LENGTH
	const hits = canSearch && found?.query === trimmed ? found.hits : []
	const searching = canSearch && found?.query !== trimmed
	const next = hits.length > 0 ? (found?.next ?? null) : null
	const more = next === null ? "none" : asked?.query !== trimmed ? "idle" : asked.failed ? "failed" : "loading"

	useEffect(() => {
		if (!canSearch) return
		// Cancels both the timer and any request it already started, so only the
		// query the user actually stopped on is waited on
		const controller = new AbortController()
		const timer = setTimeout(async () => {
			const got = await searchYoutubeMany(trimmed, { limit: FIRST, signal: controller.signal })
			if (controller.signal.aborted) return
			setFound({ query: trimmed, hits: got?.hits ?? [], next: got?.next ?? null })
			setHighlighted(0)
			setOpen(Boolean(got?.hits.length))
		}, DEBOUNCE_MS)

		return () => {
			clearTimeout(timer)
			controller.abort()
			// What is still loading was for these words
			asking.current?.abort()
			asking.current = undefined
			setAsked(null)
		}
	}, [trimmed, canSearch])

	async function loadMore() {
		if (next === null || asking.current) return
		const { signal } = (asking.current = new AbortController())
		setAsked({ query: trimmed, failed: false })
		const got = await searchYoutubeMany(trimmed, { from: next, limit: MORE, signal })
		if (signal.aborted) return
		asking.current = undefined
		setAsked(got ? null : { query: trimmed, failed: true })
		if (!got) return
		setFound(now => {
			if (now?.query !== trimmed) return now
			// The bot may have searched anew in between, and found some in another order
			const there = new Set(now.hits.map(hit => hit.url))
			return { ...now, hits: [...now.hits, ...got.hits.filter(hit => !there.has(hit.url))], next: got.next }
		})
	}

	function onKeyDown(event: React.KeyboardEvent) {
		if (!open || !hits.length) return
		if (event.key === "ArrowDown") {
			event.preventDefault()
			// More come after the last one, so the keys do not go around to the first yet
			if (highlighted === hits.length - 1 && next !== null) loadMore()
			else setHighlighted(i => (i + 1) % hits.length)
		} else if (event.key === "ArrowUp") {
			event.preventDefault()
			setHighlighted(i => (i - 1 + hits.length) % hits.length)
		} else if (event.key === "Escape") {
			// Only the list goes, not what was typed
			event.preventDefault()
			setOpen(false)
		}
	}

	return {
		hits,
		searching,
		more,
		loadMore,
		listId,
		/** For the field: the match the keys are on */
		activeId: open && hits.length > 0 ? optionId(listId, highlighted) : undefined,
		open: open && hits.length > 0,
		/** The match Enter should take: the highlighted one, else the top one */
		chosen: hits[highlighted] ?? hits[0],
		highlighted,
		setHighlighted,
		setOpen,
		onKeyDown,
		/** Forget the matches, after one was added */
		clear: () => setFound(null),
	}
}

/** The live search dropdown under `anchor`; place it inside `containerRef`. */
export function SearchResults({
	anchor,
	search: { open, hits, more, loadMore, highlighted, setHighlighted, setOpen, listId },
	disabled,
	onPick,
}: {
	anchor: RefObject<HTMLElement | null>
	search: ReturnType<typeof useYoutubeSearch>
	disabled?: boolean
	onPick: (hit: SearchHit) => void
}) {
	const t = useT()
	const list = useRef<HTMLDivElement>(null)
	// Kept while it closes, as they are gone at once
	const [shown, setShown] = useState({ hits, more })
	if (open && (shown.hits !== hits || shown.more !== more)) setShown({ hits, more })
	const pick = (url: string) => {
		const hit = hits.find(one => one.url === url)
		if (hit && !disabled) onPick(hit)
	}
	const sliding = useSlidePick({
		list,
		setActive: url => setHighlighted(now => (url === null ? now : hits.findIndex(hit => hit.url === url))),
		pick,
	})
	return (
		<MenuPanel
			open={open}
			anchor={anchor}
			panel={list}
			onClose={() => setOpen(false)}
			slidingRef={sliding.slidingRef}
			activeId={optionId(listId, highlighted)}
			wide="same"
			id={listId}
			role="listbox"
			aria-label={t("player.searchResults")}
			aria-busy={more === "loading"}
			// Once it failed, only when asked to
			onNearEnd={() => more === "idle" && loadMore()}
			onPointerDown={event => {
				if (event.button === 0) sliding.slide(event)
			}}
		>
			{shown.hits.map((hit, index) => (
				<div
					key={hit.url}
					id={optionId(listId, index)}
					role="option"
					data-value={hit.url}
					aria-selected={index === highlighted}
					aria-disabled={disabled || undefined}
					data-highlighted={index === highlighted || undefined}
					onPointerMove={event => event.pointerType === "mouse" && index !== highlighted && setHighlighted(index)}
					onClick={() => !sliding.justSlid() && pick(hit.url)}
					className={cn(MENU_LINE, "min-w-0 gap-3 px-2 py-1.5")}
				>
					<VideoThumb src={hit.thumbnail} duration={hit.durationInSec} />
					<span className="min-w-0 flex-1 overflow-hidden">
						<span className="block truncate text-sm text-zinc-100">{hit.title}</span>
						{hit.channel && <span className="block truncate text-xs text-zinc-500">{hit.channel}</span>}
					</span>
				</div>
			))}
			{/* Here all along while there is more, so that the list does not jump */}
			{shown.more !== "none" && (
				<div role="presentation" className="relative z-10 flex h-10 items-center justify-center text-xs text-zinc-500">
					{shown.more === "loading" && (
						<>
							<Spinner decorative className="h-5 w-5 lg:h-5 lg:w-5" />
							<span className="sr-only">{t("common.loading")}</span>
						</>
					)}
					{shown.more === "failed" && (
						<button
							type="button"
							tabIndex={-1}
							onPointerDown={event => event.stopPropagation()}
							onClick={loadMore}
							className="h-full w-full rounded-lg transition-colors hover:text-ink"
						>
							{t("table.loadFailed")}
						</button>
					)}
				</div>
			)}
		</MenuPanel>
	)
}
