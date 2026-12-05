import { describe, expect, it } from "vitest";
import { dnaTraits, type DnaMood } from "@/lib/dna";
import { JOINTS, mixHex, moodGait, poseAt, poseTransforms, runnerSvg, runnerUid, STAND, traitsForBot } from "./runner-art";

const MOODS: DnaMood[] = ["smile", "proud", "sad", "think", "o"];

describe("poseAt (run cycle)", () => {
  it("returns finite numbers across a full stride and loops", () => {
    for (let i = 0; i < 100; i++) {
      const p = i / 100;
      const q = poseAt(p, 1, "smile");
      for (const v of Object.values(q)) expect(Number.isFinite(v)).toBe(true);
      const w = poseAt(p + 1, 1, "smile");
      expect(w.hipN).toBeCloseTo(q.hipN, 9);
      expect(w.bob).toBeCloseTo(q.bob, 9);
    }
  });

  it("alternates the legs with a stride wide enough to read at 56 px", () => {
    const a = poseAt(0, 1, "smile"), b = poseAt(0.5, 1, "smile");
    expect(a.hipN).toBeGreaterThan(20); // near foot reaching at its contact
    expect(a.hipF).toBeLessThan(-20); // far foot trailing
    expect(b.hipN).toBeCloseTo(a.hipF, 9); // the second step mirrors the first
    expect(b.hipF).toBeCloseTo(a.hipN, 9);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 64; i++) { const h = poseAt(i / 64, 1, "smile").hipN; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    expect(hi - lo).toBeGreaterThanOrEqual(60); // the first cut swung 48 degrees and QA read it as a sway
  });

  it("keeps the support foot on the ground and lifts both feet in the flight key", () => {
    // Sole y in pet units: hips at 67, thigh 13.5, shin 12.1 (runner-art.ts), plus the body bob. Ground line 92.6.
    const sole = (h: number, k: number, bob: number) => 67 + bob + 13.5 * Math.cos(h * Math.PI / 180) + 12.1 * Math.cos((h - k) * Math.PI / 180);
    for (const p of [0, 1 / 8, 2 / 8]) {
      const q = poseAt(p, 1, "smile");
      expect(Math.max(sole(q.hipN, q.kneeN, q.bob), sole(q.hipF, q.kneeF, q.bob))).toBeGreaterThan(90.5);
      expect(Math.max(sole(q.hipN, q.kneeN, q.bob), sole(q.hipF, q.kneeF, q.bob))).toBeLessThan(93.6);
    }
    const up = poseAt(3 / 8, 1, "smile");
    expect(Math.max(sole(up.hipN, up.kneeN, up.bob), sole(up.hipF, up.kneeF, up.bob))).toBeLessThan(90);
  });

  it("swings the arms opposite the legs", () => {
    const q = poseAt(0, 1, "smile");
    expect(Math.sign(q.armN)).toBe(-Math.sign(q.hipN));
  });

  it("has zero limb angles when standing (amplitude 0)", () => {
    for (const p of [0, 0.1, 0.25, 0.6]) {
      const q = poseAt(p, 0, "smile");
      for (const v of [q.hipN, q.kneeN, q.hipF, q.kneeF, q.armN, q.armF]) expect(v === 0).toBe(true);
    }
  });

  it("bobs twice per stride: squashed and low on the down key, stretched and high on the up key, leaning forward", () => {
    for (const s of [0, 0.5]) {
      const down = poseAt(s + 1 / 8, 1, "smile"), up = poseAt(s + 3 / 8, 1, "smile");
      expect(down.bob).toBeGreaterThan(2);
      expect(up.bob).toBeLessThan(-3);
      expect(down.squash).toBeLessThan(0.95);
      expect(up.squash).toBeGreaterThan(1.03);
      expect(down.lean).toBeGreaterThan(0);
    }
    const still = poseAt(0.3, 0, "smile");
    for (const v of [still.bob, still.lean, still.tail, still.ant, still.ears]) expect(Math.abs(v)).toBe(0); // standing is calm
    expect(still.squash).toBe(1);
  });

  it("gives moods their gait: proud springy, think slow, sad trudging", () => {
    expect(moodGait("proud").speed).toBeGreaterThan(moodGait("smile").speed);
    expect(moodGait("smile").speed).toBeGreaterThan(moodGait("sad").speed);
    expect(moodGait("sad").speed).toBeGreaterThan(moodGait("think").speed);
    expect(moodGait("dizzy" as DnaMood)).toEqual(moodGait("smile"));
  });

  it("is the standing pose before JS", () => {
    expect(STAND).toEqual(poseAt(0, 0, "smile"));
  });
});

describe("traits and identity", () => {
  it("reads the frozen DNA traits: same seed and hint give the same palette and accessory every time", () => {
    const bot = { id: 7, name: "Gold Granny", personaText: "gold", dnaSeed: null };
    const a = traitsForBot(bot), b = traitsForBot(bot);
    expect(a).toEqual(b);
    expect(a).toEqual(dnaTraits("bot-7", "Gold Granny gold"));
  });

  it("uses the bot's stored seed when present, like DnaBot", () => {
    expect(traitsForBot({ id: 1, dnaSeed: "bot-abc" })).toEqual(dnaTraits("bot-abc", " "));
  });

  it("puts the palette from dnaTraits into the markup", () => {
    const t = dnaTraits("bot-3", "BTC bot");
    const svg = runnerSvg(t, runnerUid("3", 0), "smile");
    expect(svg).toContain(`stop-color="${t.pal[0]}"`);
    expect(svg).toContain(`stop-color="${t.pal[1]}"`);
  });

  it("draws unknown accessory and antenna values as nothing and never throws", () => {
    const t = { ...dnaTraits("bot-9", ""), acc: "laser-hat", ant: "unknown" };
    expect(() => runnerSvg(t, runnerUid("9", 0), "smile")).not.toThrow();
    const plain = runnerSvg({ ...t, acc: "none", ant: "none" }, runnerUid("9", 0), "smile");
    expect(runnerSvg(t, runnerUid("9", 0), "smile").length).toBe(plain.length);
  });
});

