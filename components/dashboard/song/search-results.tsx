"use client"
import { useEffect, useId, useRef, useState, type RefObject } from "react"
import type { SearchHit } from "@/lib/api/types"
import { searchYoutubeMany } from "@/lib/api/videos"
import { useSlidePick } from "@/hooks/use-slide-pick"
import { useT } from "@/components/i18n/i18n-provider"
import { MENU_LINE, MenuPanel } from "@/components/ui/menu-panel"
import { cn } from "@/lib/utils"
import { VideoThumb } from "./video-card"

/** Quiet period after the last keystroke before a search is sent */
const DEBOUNCE_MS = 300
/** Below this, a query matches too much to be worth a request */
const MIN_QUERY_LENGTH = 2

const optionId = (list: string, index: number) => `${list}-${index}`

/**
 * A debounced live YouTube search for an input, with the dropdown's open and
 * highlighted state.
 * `enabled` false (say, the input holds a link) searches nothing and shows no
 * matches.
 */
export function useYoutubeSearch(
	query: string,
	enabled = true,
) {
	// Results remember the query they answer, so a stale one is never shown
	const [found, setFound] = useState<{ query: string; hits: SearchHit[] } | null>(null)
	const listId = useId()
	const [open, setOpen] = useState(false)
	const [highlighted, setHighlighted] = useState(0)

	const trimmed = query.trim()
	const canSearch = enabled && trimmed.length >= MIN_QUERY_LENGTH
	const hits = canSearch && found?.query === trimmed ? found.hits : []
	const searching = canSearch && found?.query !== trimmed

	useEffect(() => {
		if (!canSearch) return
		// Cancels both the timer and any request it already started, so only the
		// query the user actually stopped on is waited on
		const controller = new AbortController()
		const timer = setTimeout(async () => {
			const results = await searchYoutubeMany(trimmed, 5, controller.signal)
			if (controller.signal.aborted) return
			setFound({ query: trimmed, hits: results })
			setHighlighted(0)
			setOpen(results.length > 0)
		}, DEBOUNCE_MS)

		return () => {
			clearTimeout(timer)
			controller.abort()
		}
	}, [trimmed, canSearch])

	function onKeyDown(event: React.KeyboardEvent) {
		if (!open || !hits.length) return
		if (event.key === "ArrowDown") {
			event.preventDefault()
			setHighlighted(i => (i + 1) % hits.length)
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
	search: { open, hits, highlighted, setHighlighted, setOpen, listId },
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
	const [shown, setShown] = useState(hits)
	if (open && shown !== hits) setShown(hits)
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
			onPointerDown={event => {
				if (event.button === 0) sliding.slide(event)
			}}
		>
			{shown.map((hit, index) => (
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
		</MenuPanel>
	)
}
