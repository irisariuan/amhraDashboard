"use client"
import { Monitor, Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useSyncExternalStore } from "react"
import { useT } from "@/components/i18n/i18n-provider"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { cn } from "@/lib/utils"

export const THEMES = [
	["dark", Moon],
	["light", Sun],
	["system", Monitor],
] as const

const never = () => () => {}

/** The chosen theme, and what picks another */
export function useThemeChoice() {
	const { theme, setTheme } = useTheme()
	// The server cannot know the choice, so the first draw shows the default
	const ready = useSyncExternalStore(never, () => true, () => false)
	return { theme: (ready && theme) || "dark", setTheme }
}

/** Dark, light or the device's own, remembered on this browser. */
export function ThemeSwitch({ className }: { className?: string }) {
	const t = useT()
	const { theme: now, setTheme } = useThemeChoice()
	const Icon = THEMES.find(([name]) => name === now)?.[1] ?? Moon
	return (
		<Select value={now} onValueChange={setTheme}>
			<SelectTrigger
				aria-label={t("theme.label")}
				title={t("theme.label")}
				className={cn("amhra-icon-button h-9 w-auto shrink-0 gap-1.5 border-ink/10 bg-transparent px-2.5", className)}
			>
				<Icon aria-hidden className="size-4 text-zinc-400" />
			</SelectTrigger>
			<SelectContent align="end">
				{THEMES.map(([name]) => (
					<SelectItem key={name} value={name}>
						{t(`theme.${name}`)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}