describe("runnerSvg (markup)", () => {
  const t = dnaTraits("bot-12", "Gold Guru");

  it("gives every joint an initial transform so a standing pet draws in place", () => {
    const svg = runnerSvg(t, runnerUid("12", 0), "smile");
    for (const j of JOINTS) if (j !== "eyes" && j !== "head") expect(svg).toMatch(new RegExp(`data-j="${j}" transform="`));
  });

  it("is one well-formed svg with balanced groups", () => {
    const svg = runnerSvg(t, runnerUid("12", 0), "smile");
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -3 96 99"')).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg.match(/<svg\b/g)).toHaveLength(1);
    expect(svg.match(/<g\b/g)?.length).toBe(svg.match(/<\/g>/g)?.length);
    expect(svg.match(/<defs>/g)).toHaveLength(1);
  });

  it("carries every joint the frame loop writes", () => {
    const svg = runnerSvg(t, runnerUid("12", 0), "smile");
    for (const j of JOINTS) expect(svg).toContain(`data-j="${j}"`);
    for (let i = 0; i < 4; i++) expect(svg).toContain(`data-j="puff${i}"`);
  });

  it("uses only ids built from the uid, with no user text", () => {
    const uid = runnerUid("12", 0);
    const svg = runnerSvg(t, uid, "smile");
    const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id.startsWith(uid)).toBe(true);
    for (const url of [...svg.matchAll(/url\(#([^)]+)\)/g)].map(m => m[1])) expect(ids).toContain(url);
    expect(svg).not.toMatch(/<script|<foreignObject|on[a-z]+=/i);
  });

  it("gives two pets on one page unique ids", () => {
    const a = runnerSvg(dnaTraits("bot-1", ""), runnerUid("1", 0), "smile");
    const b = runnerSvg(dnaTraits("bot-2", ""), runnerUid("2", 1), "smile");
    const ids = (s: string) => [...s.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    expect(ids(a)).not.toEqual(ids(b));
    expect(new Set([...ids(a), ...ids(b)]).size).toBe(ids(a).length + ids(b).length);
    expect(runnerUid("1", 0)).not.toBe(runnerUid("1", 1));
    expect(runnerUid("x y", 0)).toMatch(/^[a-z0-9]+$/);
  });

  it("changes only the face when the mood changes", () => {
    const strip = (s: string) => s.replace(/<!--face-->[\s\S]*?<!--\/face-->/, "");
    const base = strip(runnerSvg(t, runnerUid("12", 0), "smile"));
    for (const m of MOODS) expect(strip(runnerSvg(t, runnerUid("12", 0), m))).toBe(base);
    const tear = '<circle cx="71.5" cy="47" r="2" fill="#8FA2FF"/>';
    expect(runnerSvg(t, runnerUid("12", 0), "sad")).toContain(tear); // the tear only in sad
    expect(runnerSvg(t, runnerUid("12", 0), "smile")).not.toContain(tear);
  });

  it("is pure: the same inputs give the same string", () => {
    expect(runnerSvg(t, "rn0abc", "proud", STAND)).toBe(runnerSvg(t, "rn0abc", "proud", STAND));
  });

  it("writes the posed joints into the markup for a moving pet", () => {
    const q = poseAt(0.3, 1, "smile");
    const T = poseTransforms(q);
    expect(runnerSvg(t, "rn0abc", "smile", q)).toContain(`<g data-j="hipN" transform="${T.hipN}">`);
    expect(runnerSvg(t, "rn0abc", "smile", STAND)).toContain(`<g data-j="hipN" transform="${poseTransforms(STAND).hipN}">`);
  });

  it("keeps the names out of the markup (the builder takes no name)", () => {
    const named = runnerSvg(dnaTraits("bot-12", "Evil <img src=x onerror=alert(1)>"), "rn0abc", "smile");
    expect(named).not.toContain("onerror");
    expect(named).not.toContain("<img");
  });
});

describe("pupil gaze", () => {
  const EYES = "translate(60 38) scale(1 1.00) translate(-60 -38)";

  it("leaves the eyes string exactly as before when there is no gaze", () => {
    expect(poseTransforms(STAND).eyes).toBe(EYES);
    expect(poseTransforms({ ...STAND, gx: 0, gy: 0 }).eyes).toBe(EYES);
    expect(poseTransforms({ ...STAND, gx: undefined, gy: undefined }).eyes).toBe(EYES);
  });

  it("prefixes a pupil translate when a gaze is set", () => {
    expect(poseTransforms({ ...STAND, gx: 1.5 }).eyes.startsWith("translate(1.50 0.00) ")).toBe(true);
    expect(poseTransforms({ ...STAND, gx: -2.2, gy: 1.6 }).eyes).toBe(`translate(-2.20 1.60) ${EYES}`);
    const t = dnaTraits("bot-12", "Gold Guru");
    expect(runnerSvg(t, "rn0abc", "smile", { ...STAND, gx: 1 })).toContain('data-j="eyes" transform="translate(1.00 0.00) translate(60 38)');
  });
});

describe("colour helpers", () => {
  it("mixes palette tones and passes non-hex values through", () => {
    expect(mixHex("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mixHex("red", "#FFFFFF", 0.5)).toBe("red");
  });
});
