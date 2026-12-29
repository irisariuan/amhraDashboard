"use client"
import { useEffect } from "react"

const BUTTON = ".amhra-icon-button"
// A tap is over sooner than its animation can be seen: it shows for at least this long (ms)
const LEAST = 260

/**
 * Tells the icons of icon buttons that they are pressed: `data-pressing` for as
 * long as it lasts, and one more turn in `--turns` for each click. How each icon
 * moves then is in app/amhra-ui.css, "Icon buttons".
 */
export function IconPress() {
	useEffect(() => {
		const ends = new Map<HTMLElement, ReturnType<typeof setTimeout>>()
		let held: { button: HTMLElement; since: number } | null = null

		const buttonOf = (event: Event) => {
			const button = event.target instanceof Element ? event.target.closest<HTMLElement>(BUTTON) : null
			return button?.matches(":disabled, [aria-disabled=true], [aria-busy=true]") ? null : button
		}
		const press = (button: HTMLElement) => {
			clearTimeout(ends.get(button))
			ends.delete(button)
			button.dataset.pressing = ""
		}
		const letGo = (button: HTMLElement, after: number) => {
			clearTimeout(ends.get(button))
			ends.set(
				button,
				setTimeout(() => {
					ends.delete(button)
					delete button.dataset.pressing
				}, after),
			)
		}
		const up = () => {
			if (!held) return
			letGo(held.button, Math.max(LEAST - (performance.now() - held.since), 0))
			held = null
		}
		const down = (event: PointerEvent) => {
			if (event.button !== 0) return
			up()
			const button = buttonOf(event)
			if (!button) return
			press(button)
			held = { button, since: performance.now() }
		}
		const click = (event: MouseEvent) => {
			const button = buttonOf(event)
			if (!button) return
			button.style.setProperty("--turns", String(Number(button.style.getPropertyValue("--turns")) + 1))
			// From the keyboard, there was no pointer
			if (event.detail > 0) return
			press(button)
			letGo(button, LEAST)
		}
		// First of all, as some buttons keep these events to themselves
		const first = { capture: true, passive: true }
		window.addEventListener("pointerdown", down, first)
		window.addEventListener("pointerup", up, first)
		window.addEventListener("pointercancel", up, first)
		window.addEventListener("blur", up)
		window.addEventListener("click", click, first)
		return () => {
			window.removeEventListener("pointerdown", down, first)
			window.removeEventListener("pointerup", up, first)
			window.removeEventListener("pointercancel", up, first)
			window.removeEventListener("blur", up)
			window.removeEventListener("click", click, first)
			if (held) delete held.button.dataset.pressing
			for (const [button, end] of ends) {
				clearTimeout(end)
				delete button.dataset.pressing
			}
		}
	}, [])
	return null
}
