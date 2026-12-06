import { describe, expect, it } from "vitest";
import { clampRet, loopEnabled, moodForMove, mulberry32, nextRet, rankRows, RET_MAX, usdAt } from "./runner-chart-logic";

describe("nextRet (the move on a call)", () => {
  it("is bounded to the shared ±15% scale and rounded to 2 decimals", () => {
    expect(RET_MAX).toBe(15);
    for (let call = 0; call < 200; call++) {
      for (const start of [14.9, -14.9]) {
        const r = nextRet(start, 0.9, "bot-3", call);
        expect(Math.abs(r)).toBeLessThanOrEqual(15);
        expect(Math.round(r * 100) / 100).toBe(r);
      }
    }
    expect(clampRet(99)).toBe(15);
    expect(clampRet(-99)).toBe(-15);
  });

  it("is deterministic", () => {
    expect(nextRet(4.2, 0.55, "bot-3", 4)).toBe(nextRet(4.2, 0.55, "bot-3", 4));
  });
});

describe("mulberry32", () => {
  it("is seeded: the same seed gives the same stream, in [0, 1)", () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let i = 0; i < 50; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe("usdAt", () => {
  it("values a $100,000 start with fixed grouping", () => {
    expect(usdAt(0)).toBe("$100,000");
    expect(usdAt(5)).toBe("$105,000");
    expect(usdAt(-15)).toBe("$85,000");
    expect(usdAt(4.2)).toBe("$104,200");
    expect(usdAt(18.2)).toBe("$118,200"); // never clamped: money is the real figure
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

describe("mood and loop", () => {
  it("picks the mood from the bot's own move", () => {
    expect(moodForMove(2)).toBe("o");
    expect(moodForMove(0.5)).toBe("proud");
    expect(moodForMove(0)).toBe("smile");
    expect(moodForMove(-0.5)).toBe("sad");
  });

  it("runs the loop only when visible, on screen and motion is allowed", () => {
    expect(loopEnabled({ motionOK: true, visible: true, hidden: false })).toBe(true);
    expect(loopEnabled({ motionOK: false, visible: true, hidden: false })).toBe(false);
    expect(loopEnabled({ motionOK: true, visible: false, hidden: false })).toBe(false);
    expect(loopEnabled({ motionOK: true, visible: true, hidden: true })).toBe(false);
  });
});
