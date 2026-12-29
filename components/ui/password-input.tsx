"use client"

import * as React from "react"
import { Eye, EyeOff } from "lucide-react"
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion"

import { useT } from "@/components/i18n/i18n-provider"
import { WipeOut } from "@/components/shared/wipe-out"
import { BOX, FIELD, INNER, INSIDE_BUTTON } from "@/components/ui/field"
import { useContextActions } from "@/hooks/use-context-actions"
import { useWiped, WIPING } from "@/hooks/use-wiped"
import { cn } from "@/lib/utils"

// Any letter, which the browser draws as its own dot: that differs in size and
// shape between browsers, and has to match the field's once this is over
const DOT = "a"
const AS_DOT = "amhra-dots"
// How much later the last letter turns than the first, as a share of one turn
const WAVE = 1.4
// Longer ones just switch
const LONGEST = 80

const limit = (n: number) => Math.min(Math.max(n, 0), 1)
const mix = (a: number, b: number, at: number) => a + (b - a) * at

/** Where every letter starts, as letters and as dots, and where the text ends */
function measure(input: HTMLInputElement, over: HTMLElement, text: string[]) {
  const pen = document.createElement("canvas").getContext("2d")!
  const style = getComputedStyle(input)
  // The hidden field has a font of its own for the dots; its letters come in this one
  const { fontFamily } = getComputedStyle(over)
  pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${fontFamily}`
  // All in a row, as they stand in the field: one alone may be wider or narrower
  const row = document.createElement("span")
  row.className = `invisible absolute ${AS_DOT}`
  row.textContent = DOT.repeat(text.length)
  over.append(row)
  const dot = row.getBoundingClientRect().width / text.length
  row.remove()
  const letters = [0]
  let before = ""
  for (const letter of text) {
    before += letter
    // The text so far, as pairs of letters may sit closer together
    letters.push(pen.measureText(before).width)
  }
  return { dot, letters }
}

/**
 * A password field with an eye. Showing and hiding turns dots into letters and
 * back in a wave, over the field's own text, which is unseen meanwhile.
 */
export function PasswordInput({
  className,
  inputRef,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { inputRef: React.RefObject<HTMLInputElement | null> }) {
  const t = useT()
  const reduce = useReducedMotion()
  const [shown, setShown] = React.useState(false)
  const { gone, done, look } = useWiped(inputRef)
  const [text, setText] = React.useState<string[] | null>(null)
  const layer = React.useRef<HTMLSpanElement>(null)
  // 0 for dots, 1 for letters. A press half way turns it round from there
  const turn = useMotionValue(0)
  // Emptied by the page, as after saving, the next one starts hidden again
  const [last, setLast] = React.useState("")
  const value = props.value
  if (typeof value === "string" && value !== last) {
    setLast(value)
    if (!value) {
      setShown(false)
      setText(null)
    }
  }
  const caret = React.useRef<[number | null, number | null] | null>(null)

  React.useLayoutEffect(() => {
    // Another type of field may put the caret elsewhere
    if (caret.current) inputRef.current?.setSelectionRange(...caret.current)
    caret.current = null

    const input = inputRef.current
    const over = layer.current
    if (!text || !input || !over) {
      turn.jump(shown ? 1 : 0)
      return
    }
    const { dot, letters } = measure(input, over, text)
    const paint = (at: number) => {
      over.style.setProperty("translate", `${-input.scrollLeft}px 0`)
      Array.from(over.children as HTMLCollectionOf<HTMLElement>).forEach((el, i) => {
        const own = limit(at * (1 + WAVE) - (i / Math.max(text.length - 1, 1)) * WAVE)
        const soft = own * own * (3 - 2 * own)
        el.style.setProperty("translate", `${mix(dot * i, letters[i], soft)}px 0`)
        const [mark, letter] = el.children as HTMLCollectionOf<HTMLElement>
        // The dot swells and thins out while the letter comes out of it
        mark.style.setProperty("scale", `${1 + soft * 1.6}`)
        mark.style.setProperty("opacity", `${limit(1 - soft * 1.8)}`)
        mark.style.setProperty("left", `${mix(0, (letters[i + 1] - letters[i] - dot) / 2, soft)}px`)
        letter.style.setProperty("scale", `${mix(0.3, 1, soft)}`)
        letter.style.setProperty("opacity", `${limit(soft * 1.8 - 0.8)}`)
        letter.style.setProperty("filter", soft < 0.7 ? `blur(${(0.7 - soft) * 7}px)` : "none")
      })
    }
    paint(turn.get())
    const stop = turn.on("change", paint)
    const to = shown ? 1 : 0
    const run = animate(turn, to, {
      // Not a spring: its slow end would leave the last letter blurred. Turned
      // round half way, it has less far to go
      duration: 0.12 + 0.26 * Math.abs(to - turn.get()),
      ease: [0.3, 0.1, 0.6, 1],
      onComplete: () => setText(null),
    })
    return () => {
      stop()
      run.stop()
    }
  }, [shown, text, turn, inputRef])

  function toggle() {
    const input = inputRef.current
    if (input) {
      caret.current = document.activeElement === input ? [input.selectionStart, input.selectionEnd] : null
      const now = [...input.value]
      setText(!reduce && now.length > 0 && now.length <= LONGEST ? now : null)
    }
    setShown(!shown)
  }

  const box = React.useRef<HTMLDivElement>(null)
  useContextActions(box, () =>
    props.disabled ? [] : [{ label: t(shown ? "field.hidePassword" : "field.showPassword"), icon: shown ? <EyeOff /> : <Eye />, run: toggle }],
  )

  return (
    <div
      ref={box}
      className={cn(FIELD, BOX, "py-0 pr-1", className)}
      // Typing goes on in the field itself
      onInput={() => {
        look()
        if (text) setText(null)
        if (value !== undefined) setLast(inputRef.current?.value ?? "")
      }}
    >
      <input
        ref={inputRef}
        type={shown ? "text" : "password"}
        className={cn(INNER, text && "[-webkit-text-fill-color:transparent]", gone && WIPING)}
        {...props}
      />
      {gone && (
        <WipeOut key={gone.key} scroll={gone.scroll} placeholder={props.placeholder} done={done} place={gone.place}>
          {shown ? gone.text : <span className={AS_DOT}>{DOT.repeat([...gone.text].length)}</span>}
        </WipeOut>
      )}
      {text && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-3 right-10 flex items-center overflow-hidden whitespace-pre [overflow-clip-margin:4px]"
        >
          <span ref={layer} className="relative block h-[1lh] w-full">
            {text.map((letter, i) => (
              <span key={i} className="absolute left-0 top-0">
                <span className={cn("absolute left-0 top-0", AS_DOT)}>{DOT}</span>
                <span className="absolute left-0 top-0">{letter}</span>
              </span>
            ))}
          </span>
        </span>
      )}
      <button
        type="button"
        aria-label={t(shown ? "field.hidePassword" : "field.showPassword")}
        disabled={props.disabled}
        // The field keeps the focus it has
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggle}
        className={cn(INSIDE_BUTTON, "ml-1 size-8")}
      >
        <EyeIcon crossed={shown} />
      </button>
    </div>
  )
}

/** An eye that blinks as a line is drawn through it, or taken off */
function EyeIcon({ crossed }: { crossed: boolean }) {
  const reduce = useReducedMotion()
  const id = React.useId()
  const line = {
    d: "M3 3 21 21",
    initial: false,
    animate: { pathLength: crossed ? 1 : 0, opacity: crossed ? 1 : 0 },
    transition: reduce ? { duration: 0 } : ({ type: "spring", visualDuration: 0.35, bounce: 0, opacity: { duration: 0.08, delay: crossed ? 0 : 0.2 } } as const),
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4" data-icon="eye" aria-hidden>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect width="24" height="24" fill="#fff" stroke="none" />
        {/* A gap beside the line */}
        <motion.path {...line} stroke="#000" strokeWidth={7} />
      </mask>
      <g mask={`url(#${id})`}>
        <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
        <motion.circle cx={12} cy={12} initial={false} animate={{ r: crossed ? 2.2 : 3 }} transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 16 }} />
      </g>
      <motion.path {...line} />
    </svg>
  )
}
