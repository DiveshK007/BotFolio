import { describe, expect, it } from "vitest";
import { runnerSvg, runnerUid, STAND, traitsForBot } from "./runner-art";
import { mulberry32 } from "./runner-chart-logic";
import {
  assignProps, boxH, callSummary, climbMs, feetPx, FEET_FRAC, GEO, moveKind, offScale, pickIdle, placeBubble, plankW, PROPS, ptsText,
  rectsOverlap, restMood, restsAsleep, SCALE, signFit, signText, slideMs, yPct, type Rect,
} from "./playground-logic";

describe("shared scale", () => {
  it("maps ±15 to the plot edges and 0 to the rail, monotonic, clamped past the scale", () => {
    expect(SCALE).toBe(15);
    expect(yPct(15)).toBe(0);
    expect(yPct(0)).toBe(50);
    expect(yPct(-15)).toBe(100);
    expect(yPct(40)).toBe(0);
    expect(yPct(-40)).toBe(100);
    let prev = -Infinity;
    for (let r = 15; r >= -15; r -= 0.25) { expect(yPct(r)).toBeGreaterThan(prev); prev = yPct(r); }
  });

  it("flags only returns beyond ±15 as off scale", () => {
    expect(offScale(15)).toBeNull();
    expect(offScale(-15)).toBeNull();
    expect(offScale(15.01)).toBe("up");
    expect(offScale(-15.01)).toBe("down");
  });

  it("formats signed values with the real minus sign and never drops the unit", () => {
    expect(signText(4.2)).toBe("+4.20%");
    expect(signText(-12.4)).toBe("−12.40%");
    expect(ptsText(0.52)).toBe("+0.52 pts");
    expect(ptsText(-0.31)).toBe("−0.31 pts");
  });
});

describe("rest honesty: the pet's sole sits on its ledge", () => {
  it("sole y equals ledge top y for every return, on both breakpoints; up bots above the rail, down bots below", () => {
    for (const G of [GEO.wide, GEO.narrow]) {
      const plotH = G.stageH - G.plotTop - G.plotBot, rail = G.plotTop + plotH / 2;
      for (let r = -15; r <= 15; r += 0.25) {
        const ledge = G.plotTop + (yPct(r) / 100) * plotH;
        const petTop = ledge - (G.pet * 95.5) / 96; // the CSS: top: calc(var(--ledge) - var(--pet) * 95.5 / 96)
        expect(petTop + boxH(G.pet) * FEET_FRAC).toBeCloseTo(ledge, 9);
        if (r > 0) expect(ledge).toBeLessThan(rail);
        if (r < 0) expect(ledge).toBeGreaterThan(rail);
      }
    }
  });

  it("puts the sole line where runnerSvg draws its ground (viewBox 0 -3 96 99, contact shadow at y 92.5)", () => {
    const svg = runnerSvg(traitsForBot({ id: 3 }), runnerUid("3", 0), "smile", STAND);
    expect(svg).toContain('viewBox="0 -3 96 99"');
    expect(svg).toContain('cy="92.5"');
    expect(FEET_FRAC).toBeCloseTo((92.5 + 3) / 99, 12);
    expect(feetPx(112)).toBeCloseTo((112 * 95.5) / 96, 9);
  });

  it("keeps pets at least 88 px tall on desktop and 64 px on a phone (antenna-less head top at y 15, sole 95.2)", () => {
    expect(((95.2 - 15) / 99) * boxH(GEO.wide.pet)).toBeGreaterThanOrEqual(88);
    expect(((95.2 - 15) / 99) * boxH(GEO.narrow.pet)).toBeGreaterThanOrEqual(64);
  });
});

describe("signFit (phone ledge text)", () => {
  it("fits its plank, never drops the sign or the %", () => {
    for (const pw of [40, 42, 49, 55, 60, 132]) {
      for (const r of [0.01, -0.01, 4.2, -4.2, 12.4, -12.4, 18.2, -18.2]) {
        const f = signFit(pw, r, 3);
        expect(f.text.length * 0.6 * f.px + 6).toBeLessThanOrEqual(pw);
        expect(f.text).toMatch(r >= 0 ? /^(\d·)?\+/ : /^(\d·)?−/);
        expect(f.text).toContain("%");
      }
    }
    expect(signFit(60, 4.2, 1).text).toBe("1·+4.20%");
    expect(signFit(60, 18.2, 1).text).toContain("▲");
  });
});

