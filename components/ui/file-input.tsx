"use client"

import * as React from "react"
import { AnimatePresence } from "framer-motion"
import { FileIcon, Trash2, Upload, X } from "lucide-react"

import { useI18n } from "@/components/i18n/i18n-provider"
import { MeshCanvas } from "@/components/shared/mesh-canvas"
import { WipeAway } from "@/components/shared/wipe-out"
import { useContextActions } from "@/hooks/use-context-actions"
import { LANG_TAGS } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"

/** Whether an `accept` list lets a dropped file in; the browser only checks picked ones */
function accepted(file: File, accept: string | undefined) {
  if (!accept) return true
  return accept.split(",").some((entry) => {
    const rule = entry.trim().toLowerCase()
    if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule)
    if (rule.endsWith("/*")) return file.type.startsWith(rule.slice(0, -1))
    return file.type === rule
  })
}

/** Tells files apart; a browser gives no path */
const keyOf = (file: File) => `${file.name}-${file.size}-${file.lastModified}`

function Preview({ file }: { file: File }) {
  const image = React.useRef<HTMLImageElement>(null)
  const [broken, setBroken] = React.useState(false)
  const isImage = file.type.startsWith("image/") && !broken
  React.useEffect(() => {
    if (!isImage || !image.current) return
    const url = URL.createObjectURL(file)
    image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file, isImage])
  if (!isImage) return <FileIcon className="size-4 text-zinc-400" aria-hidden />
  // eslint-disable-next-line @next/next/no-img-element -- a file on this computer
  return <img ref={image} alt="" onError={() => setBroken(true)} className="size-full object-cover" />
}

/**
 * A place to choose files or drop them on. It is a real file input, so
 * `onChange`, `accept`, `multiple`, `required` and forms work as usual; files
 * dropped or taken away count as a change too.
 */
export function FileInput({ className, ref, onChange, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const { lang, t } = useI18n()
  const input = React.useRef<HTMLInputElement>(null)
  React.useImperativeHandle(ref, () => input.current!)
  const [files, setFiles] = React.useState<File[]>([])
  const [over, setOver] = React.useState(false)
  const [refused, setRefused] = React.useState(false)

  // Clearing the form clears the list
  React.useEffect(() => {
    const form = input.current?.form
    const clear = () => setFiles([])
    form?.addEventListener("reset", clear)
    return () => form?.removeEventListener("reset", clear)
  }, [])

  function put(next: File[]) {
    if (!input.current) return
    const list = new DataTransfer()
    for (const file of next) list.items.add(file)
    input.current.files = list.files
    input.current.dispatchEvent(new Event("change", { bubbles: true }))
  }

  const box = React.useRef<HTMLDivElement>(null)
  useContextActions(box, (target) => {
    const file = files.find((each) => keyOf(each) === target.closest<HTMLElement>("[data-tag]")?.dataset.tag)
    return [
      ...(file ? [{ label: t("common.remove"), icon: <X />, disabled: props.disabled, run: () => put(files.filter((other) => other !== file)) }] : []),
      { label: t(props.multiple ? "file.chooseMany" : "file.choose"), icon: <Upload />, disabled: props.disabled, run: () => input.current?.click() },
      { label: t("menu.removeAll"), icon: <Trash2 />, danger: true, disabled: props.disabled || !files.length, run: () => put([]) },
    ]
  })

  function drop(event: React.DragEvent) {
    event.preventDefault()
    setOver(false)
    if (props.disabled) return
    const dropped = Array.from(event.dataTransfer.files)
    const good = dropped.filter((file) => accepted(file, props.accept))
    setRefused(good.length < dropped.length)
    if (!good.length) return
    if (!props.multiple) return put(good.slice(0, 1))
    // One that is in the list already is not added again
    const all = new Map(files.map((file) => [keyOf(file), file]))
    for (const file of good) if (!all.has(keyOf(file))) all.set(keyOf(file), file)
    if (all.size > files.length) put([...all.values()])
  }

  function size(bytes: number) {
    const [n, unit] = bytes >= 1e6 ? [bytes / 1e6, "megabyte"] : [bytes / 1e3, "kilobyte"]
    return new Intl.NumberFormat(LANG_TAGS[lang], { style: "unit", unit, maximumFractionDigits: 1 }).format(n)
  }

  return (
    <div ref={box} className={cn("space-y-2", className)}>
      <label
        data-rubber="whole"
        onDragOver={(event) => {
          event.preventDefault()
          if (!props.disabled) setOver(true)
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
        }}
        onDrop={drop}
        className={cn(
          "group/drop relative isolate flex min-h-20 cursor-pointer items-center justify-center gap-3 overflow-hidden rounded-lg px-4 py-3 text-sm text-white transition-[scale] duration-200 [text-shadow:0_1px_4px_rgb(0_0_0/0.6)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sky-300/60 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 motion-reduce:transition-none",
          over && "scale-[1.015]",
        )}
      >
        <span aria-hidden className="absolute inset-0 -z-20">
          <MeshCanvas />
        </span>
        {/* The colours light up under the pointer, and more so under a file held over it */}
        <span
          aria-hidden
          className={cn(
            "absolute inset-0 -z-10 bg-black/25 transition-opacity duration-200 group-hover/drop:opacity-50 group-has-disabled/drop:opacity-100 motion-reduce:transition-none",
            over && "opacity-0 group-hover/drop:opacity-0",
          )}
        />
        {/* Where to drop it */}
        <span
          aria-hidden
          className={cn(
            "absolute inset-1.5 -z-10 rounded-md border border-dashed border-white/50 transition-[inset,border-color] duration-200 group-hover/drop:border-white/80 motion-reduce:transition-none",
            over && "inset-2.5 border-white",
          )}
        />
        <input
          ref={input}
          type="file"
          className="sr-only"
          onChange={(event) => {
            setFiles(Array.from(event.target.files ?? []))
            if (event.nativeEvent.isTrusted) setRefused(false)
            onChange?.(event)
          }}
          {...props}
        />
        <Upload
          className={cn("size-5 shrink-0 drop-shadow-[0_1px_2px_rgb(0_0_0/0.5)] transition-[translate] duration-200", over && "-translate-y-1")}
          aria-hidden
        />
        <span>
          <span className="font-medium">{t(props.multiple ? "file.chooseMany" : "file.choose")}</span>{" "}
          <span className="pointer-coarse:hidden">{t(props.multiple ? "file.dropMany" : "file.drop")}</span>
        </span>
      </label>
      {refused && (
        <p role="alert" className="text-xs text-red-400">
          {t("file.refused")}
        </p>
      )}
      {files.length > 0 && (
        <ul className="space-y-1.5">
          <AnimatePresence initial={false}>
            {files.map((file) => (
              <WipeAway
                as="li"
                tag={keyOf(file)}
                key={keyOf(file)}
                inner="w-full gap-3 rounded-lg border border-ink/10 bg-panel p-1.5 pr-1 text-sm"
              >
                <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-ink/[0.06]">
                  <Preview file={file} />
                </span>
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <span className="shrink-0 text-xs tabular-nums text-zinc-500">{size(file.size)}</span>
                <button
                  type="button"
                  aria-label={t("file.remove", { name: file.name })}
                  disabled={props.disabled}
                  onClick={() => put(files.filter((other) => other !== file))}
                  className="amhra-icon-button grid size-8 shrink-0 place-items-center rounded-md text-zinc-400 transition-colors duration-150 hover:bg-ink/[0.06] hover:text-red-400 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </WipeAway>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  )
}
