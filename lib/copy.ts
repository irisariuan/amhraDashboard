/** Copies a text that is not on the page; not every browser lets a page do it the first way */
export async function copy(text: string) {
	try {
		await navigator.clipboard.writeText(text)
		return true
	} catch {
		const take = (event: ClipboardEvent) => {
			event.preventDefault()
			event.stopImmediatePropagation()
			event.clipboardData?.setData("text/plain", text)
		}
		window.addEventListener("copy", take, true)
		const done = document.execCommand("copy")
		window.removeEventListener("copy", take, true)
		return done
	}
}
