"use client"
import useSWR, { unstable_serialize, useSWRConfig } from "swr"
import type { YoutubeVideoData } from "@/lib/api/types"
import { getVideoDetails } from "@/lib/api/videos"

/** Video metadata for a YouTube URL, SWR-keyed by the URL itself. */
export function useVideoDetails(url: string) {
	const { data, isLoading, error } = useSWR(url ? ["video", url] : null, () =>
		getVideoDetails(url),
	)
	return { data, isLoading, error }
}

/** The same for several at once, by URL; one that can't be looked up is left out. */
export function useVideosDetails(urls: readonly string[]) {
	const { cache, mutate } = useSWRConfig()
	const { data } = useSWR(
		urls.length ? ["videos", ...urls] : null,
		async () => {
			const found = new Map<string, YoutubeVideoData>()
			await Promise.all(
				urls.map(async url => {
					const known = cache.get(unstable_serialize(["video", url]))?.data as YoutubeVideoData | undefined
					const details = known ?? (await getVideoDetails(url).catch(() => undefined))
					if (!details?.title) return
					found.set(url, details)
					if (!known) void mutate(["video", url], details, { revalidate: false })
				}),
			)
			return found
		},
		// Names stay while another song is looked up
		{ keepPreviousData: true, revalidateOnFocus: false },
	)
	return data ?? NONE
}
const NONE: ReadonlyMap<string, YoutubeVideoData> = new Map()
