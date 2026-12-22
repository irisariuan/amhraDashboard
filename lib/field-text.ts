export type TextField = HTMLInputElement | HTMLTextAreaElement

/** Fields that say where their caret and selection are */
export const TEXT_FIELDS =
	'input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="tel"], textarea'

// What makes text wrap and sit the way it does in the field
const COPIED = [
	"boxSizing",
	"borderWidth",
	"borderStyle",
	"padding",
	"fontFamily",
	"fontSize",
	"fontWeight",
	"fontStyle",
	"fontStretch",
	"fontVariantNumeric",
	"fontFeatureSettings",
	"fontKerning",
	"letterSpacing",
	"wordSpacing",
	"lineHeight",
	"textAlign",
	"textIndent",
	"textTransform",
	"tabSize",
] as const

/** Lays the text of a field out again in `copy`, as a field does not say where its own letters are */
export function copyText(field: TextField, copy: HTMLElement) {
	const style = getComputedStyle(field)
	const many = field instanceof HTMLTextAreaElement
	for (const name of COPIED) copy.style[name] = style[name]
	// Without the scrollbar, which takes room from the text but not from the copy
	const bar = field.offsetWidth - field.clientWidth - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth)
	copy.style.width = `${field.offsetWidth - (many ? Math.max(bar, 0) : 0)}px`
	copy.style.whiteSpace = many ? "pre-wrap" : "pre"
	copy.style.overflowWrap = many ? "break-word" : "normal"
	// The last character has no width, so the end of the text has a place too
	copy.textContent = `${field.value}\u200b`
	return { style, text: copy.firstChild! }
}
