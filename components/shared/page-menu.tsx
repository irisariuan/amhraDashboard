"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowLeft, ClipboardPaste, Copy, Eraser, ExternalLink, Layers2, Link2, RotateCw, Scissors, SquareArrowOutUpRight, TextSelect, X } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { Actions, useActions, type Action } from "@/components/ui/action-menu"
import { notify } from "@/components/ui/toast"
import { contextActions } from "@/hooks/use-context-actions"
import { copy } from "@/lib/copy"

const FIELDS = "input:not([type=button], [type=checkbox], [type=color], [type=file], [type=image], [type=radio], [type=range], [type=reset], [type=submit]), textarea"

type Field = HTMLInputElement | HTMLTextAreaElement

/**
 * The menu of a right-click anywhere that has none of its own (`ActionArea`):
 * what the component there offers (`useContextActions`), and what fits a text
 * field, a link, selected text, a figure or a toast, or else the page. Fingers keep the
 * browser's, and so does a click with Shift held. One of these serves the page.
 */
export function PageMenu() {
	const t = useT()
	const point = useRef<HTMLSpanElement>(null)
	const [at, setAt] = useState({ x: 0, y: 0 })
	const [actions, setActions] = useState<Action[]>([])
	// In a dialog it has to be part of it, or it could not be pressed
	const [host, setHost] = useState<Element | null>(null)
	const menu = useActions(actions)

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
				notify.info(t("menu.pasteBlocked", { keys: keys("V") }))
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
	const copyOut = async (href: string) => {
		if (await copy(href)) notify.success(t("menu.copied"))
		else notify.error(t("menu.copyFailed"))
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
		return [
			{ label: t("common.close"), icon: <X />, run: () => close([toast]) },
			{ label: t("menu.closeAll"), icon: <Layers2 />, disabled: all.length < 2, run: () => close(all) },
		]
	}

	const open = useEffectEvent((event: MouseEvent, touched: boolean) => {
		if (event.defaultPrevented || event.shiftKey || touched || !(event.target instanceof Element)) return
		const apple = /Mac|iP(hone|ad)/.test(navigator.platform)
		const keys = (key: string) => (apple ? `⌘${key}` : `Ctrl+${key}`)
		const target = event.target
		const field = target.closest<Field>(FIELDS)
		const link = target.closest<HTMLElement>("a[href], [data-link]")
		const toast = target.closest("[data-sonner-toast]")
		const figure = target.closest<HTMLElement>("[data-figure]") ?? target.querySelector<HTMLElement>(":scope > [data-figure]")
		const selection = document.getSelection()
		// A right-click on selected text is about that text
		const text = !field && !!selection && !selection.isCollapsed && !!selection.toString().trim() && selection.containsNode(target, true)
		const own = contextActions(target)
		const groups: Action[][] = [
			field ? forField(field, keys) : [],
			text ? [{ label: t("menu.copy"), hint: keys("C"), icon: <Copy />, run: () => document.execCommand("copy") }] : [],
			own,
			figure && !own.length && !text ? [{ label: t("menu.copyValue"), icon: <Copy />, run: () => void copyOut((figure.querySelector(".sr-only") ?? figure).textContent!.trim()) }] : [],
			toast ? forToast(toast) : [],
			link ? forLink(link) : [],
		].filter((group) => group.length > 0)
		if (!groups.length)
			groups.push(
				[
					{ label: t("menu.back"), icon: <ArrowLeft />, disabled: history.length < 2, run: () => history.back() },
					{ label: t("menu.reload"), hint: keys("R"), icon: <RotateCw />, run: () => location.reload() },
				],
				[{ label: t("menu.copyPageLink"), icon: <Link2 />, run: () => void copyOut(location.href) }],
			)
		// A line between the groups
		const next = groups.flatMap((group) => group.map((action, i) => (i ? action : { ...action, apart: true })))
		event.preventDefault()
		const box = event.target.getBoundingClientRect()
		// The menu key on a keyboard gives no place
		setAt(event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: box.left + 16, y: Math.min(box.bottom, box.top + 32) })
		setActions(next)
		setHost(event.target.closest("[role=dialog]") ?? document.body)
		menu.show()
	})
	useEffect(() => {
		let touched = false
		const press = (event: PointerEvent) => {
			touched = event.pointerType !== "mouse"
		}
		const key = () => {
			touched = false
		}
		const ask = (event: MouseEvent) => open(event, touched)
		window.addEventListener("pointerdown", press, true)
		window.addEventListener("keydown", key, true)
		window.addEventListener("contextmenu", ask)
		return () => {
			window.removeEventListener("pointerdown", press, true)
			window.removeEventListener("keydown", key, true)
			window.removeEventListener("contextmenu", ask)
		}
	}, [])

	return (
		<>
			<span ref={point} aria-hidden className="pointer-events-none fixed h-0 w-0" style={{ left: at.x, top: at.y }} />
			{host && createPortal(<Actions {...menu} still title={t("menu.title")} actions={actions} onClose={menu.hide} anchor={point} back={() => {}} />, host)}
		</>
	)
}
