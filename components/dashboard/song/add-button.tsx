"use client"
import { PlusIcon, useAdded } from "@/components/shared/icons"
import { useT } from "@/components/i18n/i18n-provider"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Puts a song in the queue. Its plus turns into a tick once the bot has it */
export function AddButton({ onAdd, label, className }: { onAdd: () => Promise<boolean>; /** With the song's name, where it is known */ label?: string; className?: string }) {
	const t = useT()
	const [done, added] = useAdded()
	return (
		<Button
			variant="ghost"
			size="icon"
			className={cn(
				"h-9 w-9 shrink-0 text-zinc-400 hover:text-sky-300 active:text-sky-300 can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100",
				done && "text-emerald-400 hover:text-emerald-400 can-hover:opacity-100",
				className,
			)}
			onClick={async () => {
				if (await onAdd()) added()
			}}
			aria-label={label ?? t("player.addToQueue")}
			title={t("player.addToQueue")}
		>
			<PlusIcon done={done} />
		</Button>
	)
}
