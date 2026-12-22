import { useEffect, useEffectEvent, type RefObject } from "react"

import type { Action } from "@/components/ui/action-menu"

const known = new WeakMap<Element, (target: Element) => Action[]>()

/**
 * What a right-click on a component offers, on top of what fits a field, a
 * link or selected text. `list` gets what was clicked, and is only asked then.
 */
export function useContextActions(root: RefObject<Element | null>, list: (target: Element) => Action[]) {
	const now = useEffectEvent(list)
	useEffect(() => {
		const el = root.current
		if (!el) return
		known.set(el, (target) => now(target))
		return () => void known.delete(el)
	}, [root])
}

/** Those of the nearest component around an element that has some */
export function contextActions(target: Element): Action[] {
	for (let el: Element | null = target; el; el = el.parentElement) {
		const actions = known.get(el)?.(target)
		if (actions?.length) return actions
	}
	return []
}
