import { ArrowDownToLine, ArrowUpToLine, Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, Copy, Image as Picture, Link2, RotateCcw, Square, SquareX, X } from "lucide-react"

import type { T } from "@/lib/i18n/translate"
import type { Action } from "@/components/ui/action-menu"

/*
  What a right-click offers on the parts that say what they are by their role,
  so that each works without a line of its own, the plain ones on a page too.
  Parts with more to offer than their role tells use `useContextActions`.
*/

type Take = (text: string) => void

const press = (el: Element | null | undefined) => (el as HTMLElement | null | undefined)?.click()
const off = (el: Element) => el.matches(":disabled, [aria-disabled=true]")

/** What a part is called, or says */
export function wordsOf(el: Element) {
	return (el.getAttribute("aria-label") || (el as HTMLElement).innerText || "").trim()
}

function forSwitch(target: Element, t: T): Action[] {
	const row = target.closest("[data-switch-row]")
	const button = target.closest("[role=switch]") ?? row?.querySelector("[role=switch]")
	if (!button) return []
	const on = button.getAttribute("aria-checked") === "true"
	const reset = row?.querySelector("[data-reset]")
	return [
		{ label: t(on ? "menu.turnOff" : "menu.turnOn"), icon: on ? <X /> : <Check />, disabled: off(button), run: () => press(button) },
		...(reset ? [{ label: wordsOf(reset), icon: <RotateCcw />, disabled: off(reset), run: () => press(reset) }] : []),
	]
}

function forTick(target: Element, t: T): Action[] {
	const box = (target.closest("input[type=checkbox]") ?? target.closest("label")?.querySelector("input[type=checkbox]")) as HTMLInputElement | null
	if (!box) return []
	const list = box.closest("fieldset, ul, ol, [role=group], [data-ticks]")
	const all = list ? Array.from(list.querySelectorAll<HTMLInputElement>("input[type=checkbox]:not(:disabled)")) : []
	const set = (to: boolean) => async () => {
		for (const each of all) {
			if (each.checked === to) continue
			press(each)
			// The page takes in each one before the next
			await new Promise((done) => setTimeout(done))
		}
	}
	return [
		{ label: t(box.checked ? "menu.untick" : "menu.tick"), icon: box.checked ? <Square /> : <Check />, disabled: box.disabled, run: () => press(box) },
		...(all.length > 1
			? [
					{ label: t("menu.tickAll"), icon: <CheckCheck />, disabled: all.every((each) => each.checked), run: () => void set(true)() },
					{ label: t("menu.untickAll"), icon: <SquareX />, disabled: !all.some((each) => each.checked), run: () => void set(false)() },
				]
			: []),
	]
}

/** One out of a few: tabs, segments and radio buttons */
function forChoice(target: Element, t: T, take: Take): Action[] {
	const group = target.closest("[role=radiogroup], [role=tablist]")
	const lone = !group && target.closest<HTMLInputElement>("input[type=radio]")
	const all = group
		? Array.from(group.querySelectorAll("[role=radio], [role=tab], input[type=radio]"))
		: lone && lone.name
			? Array.from(document.querySelectorAll<HTMLInputElement>("input[type=radio]")).filter((each) => each.name === lone.name && each.form === lone.form)
			: []
	const usable = all.filter((each) => !off(each))
	if (!all.length) return []
	const on = (each: Element) => (each instanceof HTMLInputElement ? each.checked : each.matches("[aria-checked=true], [aria-selected=true]"))
	const at = usable.findIndex(on)
	const go = (to: number) => () => {
		const next = usable[to] as HTMLElement
		// Radix picks a tab when it gets the focus
		next.focus({ preventScroll: true })
		if (!on(next)) next.click()
	}
	const under = target.closest("[role=radio], [role=tab], label") ?? all.find(on)
	const text = under ? wordsOf(under) : ""
	return [
		{ label: t("common.previous"), icon: <ChevronLeft />, disabled: at <= 0, run: go(at - 1) },
		{ label: t("common.next"), icon: <ChevronRight />, disabled: at + 1 >= usable.length, run: go(at + 1) },
		...(text ? [{ label: t("menu.copyText"), icon: <Copy />, run: () => take(text) }] : []),
	]
}

function forFold(target: Element, t: T): Action[] {
	const button = target.closest("[data-fold]")
	if (!button) return []
	const open = button.getAttribute("aria-expanded") === "true"
	return [{ label: t(open ? "menu.fold" : "menu.unfold"), icon: <ChevronDown className={open ? "rotate-180" : undefined} />, run: () => press(button) }]
}

