"use client"
import { Spinner } from "@/components/shared/spinner"
import { Moving } from "@/components/shared/motion-blur"
import { SOFT_SPRING } from "@/components/shared/slide-highlight"
import { useT } from "@/components/i18n/i18n-provider"

export function PlayerPlaceholder({
	showWaitedMessage,
}: {
	showWaitedMessage: boolean
}) {
	const t = useT()
	return (
		<div data-loading className="w-full h-full flex items-center justify-center flex-col gap-2">
			<div className="flex items-center justify-center gap-1">
				<p className="text-xl lg:text-3xl font-semibold">{t("common.loading")}</p>
				<Spinner />
			</div>
			{showWaitedMessage && (
				<Moving as="p"
					// A spring from where it is, not a fixed keyframe run
					initial={{ opacity: 0, y: 20, scale: 0.6 }}
					animate={{ opacity: 1, y: 0, scale: 1 }}
					transition={SOFT_SPRING}
					className="text-center"
				>
					{t("player.notInitialized")}
				</Moving>
			)}
		</div>
	)
}
