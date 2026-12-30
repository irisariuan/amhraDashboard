/** Where YouTube keeps the pictures of its videos, and those of music and channels */
const HOST = /^(i\d?|img)\.(ytimg|youtube)\.com$|^(yt\d|lh\d)\.(ggpht|googleusercontent)\.com$/

/** The address of a video's picture, if it is one of YouTube's. No other is fetched for a page */
export function videoPicture(src: string) {
	const url = URL.canParse(src) ? new URL(src) : null
	return url?.protocol === "https:" && !url.port && !url.username && !url.password && HOST.test(url.hostname) ? url.href : null
}
