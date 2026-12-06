import { describe, expect, it } from "vitest";
import {
  ANCHOR_DURATION,
  anchorEase,
  HEADER_FALLBACK,
  headerOffset,
  isPlainLeftClick,
  isViewportLocked,
  LENIS_OPTIONS,
  NATIVE_SCROLL_SELECTOR,
  samePageHash,
} from "./smooth-scroll-logic";

describe("reference values", () => {
  it("matches the portfolio's Lenis setup and keeps touch native", () => {
    expect(LENIS_OPTIONS).toMatchObject({ lerp: 0.11, smoothWheel: true, wheelMultiplier: 0.9, syncTouch: false, autoRaf: false });
    expect(ANCHOR_DURATION).toBe(1.3);
  });

  it("anchorEase runs 0 to 1, monotonic, ease-out quart", () => {
    expect(anchorEase(0)).toBe(0);
    expect(anchorEase(1)).toBe(1);
    expect(anchorEase(0.5)).toBeCloseTo(1 - 0.5 ** 4);
    let prev = -1;
    for (let t = 0; t <= 1; t += 0.05) {
      const v = anchorEase(t);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it("lets native wheel through dialogs, listboxes and opted-out nodes", () => {
    for (const s of ["[data-lenis-prevent]", "[role=dialog]", "[role=listbox]", "textarea", "pre"]) {
      expect(NATIVE_SCROLL_SELECTOR).toContain(s);
    }
  });
});

describe("headerOffset", () => {
  it("reads the --header-h custom property", () => {
    expect(headerOffset("72px")).toBe(72);
    expect(headerOffset(" 96.5px ")).toBe(96.5);
  });

  it("falls back to 104 when the variable is missing or unusable", () => {
    expect(headerOffset("")).toBe(HEADER_FALLBACK);
    expect(headerOffset(null)).toBe(104);
    expect(headerOffset(undefined)).toBe(104);
    expect(headerOffset("auto")).toBe(104);
    expect(headerOffset("-5px")).toBe(104);
    expect(headerOffset("", 80)).toBe(80);
  });
});

describe("samePageHash", () => {
  it("accepts a bare hash on any page", () => {
    expect(samePageHash("#how", "/")).toBe("how");
    expect(samePageHash("#how", "/about")).toBe("how");
  });

  it("accepts /#id only while on the home page", () => {
    expect(samePageHash("/#arena", "/")).toBe("arena");
    expect(samePageHash("/#arena", "/about")).toBeNull();
  });

  it("accepts a link to the current path plus hash", () => {
    expect(samePageHash("/proof#replay", "/proof")).toBe("replay");
    expect(samePageHash("/proof#replay", "/")).toBeNull();
  });

  it("ignores other pages, queries, no hash and the dummy # href", () => {
    expect(samePageHash("/about", "/")).toBeNull();
    expect(samePageHash("/?a=1#x", "/")).toBeNull();
    expect(samePageHash("https://example.com/#x", "/")).toBeNull();
    expect(samePageHash("#", "/")).toBeNull();
    expect(samePageHash("/#", "/")).toBeNull();
    expect(samePageHash("", "/")).toBeNull();
    expect(samePageHash(null, "/")).toBeNull();
  });

  it("decodes percent escapes and survives malformed ones", () => {
    expect(samePageHash("#caf%C3%A9", "/")).toBe("café");
    expect(samePageHash("#bad%E0%A4%A", "/")).toBe("bad%E0%A4%A");
  });
});

describe("isPlainLeftClick", () => {
  const base = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
  it("is true for a plain primary click", () => {
    expect(isPlainLeftClick(base)).toBe(true);
  });
  it("is false for other buttons, modifiers and handled events", () => {
    expect(isPlainLeftClick({ ...base, button: 1 })).toBe(false);
    expect(isPlainLeftClick({ ...base, metaKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, ctrlKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, shiftKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, altKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, defaultPrevented: true })).toBe(false);
  });
});

describe("isViewportLocked", () => {
  it("is false for a normal page", () => {
    expect(isViewportLocked("visible", "visible", false)).toBe(false);
    expect(isViewportLocked("auto", "visible", false)).toBe(false);
  });

  it("is true while the preloader is up, whatever the computed styles say", () => {
    expect(isViewportLocked("visible", "visible", true)).toBe(true);
  });

  it("is true when the html overflow that reaches the viewport is hidden or clip", () => {
    expect(isViewportLocked("hidden", "visible", false)).toBe(true);
    expect(isViewportLocked("clip", "visible", false)).toBe(true);
  });

  it("uses body overflow only when html is visible (drawer and attract overlay lock body)", () => {
    expect(isViewportLocked("visible", "hidden", false)).toBe(true);
    expect(isViewportLocked("visible", "clip", false)).toBe(true);
    // html overflow:auto wins, so a hidden body no longer locks the viewport
    expect(isViewportLocked("auto", "hidden", false)).toBe(false);
  });
});
