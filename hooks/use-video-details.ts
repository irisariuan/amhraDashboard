"use client"
import { useEffect, useEffectEvent, useRef, useState } from "react"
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

/** The same for several at once, by URL, each as soon as it is there; one that can't be looked up is left out. */
export function useVideosDetails(urls: readonly string[]) {
	const { cache, mutate } = useSWRConfig()
	const [found, setFound] = useState<ReadonlyMap<string, YoutubeVideoData>>(new Map())
	const asked = useRef(new Set<string>())
	const wanted = urls.join(" ")
	const ask = useEffectEvent((url: string) => {
		if (asked.current.has(url)) return
		asked.current.add(url)
		const take = (details: YoutubeVideoData | undefined) => {
			if (!details?.title) return
			setFound(all => new Map(all).set(url, details))
		}
		const known = cache.get(unstable_serialize(["video", url]))?.data as YoutubeVideoData | undefined
		if (known) return take(known)
		getVideoDetails(url).then(
			details => {
				take(details)
				if (details?.title) void mutate(["video", url], details, { revalidate: false })
			},
			// Asked again the next time the list changes
			() => asked.current.delete(url),
		)
	})
	useEffect(() => {
		for (const url of wanted.split(" ")) if (url) ask(url)
	}, [wanted])
	return found
}
