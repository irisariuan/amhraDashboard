"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowLeft, ClipboardPaste, Copy, Eraser, ExternalLink, Layers2, Link2, RotateCw, Scissors, SquareArrowOutUpRight, TextSelect, X } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { forButton, forDialog, forScroller, forWords, partActions } from "@/components/shared/part-actions"
import { Actions, HOLD, STILL, useActions, type Action } from "@/components/ui/action-menu"
import { notify } from "@/components/ui/toast"
import { useCopyOut } from "@/hooks/use-copy-out"
import { windowOrigin } from "@/lib/visible-screen"
import { contextActions } from "@/hooks/use-context-actions"
import { holdText, isText } from "@/lib/held-text"

const FIELDS = "input:not([type=button], [type=checkbox], [type=color], [type=file], [type=image], [type=radio], [type=range], [type=reset], [type=submit]), textarea"

// Held with a finger, these do something of their own, or belong to a menu that is open
const HELD = "[data-hold], [data-no-hold], [popover], [draggable=true], [role=slider], [data-page-menu]"
const PRESSED = "button, [role=button], [role=combobox], [role=switch], [role=tab], label, select"

type Field = HTMLInputElement | HTMLTextAreaElement

/**
 * The menu of a right-click anywhere that has none of its own (`ActionArea`):
 * what the component there offers (`useContextActions` and part-actions.tsx), and what fits a text
 * field, a link, selected text, a figure or a toast, or else the page. A finger
 * gets it by holding still, except on text (touch-selection.tsx) and in text fields. A click with Shift held gets the browser's. One of these
 * serves the page.
 */
