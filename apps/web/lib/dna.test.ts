import { describe, expect, it } from "vitest";
import { botSeed, dnaSvg, dnaTraits, sentenceSeed, type DnaMood } from "./dna";

const norm = (s: string) => s.replace(/dna\d+_[\w-]+/g, "ID");
describe("bot DNA", () => {
  it("is deterministic for the same seed", () => {
    expect(norm(dnaSvg({ seed: botSeed(12), hint: "Gold Guru" }))).toBe(norm(dnaSvg({ seed: botSeed(12), hint: "Gold Guru" })));
    expect(sentenceSeed("  YOLO Bitcoin ")).toBe(sentenceSeed("yolo bitcoin"));
  });
  it("pins persona traits from keywords", () => {
    expect(dnaTraits("x", "Gold Guru").pal[0]).toBe("#FFC93C");
    expect(dnaTraits("x", "AlphaWolf").acc).toBe("ears");
  });
  it("renders the legacy ears trait as round side sensors", () => {
    const svg = dnaSvg({ seed: botSeed(7), hint: "AlphaWolf" });
    expect(svg.match(/data-part="sensor"/g)).toHaveLength(2);
    expect(svg).not.toContain("#F2A7BE");
  });
  it("shows evolution from version 2", () => {
    expect(dnaSvg({ seed: "s", version: 1 })).not.toContain('data-part="evo"');
    expect(dnaSvg({ seed: "s", version: 2 })).toContain(">v2<");
  });
  it("keeps preview traits from the sentence seed after birth without the raw sentence", () => {
    const seed = sentenceSeed("YOLO Bitcoin to the moon");
    expect(dnaTraits(seed)).toEqual(dnaTraits(seed, "YOLO Bitcoin to the moon"));
    expect(dnaTraits(seed).ant).toBe("bolt");
  });
  it("uses the given uid for hydration-safe clip ids", () => {
    expect(dnaSvg({ seed: "s", uid: "abc" })).toContain('_abc"');
  });
});

