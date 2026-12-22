import { Copy } from "lucide-react"
import { createElement } from "react"
import { useT } from "@/components/i18n/i18n-provider"
import { notify, retry } from "@/components/ui/toast"
import { copy } from "@/lib/copy"

// More of the copied text than this (letters) does not fit on the toast
const SHOWN = 200

/** Copies a text and says so */
export function useCopyOut() {
	const t = useT()
	return async function copyOut(text: string) {
		if (await copy(text)) notify.success(t("menu.copied"), { description: text.slice(0, SHOWN), icon: createElement(Copy) })
		else notify.error(t("menu.copyFailed"), { description: t("menu.copyBlocked"), action: retry(t, () => void copyOut(text)) })
	}
}