function forChip(target: Element, t: T, take: Take): Action[] {
	const chip = target.closest("[data-chip]")
	if (!chip) return []
	const on = chip.getAttribute("aria-pressed") === "true"
	return [
		{ label: t(on ? "menu.turnOff" : "menu.turnOn"), icon: on ? <X /> : <Check />, disabled: off(chip), run: () => press(chip) },
		{ label: t("menu.copyText"), icon: <Copy />, run: () => take(wordsOf(chip)) },
	]
}

function forProgress(target: Element, t: T, take: Take): Action[] {
	const part = target.closest("[data-progress-part]")
	const bar = part?.querySelector("[role=progressbar], [role=meter]")
	if (!part || !bar) return []
	const now = bar.getAttribute("aria-valuenow")
	const most = Number(bar.getAttribute("aria-valuemax")) || 100
	const name = part.getAttribute("data-progress-part")!
	const how = part.querySelector("[data-detail]")?.textContent?.trim() || (now === null ? "" : `${Math.round((Number(now) / most) * 100)}%`)
	return [{ label: t("menu.copyValue"), icon: <Copy />, run: () => take([name, how].filter(Boolean).join(": ")) }]
}

function forAvatar(target: Element, t: T, take: Take): Action[] {
	const avatar = target.closest<HTMLElement>("[data-avatar]")
	if (!avatar) return []
	const src = avatar.querySelector("img")?.src
	return [
		{ label: t("menu.copyName"), icon: <Copy />, run: () => take(avatar.dataset.avatar!) },
		...(src
			? [
					{ label: t("menu.openPicture"), icon: <Picture />, run: () => window.open(src, "_blank", "noopener") },
					{ label: t("menu.copyPicture"), icon: <Link2 />, run: () => take(src) },
				]
			: []),
	]
}

function forNotice(target: Element, t: T, take: Take): Action[] {
	const notice = target.closest("[data-notice]")
	if (!notice) return []
	const close = notice.querySelector("[data-close]")
	return [
		{ label: t("menu.copyText"), icon: <Copy />, run: () => take((notice.querySelector("[data-words]") as HTMLElement).innerText.trim()) },
		...(close ? [{ label: t("common.close"), icon: <X />, run: () => press(close) }] : []),
	]
}

/** Groups of actions for the parts that `target` is in, the innermost kind first */
export function partActions(target: Element, t: T, take: Take): Action[][] {
	return [
		forTick(target, t),
		forSwitch(target, t),
		forChip(target, t, take),
		forChoice(target, t, take),
		forAvatar(target, t, take),
		forProgress(target, t, take),
		forFold(target, t),
		forNotice(target, t, take),
	].filter((group) => group.length > 0)
}

/** Text that is a part by itself: a badge, a heading, a line. Copied whole */
export function forWords(target: Element, t: T, take: Take): Action[] {
	const badge = target.closest("[data-badge]")
	const own = [...target.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim())
	const part = badge ?? (own ? target : null)
	const text = part && (part as HTMLElement).innerText?.trim()
	return text ? [{ label: t("menu.copyText"), icon: <Copy />, run: () => take(text) }] : []
}

export function forButton(target: Element, t: T, take: Take): Action[] {
	const button = target.closest("button, [role=button]")
	const text = button && wordsOf(button)
	if (!button || !text) return []
	return [
		...(button.hasAttribute("aria-haspopup") ? [{ label: t("menu.open"), icon: <ChevronDown />, disabled: off(button), run: () => press(button) }] : []),
		{ label: t("menu.copyText"), icon: <Copy />, run: () => take(text) },
	]
}

/** To the ends of what scrolls there, the page too */
export function forScroller(target: Element, t: T): Action[] {
	let box: Element | null = target
	while (box && !(box.scrollHeight > box.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
	const at = box ?? document.scrollingElement
	if (!at || at.scrollHeight <= at.clientHeight + 40) return []
	const go = (top: number) => () => at.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
	return [
		{ label: t("menu.toTop"), icon: <ArrowUpToLine />, disabled: at.scrollTop < 2, run: go(0) },
		{ label: t("menu.toEnd"), icon: <ArrowDownToLine />, disabled: at.scrollTop + at.clientHeight > at.scrollHeight - 2, run: go(at.scrollHeight) },
	]
}

/** Closes the dialog or sheet it is in */
export function forDialog(target: Element, t: T): Action[] {
	const dialog = target.closest("[role=dialog], [role=alertdialog]")
	const close = dialog && !dialog.hasAttribute("popover") && dialog.querySelector("[data-dialog-close]")
	return close ? [{ label: t("common.close"), icon: <X />, run: () => press(close) }] : []
}
