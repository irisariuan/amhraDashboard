import { useT } from "@/components/i18n/i18n-provider"
import { notify } from "@/components/ui/toast"
import { copy } from "@/lib/copy"

/** Copies a text and says so */
export function useCopyOut() {
	const t = useT()
	return async (text: string) => {
		if (await copy(text)) notify.success(t("menu.copied"))
		else notify.error(t("menu.copyFailed"))
	}
}
