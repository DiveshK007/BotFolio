import { describe, expect, it } from "vitest";
import {
  advance, clampRet, feetY, gridStep, laneMax, loopEnabled, pathYAt, moodForMove, nextRet, PET_FEET_PX, pathD, petTopFor, PET_X, rankRows, SAMPLES, seriesFor,
  slopeNorm, SLOT_X, TRACK_H, usdAt, PET_PX,
} from "./runner-chart-logic";

describe("seriesFor (example history)", () => {
  it("is deterministic for the same racer", () => {
    expect(seriesFor("bot-3", 0.55, 4.2)).toEqual(seriesFor("bot-3", 0.55, 4.2));
  });

  it("starts at 0 (season start) and ends exactly at the racer's return", () => {
    const s = seriesFor("bot-12", 0.25, 3.42);
    expect(s).toHaveLength(SAMPLES);
    expect(s[0]).toBe(0);
    expect(s[s.length - 1]).toBe(3.42);
  });

  it("stays inside the chart domain even for a deep loss", () => {
    const s = seriesFor("bot-7", 0.9, -12.4);
    expect(Math.min(...s)).toBeGreaterThanOrEqual(-14);
    expect(Math.max(...s)).toBeLessThanOrEqual(14);
    expect(s[s.length - 1]).toBe(-12.4);
  });
});

describe("advance (one call slides the window)", () => {
  it("keeps the length and season start, drops the oldest later samples and ends exactly at the new return", () => {
    const prev = seriesFor("bot-1", 0.12, 1.85);
    const next = advance(prev, "bot-1", 1, 0.12, 2.1);
    expect(next).toHaveLength(SAMPLES);
    expect(next[0]).toBe(0);
    expect(next.slice(1, SAMPLES - 4)).toEqual(prev.slice(5));
    expect(next[next.length - 1]).toBe(2.1);
  });

  it("keeps sample 0 at season start after many calls", () => {
    let h = seriesFor("bot-4", 0.5, 3);
    for (let c = 1; c <= 30; c++) h = advance(h, "bot-4", c, 0.5, nextRet(h[h.length - 1], 0.5, "bot-4", c));
    expect(h[0]).toBe(0);
    expect(h).toHaveLength(SAMPLES);
  });

  it("is deterministic for the same call index", () => {
    const prev = seriesFor("bot-2", 0.18, 0.95);
    expect(advance(prev, "bot-2", 5, 0.18, 1.0)).toEqual(advance(prev, "bot-2", 5, 0.18, 1.0));
  });
});

describe("nextRet (the move on a call)", () => {
  it("is bounded to the chart domain and rounded to 2 decimals", () => {
    for (let call = 0; call < 200; call++) {
      const r = nextRet(13.9, 0.9, "bot-3", call);
      expect(r).toBeLessThanOrEqual(14);
      expect(Math.round(r * 100) / 100).toBe(r);
    }
  });

  it("is deterministic", () => {
    expect(nextRet(4.2, 0.55, "bot-3", 4)).toBe(nextRet(4.2, 0.55, "bot-3", 4));
  });
});

