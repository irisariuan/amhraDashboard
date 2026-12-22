"use client"

import * as React from "react"
import { AnimatePresence } from "framer-motion"
import { Copy, Trash2, X } from "lucide-react"

import { useT } from "@/components/i18n/i18n-provider"
import { WipeAway } from "@/components/shared/wipe-out"
import { FIELD } from "@/components/ui/field"
import { useCopyOut } from "@/hooks/use-copy-out"
import { useContextActions } from "@/hooks/use-context-actions"
import { cn } from "@/lib/utils"

// Also the commas of Chinese and Japanese keyboards
const COMMA = /[,，、\n]/

/**
 * A list of words or IDs typed in. Enter, a comma or leaving the field makes
 * one of what is typed, as does each part of a pasted list. Backspace in the
 * empty field takes the last one back to be changed.
 */
export function TagsInput({
  id,
  values,
  onChange,
  placeholder,
  disabled,
  className,
  ...props
}: Pick<React.AriaAttributes, "aria-label" | "aria-invalid" | "aria-describedby"> & {
  id?: string
  values: string[]
  onChange: (values: string[]) => void
  placeholder?: string
  disabled?: boolean
  className?: string
}) {
  const t = useT()
  const [typed, setTyped] = React.useState("")
  const input = React.useRef<HTMLInputElement>(null)

  const box = React.useRef<HTMLDivElement>(null)
  const copyOut = useCopyOut()
  useContextActions(box, (target) => {
    const value = target.closest<HTMLElement>("[data-tag]")?.dataset.tag
    return [
      ...(value === undefined
        ? []
        : [
            { label: t("menu.copyText"), icon: <Copy />, run: () => copyOut(value) },
            { label: t("common.remove"), icon: <X />, disabled, run: () => onChange(values.filter((other) => other !== value)) },
          ]),
      { label: t("menu.copyAll"), icon: <Copy />, apart: true, disabled: !values.length, run: () => copyOut(values.join(", ")) },
      { label: t("menu.removeAll"), icon: <Trash2 />, danger: true, disabled: disabled || !values.length, run: () => onChange([]) },
    ]
  })

  function add(text: string) {
    const fresh = [...new Set(text.split(COMMA).map((part) => part.trim()))].filter((part) => part && !values.includes(part))
    if (fresh.length) onChange([...values, ...fresh])
  }

  /** Makes tags of all before the last comma; the rest is still being typed */
  function take(text: string) {
    const rest = text.split(COMMA).at(-1)!
    if (rest.length < text.length) add(text.slice(0, text.length - rest.length))
    setTyped(rest)
  }

  return (
    <div
      ref={box}
      // A press beside the tags goes on to the field
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        input.current?.focus()
      }}
      className={cn(FIELD, "flex h-auto min-h-10 cursor-text flex-wrap items-center gap-1.5 px-2 py-1.5 has-[>input:focus-visible]:border-transparent", disabled && "pointer-events-none opacity-50", className)}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {values.map((value) => (
          <WipeAway key={value} tag={value} inner="rounded-md bg-ink/[0.08] pl-2 text-sm text-zinc-100">
            <span className="min-w-0 truncate">{value}</span>
            <button
              type="button"
              aria-label={t("common.removeName", { name: value })}
              disabled={disabled}
              onClick={() => {
                onChange(values.filter((other) => other !== value))
                input.current?.focus()
              }}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-zinc-400 transition-colors hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"
            >
              <X aria-hidden className="h-3.5 w-3.5" />
            </button>
          </WipeAway>
        ))}
      </AnimatePresence>
      <input
        ref={input}
        id={id}
        value={typed}
        disabled={disabled}
        placeholder={values.length ? undefined : placeholder}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(event) => {
          // A word still being composed must not be cut up
          if ((event.nativeEvent as InputEvent).isComposing) setTyped(event.target.value)
          else take(event.target.value)
        }}
        onCompositionEnd={(event) => take(event.currentTarget.value)}
        onPaste={(event) => {
          const text = event.clipboardData.getData("text")
          if (!COMMA.test(text)) return
          event.preventDefault()
          add(typed + text)
          setTyped("")
        }}
        onKeyDown={(event) => {
          // Safari sends the Enter that ends a word after the word, marked 229
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          if (event.key === "Enter" && typed.trim()) {
            event.preventDefault()
            add(typed)
            setTyped("")
          } else if (event.key === "Backspace" && !typed && values.length) {
            event.preventDefault()
            setTyped(values[values.length - 1])
            onChange(values.slice(0, -1))
          }
        }}
        onBlur={() => {
          add(typed)
          setTyped("")
        }}
        className="h-7 min-w-24 flex-1 bg-transparent px-1 text-base outline-hidden placeholder:text-zinc-500 md:text-sm"
        {...props}
      />
    </div>
  )
}