export function PageMenu() {
	const t = useT()
	const point = useRef<HTMLSpanElement>(null)
	const [at, setAt] = useState({ x: 0, y: 0 })
	const [actions, setActions] = useState<Action[]>([])
	// In a dialog it has to be part of it, or it could not be pressed
	const [host, setHost] = useState<Element | null>(null)
	// Opened by a key, it takes the focus, so that a screen reader says what is in it
	const [keyed, setKeyed] = useState(false)
	const from = useRef<HTMLElement | null>(null)
	const menu = useActions(actions)
	const copyOut = useCopyOut()

	function forField(field: Field, keys: (key: string) => string): Action[] {
		const secret = field.type === "password"
		// Number fields do not tell what is selected in them
		const some = field.selectionStart === null ? !!field.value : field.selectionStart !== field.selectionEnd
		const fixed = field.readOnly || field.disabled
		const paste = async () => {
			let text = ""
			try {
				text = await navigator.clipboard.readText()
			} catch {
				notify.info(t("menu.cantPaste"), { description: t("menu.pasteBlocked", { keys: keys("V") }), icon: <ClipboardPaste /> })
				return
			}
			field.focus()
			// As if typed, so that it can be undone
			if (text) document.execCommand("insertText", false, text)
		}
		return [
			{ label: t("menu.cut"), hint: keys("X"), icon: <Scissors />, disabled: !some || fixed || secret, run: () => document.execCommand("cut") },
			{ label: t("menu.copy"), hint: keys("C"), icon: <Copy />, disabled: !some || secret, run: () => document.execCommand("copy") },
			{ label: t("menu.paste"), hint: keys("V"), icon: <ClipboardPaste />, disabled: fixed, run: () => void paste() },
			{ label: t("menu.selectAll"), hint: keys("A"), icon: <TextSelect />, apart: true, disabled: !field.value, run: () => field.select() },
			{
				label: t("common.clear"),
				icon: <Eraser />,
				disabled: fixed || !field.value,
				run: () => {
					field.select()
					document.execCommand("delete")
				},
			},
		]
	}
	/** `link` is the link itself, or a card about one that has its address in `data-link` */
	function forLink(link: HTMLElement): Action[] {
		const own = link instanceof HTMLAnchorElement
		const href = own ? link.href : link.dataset.link!
		return [
			...(own && link.target !== "_blank" ? [{ label: t("menu.open"), icon: <ExternalLink />, run: () => link.click() }] : []),
			{ label: t("menu.openNewTab"), icon: <SquareArrowOutUpRight />, run: () => window.open(href, "_blank", "noopener") },
			{ label: t("menu.copyLink"), icon: <Link2 />, run: () => void copyOut(href) },
		]
	}
	function forToast(toast: Element): Action[] {
		const close = (all: Iterable<Element>) => {
			for (const each of all) each.querySelector<HTMLElement>("[data-close-button]")?.click()
		}
		const all = document.querySelectorAll("[data-sonner-toast]")
		const said = toast.querySelector<HTMLElement>("[data-content]")?.innerText.trim()
		return [
			...(said ? [{ label: t("menu.copyText"), icon: <Copy />, run: () => void copyOut(said) }] : []),
			{ label: t("common.close"), icon: <X />, run: () => close([toast]) },
			{ label: t("menu.closeAll"), icon: <Layers2 />, disabled: all.length < 2, run: () => close(all) },
		]
	}

	/** Whether there was something to show */
	const open = useEffectEvent((target: Element, x: number, y: number, touched: boolean, byKey = false) => {
		const apple = /Mac|iP(hone|ad)/.test(navigator.platform)
		const keys = (key: string) => (apple ? `⌘${key}` : `Ctrl+${key}`)
		const field = target.closest<Field>(FIELDS)
		const link = target.closest<HTMLElement>("a[href], [data-link]")
		const toast = target.closest("[data-sonner-toast]")
		const figure = target.closest<HTMLElement>("[data-figure]") ?? target.querySelector<HTMLElement>(":scope > [data-figure]")
		const selection = document.getSelection()
		// A right-click on selected text is about that text
		const text = !field && !!selection && !selection.isCollapsed && !!selection.toString().trim() && selection.containsNode(target, true)
		const take = (words: string) => void copyOut(words)
		const own = [contextActions(target), ...partActions(target, t, take)].filter((group) => group.length > 0)
		// A finger held on a button shows what it is for
		if (touched && !own.length && target.closest(PRESSED)) return false
		const plain = !own.length && !field && !text && !figure && !link && !toast
		const groups: Action[][] = [
			field ? forField(field, keys) : [],
			text ? [{ label: t("menu.copy"), hint: keys("C"), icon: <Copy />, run: () => document.execCommand("copy") }] : [],
			...own,
			plain ? (target.closest("button, [role=button]") ? forButton(target, t, take) : forWords(target, t, take)) : [],
			figure && !own.length && !text ? [{ label: t("menu.copyValue"), icon: <Copy />, run: () => void copyOut((figure.querySelector(".sr-only") ?? figure).textContent!.trim()) }] : [],
			toast ? forToast(toast) : [],
			link ? forLink(link) : [],
		].filter((group) => group.length > 0)
		const dialog = forDialog(target, t)
		if (dialog.length) groups.push(dialog)
		// Around the parts, the page itself
		else if (!groups.length)
			groups.push(
				[
					{ label: t("menu.back"), icon: <ArrowLeft />, disabled: history.length < 2, run: () => history.back() },
					{ label: t("menu.reload"), hint: keys("R"), icon: <RotateCw />, run: () => location.reload() },
				],
				forScroller(target, t),
				[{ label: t("menu.copyPageLink"), icon: <Link2 />, run: () => void copyOut(location.href) }],
			)
		// A line between the groups
		const next = groups.flatMap((group) => group.map((action, i) => (i ? action : { ...action, apart: true })))
		const box = target.getBoundingClientRect()
		const start = windowOrigin()
		// The menu key on a keyboard gives no place
		setAt(x || y ? { x: x - start.left, y: y - start.top } : { x: box.left + 16 - start.left, y: Math.min(box.bottom, box.top + 32) - start.top })
		setActions(next)
		holdText(null)
		// What is selected would be lost with it
		setKeyed(byKey && !field && !text)
		from.current = document.activeElement as HTMLElement | null
		setHost(target.closest("[role=dialog]") ?? document.body)
		menu.show()
		return true
	})
	const close = useEffectEvent(() => menu.hide())
	useEffect(() => {
		let touched = false
		// iPhones report no long press, so it is timed here
		let timer = 0
		let start = { x: 0, y: 0 }
		let held = false
		let byKey = false
		let late = 0
		const stop = () => clearTimeout(timer)
		const lift = () => {
			stop()
			clearTimeout(late)
			// A click comes right after, or not at all
			late = window.setTimeout(() => (held = false), 300)
		}
		const press = (event: PointerEvent) => {
			stop()
			clearTimeout(late)
			held = byKey = false
			// The button of a pen is a right-click
			touched = event.pointerType !== "mouse" && event.button !== 2
			const target = event.target
			if (!touched || !event.isPrimary || !(target instanceof Element) || target.closest(FIELDS) || isText(target) || target.closest(HELD)) return
			start = { x: event.clientX, y: event.clientY }
			timer = window.setTimeout(() => {
				// Not where the press does something of its own, as counting on
				if (target.isConnected && !event.defaultPrevented) held = open(target, start.x, start.y, true)
			}, HOLD)
		}
		const move = (event: PointerEvent) => {
			if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > STILL) stop()
			// Held first and then dragged after all
			if (held && Math.hypot(event.clientX - start.x, event.clientY - start.y) > STILL * 2) close()
		}
		// Letting go after it opened follows no link and presses no button
		const click = (event: MouseEvent) => {
			if (!held) return
			held = false
			event.preventDefault()
			event.stopPropagation()
		}
		const key = (event: KeyboardEvent) => {
			touched = false
			byKey = event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)
		}
		const ask = (event: MouseEvent) => {
			if (event.defaultPrevented || event.shiftKey || !(event.target instanceof Element)) return
			const { target, clientX, clientY } = event
			if (!touched) {
				if (open(target, clientX, clientY, false, byKey)) event.preventDefault()
				return
			}
			// Android sends this on a long press too, and may be sooner than the timer
			stop()
			if (!held && !target.closest(FIELDS) && !target.closest(HELD) && !isText(target)) held = open(target, clientX, clientY, true)
			if (held || isText(target)) event.preventDefault()
		}
		window.addEventListener("pointerdown", press, true)
		window.addEventListener("pointermove", move, true)
		window.addEventListener("pointerup", lift, true)
		window.addEventListener("pointercancel", lift, true)
		window.addEventListener("click", click, true)
		window.addEventListener("keydown", key, true)
		window.addEventListener("contextmenu", ask)
		return () => {
			stop()
			clearTimeout(late)
			window.removeEventListener("pointermove", move, true)
			window.removeEventListener("pointerup", lift, true)
			window.removeEventListener("pointercancel", lift, true)
			window.removeEventListener("click", click, true)
			window.removeEventListener("pointerdown", press, true)
			window.removeEventListener("keydown", key, true)
			window.removeEventListener("contextmenu", ask)
		}
	}, [])

	// Opened again somewhere else, it goes there
	useEffect(() => void window.dispatchEvent(new Event("resize")), [at])

	return (
		<>
			<span ref={point} aria-hidden className="pointer-events-none fixed h-0 w-0" style={{ left: at.x, top: at.y }} />
			{host && createPortal(<Actions {...menu} page still={!keyed} title={t("menu.title")} actions={actions} onClose={menu.hide} anchor={point} back={() => keyed && from.current?.focus?.({ preventScroll: true })} />, host)}
		</>
	)
}
