// What the text fields and the popups in them share

// Dark field; on focus its edge turns into the icon's rainbow with a soft glow.
// Phones get 16px text: iOS zooms the whole page into any smaller field on focus
export const FIELD =
  "amhra-edge-focus w-full rounded-lg border border-ink/10 bg-field px-3 py-2 text-base text-zinc-100 transition-[border-color,box-shadow] duration-150 [--amhra-fill:var(--color-field)] sm:text-sm placeholder:text-zinc-400 hover:border-ink/20 focus-visible:border-transparent focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50"

// The same look on a box with the input and its buttons inside
export const BOX = "relative flex h-10 items-center has-[>input:focus-visible]:border-transparent has-[>input:disabled]:cursor-not-allowed has-[>input:disabled]:opacity-50"
export const INNER =
  "h-full min-w-0 flex-1 bg-transparent outline-hidden [text-align:inherit] placeholder:text-zinc-400 disabled:cursor-not-allowed"
export const INSIDE_BUTTON =
  "amhra-icon-button grid shrink-0 place-items-center rounded-sm text-zinc-400 transition-colors duration-150 hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300/60 disabled:pointer-events-none"

/** Which edges a field shows once it has been filled in and left; both unless turned off */
export interface Edges {
  /** Red when what is in it is wrong, by its own rules (`required`, `min`, `type="email"`…) or `aria-invalid` */
  showInvalid?: boolean
  /** Green when it is right. Only where something is checked at all */
  showValid?: boolean
}

/** For the input itself; the colours are in app/amhra-ui.css */
export const edges = ({ showInvalid = true, showValid = true }: Edges) => ({
  "data-no-invalid": showInvalid ? undefined : true,
  "data-no-valid": showValid ? undefined : true,
})

/** Writes into a field the way typing does, so `onChange` hears of it */
export function write(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
}