// Expected traits recorded from the generator on `main` before the Faceplate redesign (palette by INDEX, -1 = the wolf's own grey).
// Same seed must keep the same bot after a redesign, so only the palette colours may change, never these picks.
const PAL_TOP = ["#4A66E8", "#FFC93C", "#F26A9A", "#38C79A", "#F07A45", "#9078D6", "#2DB8CC", "#B2BBD1"];
const MAIN_TRAITS: [string, string, { body: string; pal: number; eyes: string; ant: string; acc: string; pat: string }][] = [
  ["bot-1", "", { body: "tv", pal: 5, eyes: "round", ant: "sprout", acc: "bow", pat: "blush" }],
  ["bot-2", "", { body: "round", pal: 6, eyes: "round", ant: "none", acc: "scarf", pat: "blush" }],
  ["bot-7", "", { body: "capsule", pal: 4, eyes: "round", ant: "twin", acc: "headphones", pat: "blush" }],
  ["bot-42", "", { body: "tv", pal: 3, eyes: "sleepy", ant: "ball", acc: "none", pat: "blush" }],
  ["pet-0", "", { body: "egg", pal: 4, eyes: "sleepy", ant: "twin", acc: "scarf", pat: "blush" }],
  ["pet-3", "", { body: "egg", pal: 1, eyes: "round", ant: "none", acc: "none", pat: "none" }],
  ["pet-5", "", { body: "tv", pal: 2, eyes: "round", ant: "sprout", acc: "none", pat: "blush" }],
  ["pet-9", "", { body: "capsule", pal: 0, eyes: "cyclops", ant: "coil", acc: "scarf", pat: "blush" }],
  ["pet-11", "", { body: "round", pal: 3, eyes: "round", ant: "sprout", acc: "cap", pat: "none" }],
  ["seed0", "Gold Guru", { body: "capsule", pal: 1, eyes: "sleepy", ant: "none", acc: "chain", pat: "none" }],
  ["seed1", "AlphaWolf", { body: "round", pal: -1, eyes: "round", ant: "none", acc: "ears", pat: "blush" }],
  ["seed2", "", { body: "capsule", pal: 7, eyes: "cyclops", ant: "coil", acc: "bow", pat: "blush" }],
  ["seed3", "", { body: "tv", pal: 3, eyes: "cyclops", ant: "ball", acc: "scarf", pat: "blush" }],
  ["x", "Gold Guru", { body: "square", pal: 1, eyes: "sleepy", ant: "bolt", acc: "chain", pat: "blush" }],
  ["x", "AlphaWolf", { body: "square", pal: -1, eyes: "round", ant: "bolt", acc: "ears", pat: "blush" }],
  ["x", "Rocket Ron YOLO", { body: "square", pal: 4, eyes: "sleepy", ant: "bolt", acc: "none", pat: "blush" }],
  ["x", "Dip Doctor", { body: "square", pal: 3, eyes: "sleepy", ant: "bolt", acc: "band", pat: "blush" }],
  ["x", "Steady Sam", { body: "tv", pal: 7, eyes: "sleepy", ant: "bolt", acc: "none", pat: "blush" }],
  ["x", "BotFolio mascot", { body: "square", pal: 0, eyes: "round", ant: "ball", acc: "none", pat: "blush" }],
  ["bot-1", "granny gold", { body: "tv", pal: 1, eyes: "round", ant: "sprout", acc: "glasses", pat: "blush" }],
  ["pet-2963104833-gold", "", { body: "round", pal: 1, eyes: "cyclops", ant: "bolt", acc: "chain", pat: "blush" }],
  ["pet-2124798005-rocket", "", { body: "square", pal: 4, eyes: "cyclops", ant: "bolt", acc: "none", pat: "stripes" }],
  ["pet-3271845065-wolf-dip", "", { body: "round", pal: 3, eyes: "round", ant: "none", acc: "band", pat: "spots" }],
];
const MOODS: DnaMood[] = ["smile", "sad", "o", "think", "dizzy", "sleep", "proud"];
const ids = (svg: string) => [...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);

describe("trait parity with the pre-redesign generator", () => {
  it.each(MAIN_TRAITS)("seed %s / hint %j keeps its traits", (seed, hint, want) => {
    const t = dnaTraits(seed, hint);
    expect({ body: t.body, pal: PAL_TOP.indexOf(t.pal[0]), eyes: t.eyes, ant: t.ant, acc: t.acc, pat: t.pat }).toEqual(want);
  });
  it("derives the sentence seeds the same way", () => {
    expect(sentenceSeed("Gold only, never sell")).toBe("pet-2963104833-gold");
    expect(sentenceSeed("YOLO Bitcoin to the moon")).toBe("pet-2124798005-rocket");
  });
});

