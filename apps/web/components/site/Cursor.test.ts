import { describe, expect, it } from "vitest";
import {
  classifyTarget,
  type CursorNode,
  followFactor,
  HOVER_SCALE,
  lerpStep,
  MAX_LABEL,
  pillOverflows,
  PILL_OFFSET,
  SIZE,
  SIZE_HOVER,
} from "./cursor-logic";

/** Tiny stand-in for an element: tag, attributes, optional parent. */
function el(tag: string, attrs: Record<string, string> = {}, parent: CursorNode | null = null): CursorNode {
  return { tagName: tag.toUpperCase(), parentElement: parent, getAttribute: (n) => attrs[n] ?? null };
}

describe("classifyTarget", () => {
  it("is default over plain content and with no target", () => {
    expect(classifyTarget(null)).toEqual({ state: "default", label: "" });
    expect(classifyTarget(el("p", {}, el("div", {}, el("body"))))).toEqual({ state: "default", label: "" });
  });

  it("grows over a, button, [role=button], summary and label, also from a child node", () => {
    for (const t of [el("a"), el("button"), el("div", { role: "button" }), el("summary"), el("label")]) {
      expect(classifyTarget(t).state).toBe("hover");
    }
    expect(classifyTarget(el("span", {}, el("a", { href: "/x" }, el("li")))).state).toBe("hover");
    expect(classifyTarget(el("svg", {}, el("button"))).state).toBe("hover");
  });

  it("treats an empty data-cursor as a plain hover target", () => {
    expect(classifyTarget(el("div", { "data-cursor": "" }))).toEqual({ state: "hover", label: "" });
  });

  it("shows the label from data-cursor on the element or any ancestor", () => {
    expect(classifyTarget(el("div", { "data-cursor": "Open bot" }))).toEqual({ state: "label", label: "Open bot" });
    const card = el("article", { "data-cursor": "  Open bot " });
    expect(classifyTarget(el("img", {}, el("figure", {}, card)))).toEqual({ state: "label", label: "Open bot" });
  });

  it("a label on an ancestor beats a link inside it, and the nearest label wins", () => {
    const outer = el("section", { "data-cursor": "Outer" });
    const inner = el("div", { "data-cursor": "Inner" }, outer);
    expect(classifyTarget(el("a", {}, outer)).label).toBe("Outer");
    expect(classifyTarget(el("span", {}, inner)).label).toBe("Inner");
  });

  it("caps long labels", () => {
    const long = "x".repeat(80);
    expect(classifyTarget(el("div", { "data-cursor": long })).label).toHaveLength(MAX_LABEL);
  });

  it("hides over text inputs, textareas, selects and contenteditable", () => {
    expect(classifyTarget(el("input")).state).toBe("hide");
    expect(classifyTarget(el("input", { type: "email" })).state).toBe("hide");
    expect(classifyTarget(el("input", { type: "SEARCH" })).state).toBe("hide");
    expect(classifyTarget(el("textarea")).state).toBe("hide");
    expect(classifyTarget(el("select")).state).toBe("hide");
    expect(classifyTarget(el("div", { contenteditable: "" })).state).toBe("hide");
    expect(classifyTarget(el("span", {}, el("div", { contenteditable: "true" }))).state).toBe("hide");
  });

  it("does not hide over contenteditable=false or button-like inputs", () => {
    expect(classifyTarget(el("div", { contenteditable: "false" })).state).toBe("default");
    for (const type of ["button", "submit", "checkbox", "radio", "range", "file"]) {
      expect(classifyTarget(el("input", { type })).state).toBe("default");
    }
  });

  it("a text field inside a label stays hidden", () => {
    expect(classifyTarget(el("input", {}, el("label"))).state).toBe("hide");
  });

  it('data-cursor="hide" hides, even on a link or inside a labelled card', () => {
    expect(classifyTarget(el("a", { "data-cursor": "hide" })).state).toBe("hide");
    const card = el("div", { "data-cursor": "Open" });
    expect(classifyTarget(el("div", { "data-cursor": "hide" }, card)).state).toBe("hide");
  });

  it("a label nearer than a contenteditable ancestor wins", () => {
    const editor = el("div", { contenteditable: "true" });
    expect(classifyTarget(el("button", { "data-cursor": "Bold" }, editor)).label).toBe("Bold");
  });

  it("stops on a broken parent chain instead of looping", () => {
    const a = el("div");
    (a as { parentElement: CursorNode | null }).parentElement = a;
    expect(classifyTarget(a).state).toBe("default");
  });
});

describe("lerpStep", () => {
  it("moves a fraction of the gap toward the target", () => {
    expect(lerpStep(0, 100, 0.2)).toBeCloseTo(20);
    expect(lerpStep(100, 0, 0.2)).toBeCloseTo(80);
  });

  it("never overshoots and converges, then snaps so the loop can sleep", () => {
    let x = 0;
    let steps = 0;
    while (x !== 500 && steps < 200) {
      x = lerpStep(x, 500, 0.2);
      expect(x).toBeLessThanOrEqual(500);
      steps++;
    }
    expect(x).toBe(500);
    expect(steps).toBeLessThan(60);
    expect(lerpStep(500, 500, 0.2)).toBe(500);
  });

  it("with k = 1 lands on the target at once", () => {
    expect(lerpStep(3, 900, 1)).toBe(900);
  });
});

describe("followFactor", () => {
  it("is the base factor at 60 fps", () => {
    expect(followFactor(1000 / 60)).toBeCloseTo(0.2);
  });

  it("scales with frame time and stays inside (0, 1)", () => {
    expect(followFactor(1000 / 144)).toBeLessThan(followFactor(1000 / 60));
    expect(followFactor(1000 / 30)).toBeGreaterThan(followFactor(1000 / 60));
    expect(followFactor(10_000)).toBeLessThan(1); // a stalled frame is capped at 64 ms
    expect(followFactor(-5)).toBe(0);
  });

  it("two half-frames equal one full frame", () => {
    const half = followFactor(1000 / 120);
    expect(1 - (1 - half) ** 2).toBeCloseTo(followFactor(1000 / 60));
  });
});

describe("geometry", () => {
  it("grows 28px to 44px by scale", () => {
    expect(SIZE * HOVER_SCALE).toBeCloseTo(SIZE_HOVER);
  });

  it("flips the pill only near the right or bottom edge", () => {
    expect(pillOverflows(100, 90, 1000)).toBe(false);
    expect(pillOverflows(1000 - PILL_OFFSET - 90 - 8, 90, 1000)).toBe(false);
    expect(pillOverflows(1000 - PILL_OFFSET - 90 - 7, 90, 1000)).toBe(true);
  });
});
