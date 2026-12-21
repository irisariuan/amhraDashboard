"use client"
import { useLayoutEffect, useRef } from "react"

/**
 * Gives one mesh-gradient box its own random start and pace, so boxes side
 * by side never show the same picture. Set after the page loads (straight
 * on the element, no re-render), so server and browser agree on the HTML.
 */
export function useMeshSeed<T extends HTMLElement>() {
	const ref = useRef<T>(null)
	useLayoutEffect(() => {
		const el = ref.current
		if (!el) return
		// A negative delay starts each loop part-way through its path
		el.style.setProperty("--mesh-delay-a", `${-Math.random() * 22}s`)
		el.style.setProperty("--mesh-delay-b", `${-Math.random() * 26}s`)
		el.style.setProperty("--mesh-delay-c", `${-Math.random() * 34}s`)
		el.style.setProperty("--mesh-speed", (0.8 + Math.random() * 0.5).toFixed(2))
	}, [])
	return ref
}

/** A span filled with the moving mesh of the icon's colours, seeded on its own */
export function MeshFill({ className, children, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
	const ref = useMeshSeed<HTMLSpanElement>()
	return (
		<span ref={ref} className={`amhra-mesh ${className ?? ""}`} {...props}>
			{children}
		</span>
	)
}
