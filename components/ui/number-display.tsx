"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"

import { useT } from "@/components/i18n/i18n-provider"
import { SPRING } from "@/components/shared/slide-highlight"
import { Digit } from "@/components/ui/number-roll"
import { LANG_TAGS } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"

const isDigit = (sign: string) => sign >= "0" && sign <= "9"

/**
 * A number to look at, whose digits roll to a new one as those of the number
 * field do: up when it rises, down when it falls. `format` is for units and
 * decimals; left out, the number is written as is usual in the shown language.
 */
export function NumberDisplay({ value, format, className }: { value: number; format?: (value: number) => string; className?: string }) {
  const t = useT()
  const reduce = useReducedMotion()
  const [seen, setSeen] = React.useState<{ value: number; way: 1 | -1; changed: boolean }>({ value, way: 1, changed: false })
  if (seen.value !== value) setSeen({ value, way: value >= seen.value ? 1 : -1, changed: true })
  const text = format ? format(value) : new Intl.NumberFormat(LANG_TAGS[t.lang]).format(value)
  if (reduce) return <span className={cn("tabular-nums", className)}>{text}</span>

  // Counted from the end of the whole number, so ones stay ones when a digit joins
  const signs = Array.from(text)
  const firstDigit = signs.findIndex(isDigit)
  let whole = Math.max(firstDigit, 0)
  while (whole < signs.length && (isDigit(signs[whole]) || (/[,.\u00a0\u202f\u2019]/.test(signs[whole]) && isDigit(signs[whole + 3] ?? "") && isDigit(signs[whole + 1] ?? "") && !isDigit(signs[whole + 4] ?? "")))) whole++
  return (
    <span className={cn("inline-block whitespace-pre tabular-nums", className)}>
      <span className="sr-only">{text}</span>
      {/* The room above and below is where the digits fade as they roll */}
      <span
        aria-hidden
        className="-my-[0.12em] inline-flex py-[0.12em] mask-[linear-gradient(transparent,#000_18%,#000_82%,transparent)]"
      >
        <AnimatePresence initial={false}>
          {signs.map((sign, i) => (
            <motion.span
              key={i - whole}
              className="inline-block"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: "auto", opacity: 1 }}
              exit={{ width: 0, opacity: 0, filter: "blur(4px)" }}
              transition={SPRING}
            >
              <Digit now={sign} first={seen.changed && isDigit(sign) ? "" : sign} way={seen.way} />
            </motion.span>
          ))}
        </AnimatePresence>
      </span>
    </span>
  )
}
