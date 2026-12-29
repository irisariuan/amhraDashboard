/** Reading the playlists Apple keeps an album's moving cover in (app/api/cover/moving). */

/** Sharp enough behind the player's text, at about 7 MB for a cover's 20 seconds */
const MAX_BITS = 3_000_000

/** An address in a playlist, if it is on the same host as the playlist */
function beside(address: string, playlist: string) {
	const url = new URL(address, playlist)
	return url.protocol === "https:" && url.host === new URL(playlist).host ? url.href : null
}

/** The playlist of the best version every browser can play (H.264) that is not too large */
export function pickVideo(master: string, playlist: string): string | null {
	const lines = master.split(/\r?\n/)
	const versions = lines.flatMap((line, index) => {
		if (!line.startsWith("#EXT-X-STREAM-INF:") || !/CODECS="avc1/.test(line)) return []
		const bits = Number(/[:,]AVERAGE-BANDWIDTH=(\d+)/.exec(line)?.[1] ?? /[:,]BANDWIDTH=(\d+)/.exec(line)?.[1])
		const address = lines[index + 1]
		return bits && address && !address.startsWith("#") ? [{ bits, address }] : []
	})
	versions.sort((a, b) => a.bits - b.bits)
	const best = versions.findLast(({ bits }) => bits <= MAX_BITS) ?? versions[0]
	return best ? beside(best.address, playlist) : null
}

/** The one file all of a version's parts lie in, or null when there are several */
export function videoFile(version: string, playlist: string): string | null {
	const files = new Set(version.split(/\r?\n/).filter(line => line && !line.startsWith("#")))
	const [file] = files
	return files.size === 1 && file.endsWith(".mp4") ? beside(file, playlist) : null
}
