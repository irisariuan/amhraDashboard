"use client";

import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import type { ThemeProviderProps } from "next-themes";
import { useEffect } from "react";

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
	return (
		<NextThemesProvider {...props}>
			{children}
			<BrowserBarColour />
		</NextThemesProvider>
	);
}

/** Phone browsers colour their own bar like the page */
function BrowserBarColour() {
	const { resolvedTheme } = useTheme();
	useEffect(() => {
		if (!resolvedTheme) return;
		document
			.querySelector('meta[name="theme-color"]')
			?.setAttribute("content", resolvedTheme === "light" ? "#fcfcfd" : "#09090b");
	}, [resolvedTheme]);
	return null;
}