describe("bot SVG safety", () => {
  it("gives every instance its own ids, and every url(#) points at one", () => {
    const all: string[] = [];
    for (let i = 0; i < 150; i++) {
      const svg = dnaSvg({ seed: "bot-7", hint: "Gold Guru", version: 2, mood: MOODS[i % MOODS.length], uid: i % 2 ? `r${i}` : undefined });
      const own = ids(svg);
      expect(new Set(own).size).toBe(own.length);
      for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) expect(own).toContain(m[1]);
      all.push(...own);
    }
    expect(new Set(all).size).toBe(all.length);
  });
  it("cannot collide a gradient id with another uid's clip id", () => {
    const a = ids(dnaSvg({ seed: "s", uid: "abc" })), b = ids(dnaSvg({ seed: "s", uid: "abc-b" }));
    expect(a.filter(x => b.includes(x))).toEqual([]);
  });
  it("puts no user text in the markup", () => {
    const evil = `<script>alert(1)</script>" onload="x`;
    const svg = dnaSvg({ seed: evil, hint: evil, mood: evil as DnaMood, version: evil as unknown as number, uid: "u" });
    expect(svg).not.toMatch(/script|alert|onload|evil/);
    expect(svg).toContain('data-mood="smile"');
    expect(svg).not.toContain(">v");
    // markup is only ours: every tag we emit is balanced and no attribute value holds a stray quote or bracket
    expect((svg.match(/</g) ?? []).length).toBe((svg.match(/>/g) ?? []).length);
    for (const m of svg.matchAll(/="([^"]*)"/g)) expect(m[1]).not.toMatch(/[<>]/);
  });
  it("sanitises a hostile uid down to word characters", () => {
    const svg = dnaSvg({ seed: "s", uid: `a"><script>` });
    expect(svg).not.toContain("<script");
    for (const id of ids(svg)) expect(id).toMatch(/^[\w-]+$/);
  });
  it.each(MOODS)("renders mood %s with its data-mood hook", mood => {
    const svg = dnaSvg({ seed: "bot-3", mood, uid: "m" });
    expect(svg).toContain(`data-mood="${mood}"`);
    expect(svg).toContain('data-part="face"');
    expect(svg).toContain('data-part="shadow"');
    expect(svg.includes('data-part="dots"')).toBe(mood === "think");
    expect(svg.includes('data-part="zzz"')).toBe(mood === "sleep");
    expect(svg.includes('data-part="spark"')).toBe(mood === "proud");
  });
  // DnaBot patches a mood change in place (face, dots, zzz, data-mood). This keeps that safe: nothing else may depend on mood.
  it("changes only the face, dots, zzz and data-mood between moods", () => {
    const rest = (svg: string) => svg.replace(/ data-mood="\w+"/, "").replace(/<g data-part="face">[\s\S]*?\n    <\/g>/, "").replace(/<g data-part="(?:dots|zzz)"[^>]*>[\s\S]*?<\/g>/g, "");
    for (const seed of ["bot-1", "bot-7", "pet-0", "pet-9", "seed1"]) {
      const base = rest(dnaSvg({ seed, hint: "x", version: 2, mood: "smile", uid: "m" }));
      for (const mood of MOODS) expect(rest(dnaSvg({ seed, hint: "x", version: 2, mood, uid: "m" }))).toBe(base);
    }
  });
  // There can be 100+ bots on /dex: keep one bot's markup and gradient count bounded (all seeds, accessories, moods, badge).
  it("stays under 11 KB and 16 gradients per bot", () => {
    for (let i = 0; i < 300; i++) for (const hint of ["", "Gold Guru", "AlphaWolf", "Dip Doctor"]) {
      const svg = dnaSvg({ seed: `bot-${i}`, hint, version: 3, mood: MOODS[i % MOODS.length], uid: "r12" });
      expect(svg.length).toBeLessThan(11_000);
      expect((svg.match(/<(?:radial|linear)Gradient /g) ?? []).length).toBeLessThanOrEqual(16);
    }
  });
  // The born intro pops each ear nub round its own centre (pets.css: [data-part="ear"] > *), so each nub is one group.
  it("draws each side knob as one group", () => {
    const ear = dnaSvg({ seed: "bot-1", uid: "e" }).match(/<g data-part="ear">(.*)<\/g>\n/)?.[1] ?? "";
    expect(ear).toMatch(/^<g>.*<\/g><g>.*<\/g>$/);
    expect(ear.match(/<g>/g)).toHaveLength(2);
  });
  it("is a self-contained static drawing: no style, script, filter, foreignObject or external refs", () => {
    for (const seed of ["bot-1", "bot-7", "pet-0", "pet-9"]) for (const mood of MOODS) {
      expect(dnaSvg({ seed, mood, version: 2, uid: "s" })).not.toMatch(/<style|<script|<filter|foreignObject|href=|@import|animate/i);
    }
  });
});
