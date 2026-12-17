import { cookies, headers } from "next/headers"
import { isLang, LANG_COOKIE, type Lang, matchLang, parseAcceptLanguage } from "./config"
import { makeT } from "./translate"

/**
 * The language to render a request in before the client knows the account:
 * the remembered choice (cookie, which follows the account's saved language
 * once signed in), else the browser's Accept-Language.
 */
export async function requestLang(): Promise<Lang> {
	const saved = (await cookies()).get(LANG_COOKIE)?.value
	if (isLang(saved)) return saved
	return matchLang(parseAcceptLanguage((await headers()).get("accept-language")))
}

export async function serverT() {
	return makeT(await requestLang())
}
