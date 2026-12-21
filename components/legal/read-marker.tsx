"use client"
import { useEffect, useRef } from "react"
import { type LegalDocName, markRead } from "@/lib/legalRead"
import { useReadProgress } from "./slide-to-agree"

/** Remembers that `doc` was read once its page is scrolled to the end, which unlocks the sign-in checkbox */
export function ReadMarker({ doc }: { doc: LegalDocName }) {
	const marker = useRef<HTMLSpanElement>(null)
	const read = useReadProgress(marker) >= 1
	useEffect(() => {
		if (read) markRead(doc)
	}, [read, doc])
	return <span ref={marker} hidden />
}
