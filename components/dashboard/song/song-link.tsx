/** A song's title, as a link to its video. Plain text while its link is not known, as with an older bot. */
export function SongLink({ url, children }: { url?: string | null; children: React.ReactNode }) {
	if (!url) return children
	return (
		<a
			href={url}
			target="_blank"
			rel="noreferrer"
			className="rounded-sm underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60"
		>
			{children}
		</a>
	)
}