describe("assignProps", () => {
  it("gives six bots six different props, deterministic and order-independent", () => {
    const ids = ["3", "12", "1", "2", "7", "99"];
    const a = assignProps(ids);
    expect(new Set(Object.values(a)).size).toBe(6);
    expect(assignProps([...ids].reverse())).toEqual(a);
    expect(assignProps(ids)).toEqual(a);
    for (const v of Object.values(a)) expect(PROPS).toContain(v);
  });
});

describe("pickIdle (seeded scheduler)", () => {
  it("gives the same sequence for the same seed", () => {
    const run = () => { const rng = mulberry32(1234); return Array.from({ length: 40 }, () => pickIdle(rng, { mood: "smile", ret: 1.85, prop: "ball" })); };
    expect(run()).toEqual(run());
  });

  it("puts a deep loser to sleep most of the time, and every duration is finite and positive", () => {
    const rng = mulberry32(7);
    let sleeps = 0;
    for (let i = 0; i < 1000; i++) {
      const p = pickIdle(rng, { mood: "sad", ret: -12.4, prop: "lantern" });
      if (p.kind === "sleep") sleeps++;
      expect(Number.isFinite(p.durMs) && p.durMs > 0).toBe(true);
    }
    expect(sleeps).toBeGreaterThanOrEqual(600);
    for (const prop of PROPS) for (let i = 0; i < 200; i++) {
      const p = pickIdle(rng, { mood: "proud", ret: 4.2, prop });
      expect(Number.isFinite(p.durMs) && p.durMs > 0).toBe(true);
      expect(p.kind).not.toBe("stand"); // proud bots trade the stand slot for a hop
      if (p.kind === "walk") expect([1, -1]).toContain(p.dir);
    }
  });

  it("shows the rest mood before the first call", () => {
    expect(restMood(-12.4)).toBe("sad");
    expect(restMood(4.2)).toBe("proud");
    expect(restMood(1.85)).toBe("smile");
  });

  it("sleeps only sad bots far down, so SSR, reduced motion and the loop agree", () => {
    expect(restsAsleep(-4.5, restMood(-4.5))).toBe(false); // a -4.5% bot at rest smiles, so it stays awake
    expect(restsAsleep(-12.4, "proud")).toBe(false); // a deep loser that gained on the call cheers, not sleeps
    expect(restsAsleep(-12.4, "sad")).toBe(true);
    expect(restsAsleep(-3.9, "sad")).toBe(false);
    const rng = mulberry32(1);
    for (let j = 0; j < 50; j++) expect(pickIdle(rng, { mood: "proud", ret: -12.4, prop: "ball" }).kind).not.toBe("sleep");
  });
});

describe("call moves", () => {
  it("hops small moves, climbs rises, slides falls", () => {
    expect(moveKind(9.9, false)).toBe("hop");
    expect(moveKind(-9.9, false)).toBe("hop");
    expect(moveKind(10, false)).toBe("climb");
    expect(moveKind(-10, false)).toBe("slide");
    expect(moveKind(7, true)).toBe("climb");
    expect(moveKind(6.9, true)).toBe("hop");
  });

  it("clamps climb and slide durations", () => {
    expect(climbMs(0)).toBe(520);
    expect(climbMs(-500)).toBe(1500);
    expect(climbMs(40)).toBe(740);
    expect(slideMs(0)).toBe(380);
    expect(slideMs(500)).toBe(900);
  });

  it("writes the one-line call summary", () => {
    expect(callSummary(1, [
      { name: "Momentum Max", move: 0.52 }, { name: "AlphaWolf", move: 1.55 }, { name: "Steady Sam", move: 0.1 },
      { name: "Gold Granny", move: -0.15 }, { name: "Gold Guru", move: -0.31 },
    ])).toBe("Call 1: 2 up, 1 down, 2 flat. Biggest move: AlphaWolf, +1.55 pts.");
    expect(callSummary(3, [{ name: "A", move: -2 }])).toBe("Call 3: 0 up, 1 down, 0 flat. Biggest move: A, −2.00 pts.");
  });
});

