import { describe, expect, it } from "vitest";
import {
  activeIndex,
  BAYER8,
  bayer,
  drumPose,
  flatPose,
  LIST_FLOOR,
  listItemLook,
  listOffset,
  pickVariant,
  progressAt,
  springStep,
  type Spring,
} from "./how-drum-logic";

describe("progressAt / activeIndex", () => {
  it("is 0 until the runway reaches the header, then one step per stepPx, clamped to n-1", () => {
    expect(progressAt(500, 104, 648, 6)).toBe(0);
    expect(progressAt(104, 104, 648, 6)).toBe(0);
    expect(progressAt(104 - 648 * 2.5, 104, 648, 6)).toBeCloseTo(2.5);
    expect(progressAt(-1e5, 104, 648, 6)).toBe(5);
    expect(progressAt(0, 104, 0, 6)).toBe(0);
  });
  it("rounds to the nearest step", () => {
    expect(activeIndex(2.49, 6)).toBe(2);
    expect(activeIndex(2.5, 6)).toBe(3);
    expect(activeIndex(9, 6)).toBe(5);
  });
});

describe("springStep", () => {
  it("settles on the target without a visible overshoot", () => {
    const s: Spring = { x: 0, v: 0 };
    let max = 0;
    let settled = false;
    for (let f = 0; f < 600 && !settled; f++) {
      settled = springStep(s, 1, 1 / 60);
      max = Math.max(max, s.x);
    }
    expect(settled).toBe(true);
    expect(s.x).toBe(1);
    expect(max).toBeLessThan(1.005);
  });
  it("is frame-rate independent enough: a 20 fps run lands where a 60 fps run does", () => {
    const a: Spring = { x: 0, v: 0 };
    const b: Spring = { x: 0, v: 0 };
    for (let f = 0; f < 12; f++) springStep(a, 3, 1 / 60);
    for (let f = 0; f < 4; f++) springStep(b, 3, 1 / 20);
    expect(b.x).toBeCloseTo(a.x, 2);
  });
});

describe("drumPose", () => {
  const still = { x: 0, y: 0 };
  it("squares the plate in focus to the viewer and pulls it forward", () => {
    const p = drumPose(2, 2, 500, still, 0);
    expect(p.rx).toBe(0);
    expect(p.ry).toBeCloseTo(0);
    expect(p.y).toBe(0);
    expect(p.z).toBeCloseTo(30);
    expect(p.alpha).toBe(1);
  });
  it("sends later plates under the bottom and earlier ones over the top, symmetrically", () => {
    const next = drumPose(3, 2, 500, still, 0);
    const prev = drumPose(1, 2, 500, still, 0);
    expect(next.y).toBeGreaterThan(0);
    expect(prev.y).toBeCloseTo(-next.y);
    expect(next.z).toBeLessThan(0);
    expect(next.rx).toBeCloseTo(0.6);
  });
  it("fades plates past about 1.4 rad and only the focused plate follows the pointer", () => {
    expect(drumPose(5, 0, 500, still, 0).alpha).toBe(0);
    const tilt = { x: 0.08, y: 0.05 };
    expect(drumPose(0, 0, 500, tilt, 0).ry).toBeCloseTo(0.08);
    expect(drumPose(1, 0, 500, tilt, 0).ry).toBeCloseTo(-0.2);
  });
  it("bows the plate in focus less than the ones in flight", () => {
    expect(drumPose(0, 0, 500, still, 10).bow).toBeCloseTo(4);
    expect(drumPose(2, 0, 500, still, 10).bow).toBeCloseTo(10);
  });
});

describe("flatPose", () => {
  it("rests the current plate, stacks the next three and flies past ones up and left", () => {
    expect(flatPose(2, 2, 6, 900)).toMatchObject({ tx: 0, ty: 0, rot: 0, scale: 1, alpha: 1 });
    const behind = flatPose(4, 2, 6, 900);
    expect(behind.tx).toBe(36);
    expect(behind.scale).toBeCloseTo(0.92);
    const gone = flatPose(0, 2, 6, 900);
    expect(gone.ty).toBeCloseTo(-1530);
    expect(gone.alpha).toBe(0);
    expect(flatPose(0, 2, 6, 900).z).toBeGreaterThan(flatPose(5, 2, 6, 900).z);
  });
});

describe("listOffset / listItemLook", () => {
  const centres = [20, 70, 120, 170, 220, 270];
  it("centres the active item, and the point between two items mid-step", () => {
    expect(listOffset(centres, 0, 400)).toBe(180);
    expect(listOffset(centres, 2.5, 400)).toBe(200 - 145);
    expect(listOffset(centres, 5, 400)).toBe(200 - 270);
    expect(listOffset([], 1, 400)).toBe(0);
  });
  it("fades with distance but never below the contrast floor", () => {
    expect(listItemLook(3, 3)).toEqual({ opacity: 1, scale: 1 });
    expect(listItemLook(4, 3).opacity).toBeCloseTo(0.72);
    expect(listItemLook(0, 5).opacity).toBe(LIST_FLOOR);
    expect(listItemLook(0, 5).scale).toBeCloseTo(0.895);
  });
});

describe("bayer", () => {
  it("builds the classic 2x2 and a full 8x8 permutation of k/64", () => {
    expect(bayer(2)).toEqual([0, 0.5, 0.75, 0.25]);
    expect(BAYER8).toHaveLength(64);
    expect([...BAYER8].sort((a, b) => a - b)).toEqual(Array.from({ length: 64 }, (_, k) => k / 64));
  });
  it("spreads neighbours apart (adjacent cells in the first row at least 1/4 apart)", () => {
    for (let x = 0; x < 7; x++) expect(Math.abs(BAYER8[x] - BAYER8[x + 1])).toBeGreaterThanOrEqual(0.25);
  });
});

describe("pickVariant", () => {
  const ok = { wide: true, motionOK: true, saveData: false, webgl: true };
  it("uses the drum only when everything allows it", () => {
    expect(pickVariant(ok)).toBe("drum");
    expect(pickVariant({ ...ok, webgl: false })).toBe("flat");
  });
  it("falls back to cards on narrow or short screens, reduced motion and data saver", () => {
    expect(pickVariant({ ...ok, wide: false })).toBe("cards");
    expect(pickVariant({ ...ok, motionOK: false })).toBe("cards");
    expect(pickVariant({ ...ok, saveData: true })).toBe("cards");
  });
});
