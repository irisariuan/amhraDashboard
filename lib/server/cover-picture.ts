import "server-only"

/** A cover this size is well under a megabyte */
const MAX_BYTES = 5 * 1024 * 1024

/** Passes a cover on from where it is. 404 when there is none, 502 when it could not be had */
export async function sendPicture(url: string, redirect: RequestRedirect = "follow") {
	const res = await fetch(url, {
		signal: AbortSignal.timeout(15_000),
		cache: "no-store",
		redirect,
	}).catch(() => null)
	const type = res?.headers.get("content-type") ?? ""
	const fits = Number(res?.headers.get("content-length") ?? 0) <= MAX_BYTES
	const usable = res?.ok && fits && /^image\/(jpeg|png|gif|webp)$/.test(type)
	if (!usable) await res?.body?.cancel()
	const image = usable ? await res.arrayBuffer().catch(() => null) : null
	if (!image || image.byteLength > MAX_BYTES) return new Response(null, { status: res?.status === 404 ? 404 : 502 })
	return new Response(image, {
		headers: {
			"content-type": type,
			"cache-control": "private, max-age=604800",
			"x-content-type-options": "nosniff",
		},
	})
}
