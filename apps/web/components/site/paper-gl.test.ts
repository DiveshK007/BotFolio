import { describe, expect, it } from "vitest";
import {
  CELL,
  MAX_STEPS,
  RADIUS,
  SPEED,
  STEP,
  TEXEL,
  WIDEN,
  cellGeometry,
  cellHash,
  cellOn,
  ringEnergy,
  decayStep,
  fixedSteps,
  makeRings,
  ringAt,
  ringDone,
  strokeRadius,
  trailGrid,
} from "./paper-gl";

describe("cellGeometry", () => {
  it("keeps a 4 px pitch with a 1 px gap at 1x", () => {
    expect(cellGeometry(1)).toEqual({ pitch: CELL, dot: CELL - 1 });
  });
  it("scales to device px at the 1.5 cap and always leaves a gap", () => {
    const { pitch, dot } = cellGeometry(1.5);
    expect(pitch).toBe(6);
    expect(dot).toBeLessThan(pitch);
    expect(dot).toBeGreaterThan(0);
  });
  it("never collapses below a 2 px pitch", () => {
    expect(cellGeometry(0.1).pitch).toBe(2);
  });
});

describe("trailGrid", () => {
  it("covers the viewport with spare texels for the scroll shift", () => {
    const { cols, rows } = trailGrid(1280, 800);
    expect(cols * TEXEL).toBeGreaterThanOrEqual(1280);
    expect(rows * TEXEL).toBeGreaterThanOrEqual(800 + TEXEL);
  });
});

describe("decayStep", () => {
  it("a full-energy field winks out in under a second of 60 Hz steps", () => {
    let v = 1;
    let steps = 0;
    while (v > 0 && steps < 600) {
      v = decayStep(v, v);
      steps++;
    }
    expect(v).toBe(0);
    expect(steps * STEP).toBeLessThan(1);
    expect(steps * STEP).toBeGreaterThan(0.5);
  });
  it("bleeds energy toward empty neighbours and never goes negative", () => {
    expect(decayStep(1, 0)).toBeLessThan(decayStep(1, 1));
    expect(decayStep(0, 1)).toBeGreaterThan(0);
    expect(decayStep(0, 0)).toBe(0);
  });
});

describe("fixedSteps", () => {
  it("runs one step per 60 Hz frame and carries the remainder", () => {
    expect(fixedSteps(0, STEP).n).toBe(1);
    const half = fixedSteps(0, STEP / 2);
    expect(half.n).toBe(0);
    expect(fixedSteps(half.acc, STEP / 2).n).toBe(1);
  });
  it("runs two steps per 30 Hz frame", () => {
    expect(fixedSteps(0, STEP * 2).n).toBe(2);
  });
  it("caps catch-up after a long frame and drops the backlog", () => {
    expect(fixedSteps(0, 0.1)).toEqual({ n: MAX_STEPS, acc: 0 });
  });
});

describe("strokeRadius", () => {
  it("widens with speed, clamped at full speed", () => {
    expect(strokeRadius(0)).toBe(RADIUS);
    expect(strokeRadius(SPEED)).toBeCloseTo(RADIUS * (1 + WIDEN));
    expect(strokeRadius(SPEED * 10)).toBeCloseTo(RADIUS * (1 + WIDEN));
  });
});

describe("rings", () => {
  const [outer, inner] = makeRings(100, 2000, 10, 1280, 800);

  it("sends two rings, the inner one later and shorter", () => {
    expect(outer.reach).toBe(272); // 0.34 of the short side
    expect(inner.delay).toBeGreaterThan(outer.delay);
    expect(inner.reach).toBeLessThan(outer.reach);
  });
  it("clamps reach on small and huge viewports", () => {
    expect(makeRings(0, 0, 0, 300, 300)[0].reach).toBe(180);
    expect(makeRings(0, 0, 0, 4000, 4000)[0].reach).toBe(340);
  });
  it("expands with ease-out and fades to nothing over its life", () => {
    expect(ringAt(outer, 10)).toBeNull();
    const early = ringAt(outer, 10 + outer.life * 0.25);
    const late = ringAt(outer, 10 + outer.life * 0.75);
    expect(early).not.toBeNull();
    expect(late).not.toBeNull();
    if (!early || !late) return;
    expect(early[2]).toBeGreaterThan(outer.reach * 0.25); // ease-out: past a linear front
    expect(late[2]).toBeGreaterThan(early[2]);
    expect(late[3]).toBeLessThan(early[3]);
    expect(early[1]).toBe(2000); // document y, so the ring scrolls with the page
  });
  it("waits for its delay and is done after delay plus life", () => {
    expect(ringAt(inner, 10 + 0.1)).toBeNull();
    expect(ringDone(inner, 10 + inner.delay + inner.life - 0.01)).toBe(false);
    expect(ringDone(inner, 10 + inner.delay + inner.life + 0.001)).toBe(true);
    expect(ringAt(inner, 10 + inner.delay + inner.life + 0.001)).toBeNull();
  });
});

describe("print", () => {
  it("hashes a cell to a stable value in [0, 1), different per cell and per clock tick", () => {
    const a = cellHash(12, 3400, 0);
    expect(a).toBe(cellHash(12, 3400, 0));
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
    expect(cellHash(13, 3400, 0)).not.toBe(a);
    expect(cellHash(12, 3400, 7)).not.toBe(a);
    const xs = Array.from({ length: 2000 }, (_, i) => cellHash(i % 50, Math.floor(i / 50), 1));
    const mean = xs.reduce((s, v) => s + v, 0) / xs.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });

  it("gives a ring's energy at its front, a faint tail inside it and nothing far outside", () => {
    const front = [100, 100, 50, 1];
    expect(ringEnergy(front, 150, 100)).toBeCloseTo(1.25 + 0.16);
    expect(ringEnergy(front, 120, 100)).toBeGreaterThan(0);
    expect(ringEnergy(front, 120, 100)).toBeLessThan(0.2);
    expect(ringEnergy(front, 300, 100)).toBeLessThan(1e-6);
    expect(ringEnergy([100, 100, 50, 0], 150, 100)).toBe(0);
  });

  it("lights no cell below the energy floor and some cells at full energy", () => {
    expect(cellOn(1, 1, 0, 0.01)).toBe(false);
    const lit = Array.from({ length: 1000 }, (_, i) => cellOn(i, 7, 3, 1)).filter(Boolean).length;
    expect(lit).toBeGreaterThan(250);
    expect(lit).toBeLessThan(550);
  });
});
