"use client"
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { LANG_COOKIE, LANG_TAGS, type Lang } from "@/lib/i18n/config"
import { makeT, type T } from "@/lib/i18n/translate"

interface I18nValue {
	lang: Lang
	/** Shows the dashboard in `lang` now and remembers it on this browser. */
	setLang: (lang: Lang) => void
	t: T
}

const I18nContext = createContext<I18nValue | null>(null)

const ONE_YEAR = 60 * 60 * 24 * 365

export function I18nProvider({ initialLang, children }: { initialLang: Lang; children: ReactNode }) {
	const [lang, setLangState] = useState<Lang>(initialLang)

	const setLang = useCallback((next: Lang) => {
		setLangState(next)
		document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=${ONE_YEAR}; samesite=lax`
	}, [])

	// Screen readers and the browser's font pick follow the shown language
	useEffect(() => {
		document.documentElement.lang = LANG_TAGS[lang]
	}, [lang])

	const value = useMemo(() => ({ lang, setLang, t: makeT(lang) }), [lang, setLang])
	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
	const value = useContext(I18nContext)
	if (!value) throw new Error("useI18n outside I18nProvider")
	return value
}

/** The `t` for the shown language. */
export function useT(): T {
	return useI18n().t
}