describe("return to position mapping", () => {
  it("is monotonic: a higher return sits higher (smaller y)", () => {
    let prev = Infinity;
    for (let r = -14; r <= 14; r += 0.5) {
      const y = feetY(r);
      expect(y).toBeLessThanOrEqual(prev);
      prev = y;
    }
  });

  it("maps -14 to the floor and +14 to the ceiling of the 168 px lane", () => {
    expect(feetY(-14)).toBe(158);
    expect(feetY(14)).toBe(84);
    expect(feetY(0)).toBe(121);
  });

  it("clamps outside the domain", () => {
    expect(feetY(40)).toBe(feetY(14));
    expect(feetY(-40)).toBe(feetY(-14));
    expect(clampRet(99)).toBe(14);
  });

  it("keeps the whole pet inside the lane at both ends", () => {
    expect(petTopFor(14)).toBeGreaterThanOrEqual(0);
    expect(petTopFor(-14) + PET_FEET_PX).toBeLessThanOrEqual(TRACK_H);
  });

  it("draws the pet inside the 56-72 px spec (antenna tip at viewBox y 1 to feet at 92.6)", () => {
    const tall = ((92.6 - 1) / 99) * PET_PX;
    expect(tall).toBeGreaterThanOrEqual(56);
    expect(tall).toBeLessThanOrEqual(72);
  });

  it("puts the path's last point under the pet", () => {
    const d = pathD([0, 1, 2]);
    expect(d.endsWith(`L${PET_X.toFixed(1)} ${feetY(2).toFixed(1)}`)).toBe(true);
    expect(d.startsWith(`M0.0 ${feetY(0).toFixed(1)}`)).toBe(true);
  });

  it("returns an empty path for fewer than two samples (no NaN)", () => {
    expect(pathD([5])).toBe("");
    expect(pathD([])).toBe("");
  });

  it("widens the domain when asked, so live returns past 14% stay apart", () => {
    expect(feetY(18, 42)).not.toBe(feetY(42, 42));
    expect(feetY(42, 42)).toBe(feetY(14));
    expect(feetY(0, 42)).toBe(feetY(0));
  });

  it("per-lane scale: +4.2% sits well clear of the centre line, with an 8% floor and 2% steps (QA-2)", () => {
    expect(laneMax(4.2, [0, 2, 4.2])).toBe(8);
    expect(laneMax(-12.4, [0, -6, -12.4])).toBe(16);
    expect(laneMax(0, null)).toBe(8);
    expect(feetY(0) - feetY(4.2, laneMax(4.2, null))).toBeGreaterThan(15);
    for (const m of [8, 16, 18, 20, 50]) expect(gridStep(m)).toBeLessThan(m);
    expect(gridStep(8)).toBe(5);
    expect(gridStep(50)).toBe(25);
    expect(gridStep(16)).toBe(10);
  });

  it("finds the feet on the drawn path between samples (where a running pet stands)", () => {
    const path = [0, 2, 4];
    expect(pathYAt(path, 0, 8)).toBe(feetY(0, 8));
    expect(pathYAt(path, PET_X, 8)).toBe(feetY(4, 8));
    expect(pathYAt(path, PET_X * 0.75, 8)).toBeCloseTo(feetY(3, 8), 6);
    expect(pathYAt([5], 100, 8)).toBe(feetY(5, 8));
  });

  it("moves the line by one slot per call in track units", () => {
    expect(SLOT_X).toBeCloseTo((4 / (SAMPLES - 1)) * PET_X, 6);
  });
});

describe("usdAt", () => {
  it("values a $100,000 start with fixed grouping", () => {
    expect(usdAt(0)).toBe("$100,000");
    expect(usdAt(5)).toBe("$105,000");
    expect(usdAt(-15)).toBe("$85,000");
    expect(usdAt(4.2)).toBe("$104,200");
    expect(usdAt(14)).toBe("$114,000");
  });
});

describe("rankRows", () => {
  it("orders by return, highest first, ties by id", () => {
    const ranked = rankRows([
      { id: "b", ret: 1 }, { id: "a", ret: 1 }, { id: "c", ret: 4 }, { id: "d", ret: -2 },
    ]);
    expect(ranked.map(r => r.id)).toEqual(["c", "a", "b", "d"]);
  });
});

describe("mood and slope", () => {
  it("picks the mood from the bot's own move", () => {
    expect(moodForMove(2)).toBe("o");
    expect(moodForMove(0.5)).toBe("proud");
    expect(moodForMove(0)).toBe("smile");
    expect(moodForMove(-0.5)).toBe("sad");
  });

  it("is zero without a history (live mode never invents a trend)", () => {
    expect(slopeNorm(null)).toBe(0);
    expect(slopeNorm([3])).toBe(0);
  });

  it("is positive when the recent history rises and bounded", () => {
    expect(slopeNorm([0, 1, 2, 3, 4, 5, 6])).toBe(1);
    expect(slopeNorm([0, -0.2, -0.4, -0.6, -0.8])).toBeLessThan(0);
  });

  it("runs the loop only when visible, on screen and motion is allowed", () => {
    expect(loopEnabled({ motionOK: true, visible: true, hidden: false })).toBe(true);
    expect(loopEnabled({ motionOK: false, visible: true, hidden: false })).toBe(false);
    expect(loopEnabled({ motionOK: true, visible: false, hidden: false })).toBe(false);
    expect(loopEnabled({ motionOK: true, visible: true, hidden: true })).toBe(false);
  });
});
