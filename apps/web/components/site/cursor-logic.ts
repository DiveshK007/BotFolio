/** Pure parts of Cursor (no DOM, no React), so they run under plain vitest. */

/** hover = grows to 44px, label = becomes a pill, hide = fades out so the native I-beam leads. */
export type CursorState = "default" | "hover" | "label" | "hide";
export type CursorTarget = { state: CursorState; label: string };

/** The bits of an Element that classification reads. Real elements satisfy it. */
export type CursorNode = {
  tagName: string;
  parentElement: CursorNode | null;
  getAttribute(name: string): string | null;
};

/** Fine pointers only: touch and pen-on-phone never see a follower. */
export const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

export const SIZE = 28;
export const SIZE_HOVER = 44;
/** Scale that takes the 28px circle to 44px (the follower only ever animates transform). */
export const HOVER_SCALE = SIZE_HOVER / SIZE;
export const PRESSED_SCALE = 0.85;
export const MAX_LABEL = 32;
/** Pill sits this far down and right of the pointer so the native arrow stays readable. */
export const PILL_OFFSET = 18;

const NON_TEXT_INPUTS = new Set(["button", "submit", "reset", "checkbox", "radio", "range", "file", "image", "color"]);
const INTERACTIVE_TAGS = new Set(["a", "button", "summary", "label"]);
const MAX_DEPTH = 40;

const DEFAULT: CursorTarget = { state: "default", label: "" };
const HOVER: CursorTarget = { state: "hover", label: "" };
const HIDE: CursorTarget = { state: "hide", label: "" };

function isTextField(n: CursorNode, tag: string): boolean {
  if (tag === "textarea" || tag === "select") return true;
  if (tag === "input") return !NON_TEXT_INPUTS.has((n.getAttribute("type") ?? "text").toLowerCase());
  const ce = n.getAttribute("contenteditable");
  return ce !== null && ce.toLowerCase() !== "false";
}

/**
 * Which follower state the pointer is over. Walks from the element under the pointer up to the root and stops at the
 * first decisive node, nearest first:
 *  - data-cursor="hide": hide. data-cursor="Some label": label pill. data-cursor="" : plain hover.
 *  - text input, textarea, select, [contenteditable]: hide (the native I-beam leads).
 *  - a, button, [role=button], summary, label: hover, unless an ancestor carries a data-cursor label.
 */
export function classifyTarget(start: CursorNode | null): CursorTarget {
  let interactive = false;
  let n = start;
  for (let depth = 0; n && depth < MAX_DEPTH; depth++, n = n.parentElement) {
    const tag = n.tagName.toLowerCase();
    const dc = n.getAttribute("data-cursor");
    if (dc !== null) {
      const label = dc.trim();
      if (label === "hide") return HIDE;
      if (label) return { state: "label", label: label.slice(0, MAX_LABEL) };
      interactive = true;
    }
    if (isTextField(n, tag)) return HIDE;
    if (INTERACTIVE_TAGS.has(tag) || n.getAttribute("role") === "button") interactive = true;
  }
  return interactive ? HOVER : DEFAULT;
}

/** One lerp step toward the target; snaps once within 0.05px so the loop can sleep. Never overshoots (0 < k <= 1). */
export function lerpStep(current: number, target: number, k: number): number {
  const d = target - current;
  return Math.abs(d) < 0.05 ? target : current + d * k;
}

/** Per-frame follow factor: `base` at 60 fps, scaled by the real frame time so 144 Hz and 30 Hz feel the same. */
export function followFactor(dtMs: number, base = 0.2): number {
  const frames = Math.min(Math.max(dtMs, 0), 64) / (1000 / 60);
  return 1 - (1 - base) ** frames;
}

/** True when the pill (offset down-right of the pointer) would run past the viewport edge, so it should flip to the other side. */
export function pillOverflows(pointer: number, pillSize: number, viewport: number): boolean {
  return pointer + PILL_OFFSET + pillSize + 8 > viewport;
}
