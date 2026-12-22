"use client"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { SlideToUnlock } from "@/components/ui/slide-to-unlock"
import { withNext } from "@/lib/legalRead"

/** How far down the page (0 to 1) counts as having read it all */
const READ_AT = 0.98

/**
 * How far down its scrolling page `element` has been read, 0 to 1, never
 * going back: scrolling up again doesn't lock it. A page too short to
 * scroll counts as read.
 */
export function useReadProgress(element: React.RefObject<HTMLElement | null>) {
	const [read, setRead] = useState(0)
	useEffect(() => {
		const page = element.current?.closest<HTMLElement>("[data-legal-scroll]")
		const measure = () => {
			const room = page ? page.scrollHeight - page.clientHeight : 0
			const now = !page || room <= 0 ? 1 : page.scrollTop / room
			setRead((before) => Math.max(before, now >= READ_AT ? 1 : now))
		}
		// After the first paint, when the page has its full height
		const first = requestAnimationFrame(measure)
		page?.addEventListener("scroll", measure, { passive: true })
		window.addEventListener("resize", measure)
		return () => {
			cancelAnimationFrame(first)
			page?.removeEventListener("scroll", measure)
			window.removeEventListener("resize", measure)
		}
	}, [element])
	return read
}

/** Slide it to agree and go to `href`, once the page has been read to the end */
export function SlideToAgree({
	label,
	doneLabel,
	lockedLabel,
	percentLabel,
	href,
}: {
	label: string
	/** Said once it is slid, while the next page opens */
	doneLabel: string
	lockedLabel: string
	/** With `{percent}` in it */
	percentLabel: string
	href: string
}) {
	const router = useRouter()
	const place = useRef<HTMLDivElement>(null)
	const read = useReadProgress(place)
	const percent = percentLabel.replace("{percent}", String(Math.round(read * 100)))
	return (
		<div ref={place}>
			<SlideToUnlock
				label={label}
				doneLabel={doneLabel}
				locked={read < 1 ? `${lockedLabel} · ${percent}` : undefined}
				progress={read}
				onUnlock={() => router.push(withNext(href))}
			/>
		</div>
	)
}
