/** Pure parts of SmoothScroll (no DOM, no React), so they run under plain vitest. */

/** Reference values from the owner's portfolio (dijobenelen.netlify.app). Touch stays native. */
export const LENIS_OPTIONS = {
  lerp: 0.11,
  smoothWheel: true,
  wheelMultiplier: 0.9,
  syncTouch: false,
  // Elements with overflow:auto|scroll that can really scroll keep the native wheel (tables, lists, code blocks).
  allowNestedScroll: true,
  autoRaf: false,
} as const;

/** Anchor glide from the reference: 1.3 s, ease-out quart. */
export const ANCHOR_DURATION = 1.3;
export const anchorEase = (t: number): number => 1 - (1 - t) ** 4;

export const HEADER_FALLBACK = 104;

/** Pure touch devices (no hover, coarse pointer) get no Lenis at all: zero listeners, native scroll. */
export const TOUCH_ONLY_QUERY = "(hover: none) and (pointer: coarse)";

/** Wheel over these stays native. Overflow scrollers are covered by allowNestedScroll. */
export const NATIVE_SCROLL_SELECTOR = "[data-lenis-prevent],dialog,[role=dialog],[aria-modal=true],[role=listbox],textarea,pre";

/** Header height in px from the raw `--header-h` custom property ("72px", " 72px", ""), else the fallback. */
export function headerOffset(raw: string | null | undefined, fallback: number = HEADER_FALLBACK): number {
  const n = Number.parseFloat(raw ?? "");
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * The target id when `href` points at an anchor on the page we are already on ("#id", "/#id" while on "/", "/about#id"
 * while on "/about"). Null for anything else: other page, query string, no hash, and a bare "#" (a dummy href that
 * scripts handle themselves).
 */
export function samePageHash(href: string | null | undefined, pathname: string): string | null {
  if (!href) return null;
  const i = href.indexOf("#");
  if (i < 0) return null;
  const path = href.slice(0, i);
  if (path !== "" && path !== pathname) return null;
  const raw = href.slice(i + 1);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** A click the browser would treat as a plain in-tab navigation: primary button, no modifier, not handled yet. */
export function isPlainLeftClick(e: Pick<MouseEvent, "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey" | "defaultPrevented">): boolean {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !e.defaultPrevented;
}

const clipsViewport = (v: string): boolean => v === "hidden" || v === "clip";

/**
 * True when the page cannot scroll: the preloader is up, or the overflow that reaches the viewport is hidden/clip.
 * Per CSS, <html> overflow wins unless it is `visible`, then <body>'s propagates. Values are computed overflow-y.
 */
export function isViewportLocked(htmlOverflowY: string, bodyOverflowY: string, preloading: boolean): boolean {
  return preloading || clipsViewport(htmlOverflowY !== "visible" ? htmlOverflowY : bodyOverflowY);
}