describe("placeBubble (property test)", () => {
  it("never overlaps another bubble, a sign, the crown or a hop apex, stays on stage, and in its column on desktop", () => {
    const rng = mulberry32(2026);
    let phoneTrials = 0, phoneNulls = 0;
    for (let trial = 0; trial < 500; trial++) {
      const W = [326, 356, 958, 893][trial % 4], narrow = W < 760, G = narrow ? GEO.narrow : GEO.wide;
      const n = 1 + Math.floor(rng() * 6), pet = G.pet, bh = boxH(pet), k = pet / 112;
      const plotH = G.stageH - G.plotTop - G.plotBot, colW = (W - G.axis - G.padR) / n, pw = plankW(colW, narrow, n);
      const y = (r: number) => G.plotTop + (yPct(r) / 100) * plotH;
      // Returns anywhere in ±18; one call moves a bot at most about 1.6 pts (nextRet, vol 0.9), tested with 3.
      const bots = Array.from({ length: n }, () => { const r0 = (rng() * 2 - 1) * 18; return { r0, r1: r0 + (rng() * 2 - 1) * 3 }; });
      const cx = (i: number) => G.axis + colW * (i + 0.5);
      const headTop = (b: { r0: number; r1: number }) => Math.min(y(b.r0), y(b.r1)) - bh * 0.92 - G.hop;
      const signs: Rect[] = bots.map((b, i) => ({ x: cx(i) - pw / 2, y: y(b.r1), w: pw, h: offScale(b.r1) ? G.signOffH : G.signH }));
      const apex: Rect[] = bots.map((b, i) => ({ x: cx(i) - 0.3 * pet, y: headTop(b), w: 0.6 * pet, h: 0.35 * bh }));
      const ci = Math.floor(rng() * n);
      const crown: Rect[] = [{ x: cx(ci) - 8 * k, y: y(bots[ci].r1) - bh * 0.97 - 6 - 12 * k, w: 16 * k, h: 12 * k }];
      const obstacles = [...signs, ...crown, ...apex], done: Rect[] = [];
      bots.forEach((b, i) => {
        const w = narrow ? 64 : Math.min(colW - 10, 168), h = narrow ? 22 : 16 + 17 * (1 + Math.floor(rng() * 3));
        const at = placeBubble(i, { colL: G.axis + colW * i, colW, cx: cx(i), headTop: headTop(b), signRect: signs[i], stageW: W, stageH: G.stageH, w, h, narrow, placed: done, obstacles });
        if (narrow && n === 5 && W === 356) phoneTrials++;
        if (!at) { expect(narrow).toBe(true); if (n === 5 && W === 356) phoneNulls++; return; }
        const r = { x: at.x, y: at.y, w, h };
        expect(r.x).toBeGreaterThanOrEqual(2);
        expect(r.y).toBeGreaterThanOrEqual(2);
        expect(r.x + w).toBeLessThanOrEqual(W - 2);
        expect(r.y + h).toBeLessThanOrEqual(G.stageH - 2);
        for (const o of [...done, ...obstacles]) expect(rectsOverlap(o, r)).toBe(false);
        if (!narrow) { expect(r.x).toBeGreaterThanOrEqual(G.axis + colW * i); expect(r.x + w).toBeLessThanOrEqual(G.axis + colW * (i + 1)); }
        done.push(r);
      });
    }
    // Reported, and bounded: phone chips that find no room (the list row still carries the move).
    if (phoneTrials) expect(phoneNulls / phoneTrials).toBeLessThan(0.05);
  });

  it("places all five example chips on a 360 px phone (measured stage: 326 wide, 55.2 px columns, 64x21 chips)", () => {
    const G = GEO.narrow, W = 326, colW = 55.2, pet = 78, bh = boxH(pet), plotH = G.stageH - G.plotTop - G.plotBot, pw = plankW(colW, true, 5);
    const y = (r: number) => G.plotTop + (yPct(r) / 100) * plotH;
    const moves = [[4.2, 4.72], [3.42, 3.31], [1.85, 1.97], [0.95, 0.74], [-12.4, -10.85]];
    const cx = (i: number) => G.axis + colW * (i + 0.5), headTop = ([a, b]: number[]) => Math.min(y(a), y(b)) - bh * 0.92 - G.hop;
    const signs: Rect[] = moves.map(([, r], i) => ({ x: cx(i) - pw / 2, y: y(r), w: pw, h: G.signH }));
    const apex: Rect[] = moves.map((m, i) => ({ x: cx(i) - 0.3 * pet, y: headTop(m), w: 0.6 * pet, h: 0.35 * bh }));
    const done: Rect[] = [];
    moves.forEach((m, i) => {
      const at = placeBubble(i, { colL: G.axis + colW * i, colW, cx: cx(i), headTop: headTop(m), signRect: signs[i], stageW: W, stageH: G.stageH, w: 64, h: 21, narrow: true, placed: done, obstacles: [...signs, ...apex] });
      expect(at).not.toBeNull();
      const r = { x: at!.x, y: at!.y, w: 64, h: 21 };
      for (const o of [...done, ...signs, ...apex]) expect(rectsOverlap(o, r)).toBe(false);
      done.push(r);
    });
  });
});
