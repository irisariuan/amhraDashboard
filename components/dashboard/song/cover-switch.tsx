"use client"
import { useReducedMotion } from "framer-motion"
import { Disc3, ImagePlay, Maximize } from "lucide-react"
import { useT } from "@/components/i18n/i18n-provider"
import { Segmented } from "@/components/ui/segmented"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { usePlayer } from "@/hooks/use-player"
import { chooseCover, COVERS, type Cover, coversOf, coverShown, useCoverChoice } from "@/lib/cover-choice"
import { useSquare } from "@/lib/cover-turn"

const ICONS = { original: ImagePlay, album: Disc3, full: Maximize }

/** Picks which cover of the playing song is shown: side by side in a wide top bar, else behind one button. Not there with only one to show, nor on phones, which have it in the website settings */
export function CoverSwitch({ playerId }: { playerId: string }) {
	const t = useT()
	const { data } = usePlayer(playerId)
	const covers = coversOf(data?.song ? data.songInfo : null, useReducedMotion())
	const best = coverShown(useCoverChoice(), covers)
	// A click on the small cover may have gone to the other
	const square = useSquare(data?.song?.link, data?.songInfo, best === "original")
	const cover = best === "full" ? best : square
	const Icon = ICONS[cover]
	if (covers.length < 2) return null
	const options = COVERS.map(value => ({ value, label: t(`player.cover.${value}`), disabled: !covers.includes(value) }))
	return (
		<>
			<Segmented
				small
				// The next best one shown can be chosen too, for other songs
				keeps
				aria-label={t("player.cover")}
				value={cover}
				onChange={chooseCover}
				options={options}
				className="shrink-0 max-xl:hidden"
			/>
			<Select value={cover} onValueChange={value => chooseCover(value as Cover)}>
				<SelectTrigger
					aria-label={t("player.cover")}
					title={t("player.cover")}
					className="amhra-icon-button h-9 w-auto shrink-0 gap-1.5 border-ink/10 bg-transparent px-2.5 max-sm:hidden low:hidden xl:hidden"
				>
					<Icon aria-hidden className="size-4 text-zinc-400" />
				</SelectTrigger>
				<SelectContent align="end">
					{options.map(({ value, label, disabled }) => (
						<SelectItem key={value} value={value} disabled={disabled}>
							{label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</>
	)
}
