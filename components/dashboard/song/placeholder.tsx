"use client"
import { motion } from "framer-motion"
import { Spinner } from "@/components/shared/spinner"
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
					animate={{ opacity: [0, 1], y: [20, 0], scale: [0.6, 1] }}
					transition={{ duration: 0.5, type: "tween" }}
					className="text-center"
				>
					{t("player.notInitialized")}
				</motion.p>
			)}
		</div>
	)
}
