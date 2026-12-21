"use client"
import { motion } from "framer-motion"
import { Spinner } from "@/components/shared/spinner"
import { SOFT_SPRING } from "@/components/shared/slide-highlight"
import { useT } from "@/components/i18n/i18n-provider"

export function PlayerPlaceholder({
	showWaitedMessage,
}: {
	showWaitedMessage: boolean
}) {
	const t = useT()
	return (
		<div className="w-full h-full flex items-center justify-center flex-col gap-2">
			<div className="flex items-center justify-center gap-1">
				<p className="text-xl lg:text-3xl font-semibold">{t("common.loading")}</p>
				<Spinner />
			</div>
			{showWaitedMessage && (
				<motion.p
					// A spring from where it is, not a fixed keyframe run
					initial={{ opacity: 0, y: 20, scale: 0.6 }}
					animate={{ opacity: 1, y: 0, scale: 1 }}
					transition={SOFT_SPRING}
					className="text-center"
				>
					{t("player.notInitialized")}
				</motion.p>
			)}
		</div>
	)
}
