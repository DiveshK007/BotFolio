import { describe, expect, it } from "vitest";
import { dnaTraits, mix, sentenceSeed } from "@/lib/dna";
import { debounceFor, fitBox, fitCamera, LINES, MASCOT, petColours, petFor, shouldHop, shouldSpawn, speechFor, stageMode, stageTheme } from "./logic";

describe("speech line", () => {
  it("greets on an empty box, asks for more while short, approves a real sentence", () => {
    expect(speechFor("")).toBe(LINES.hello);
    expect(speechFor("   ")).toBe(LINES.hello);
    expect(speechFor("gold")).toBe(LINES.more);
    expect(speechFor("  buy gold  ")).toBe(LINES.more); // trimmed: 8 characters
    expect(speechFor("Careful like my dad, loves gold")).toBe(LINES.ready);
  });

  it("says goodbye after a valid submit, whatever the text", () => {
    expect(speechFor("Careful like my dad, loves gold", true)).toBe(LINES.go);
    expect(speechFor("", true)).toBe(LINES.go);
  });

  it("keeps the exact lines the bubble and the live region show", () => {
    expect(LINES).toEqual({
      hello: "Hi. I watch the prices for you.",
      more: "Hmm. Tell me a bit more.",
      ready: "Looks right. Make me and I'm on QIE.",
      go: "Here I go. Next stop: QIE.",
    });
  });
});

describe("which pet stands front and centre", () => {
  it("is the mascot until something is typed", () => {
    expect(petFor("")).toEqual(MASCOT);
    expect(petFor("  ")).toEqual(MASCOT);
    expect(dnaTraits(MASCOT.seed, MASCOT.hint)).toMatchObject({ pal: ["#4A66E8", "#3346B8"], body: "square", eyes: "round", ant: "ball", acc: "none", pat: "blush" });
  });

  it("uses the same seed as the 2D preview, so a sentence makes the same pet in 2D and 3D", () => {
    expect(petFor(" YOLO Bitcoin maxi ")).toEqual({ seed: sentenceSeed("YOLO Bitcoin maxi"), hint: "" });
  });

  it("waits 420 ms after typing (200 ms when the box is cleared) and only rebuilds on a new seed", () => {
    expect(debounceFor("gold")).toBe(420);
    expect(debounceFor("")).toBe(200);
    const a = petFor("loves gold").seed;
    expect(shouldSpawn(a, petFor("loves gold ").seed)).toBe(false);
    expect(shouldSpawn(a, petFor("loves silver").seed)).toBe(true);
    expect(shouldSpawn(MASCOT.seed, petFor("").seed)).toBe(false);
  });

  it("hops only when idle, not mid-drop and not while typing", () => {
    expect(shouldHop(10, 0, 5000, false)).toBe(true);
    expect(shouldHop(10, 0, 5000, true)).toBe(false);
    expect(shouldHop(10, 0, 1000, false)).toBe(false);
    expect(shouldHop(5, 0, 5000, false)).toBe(false);
  });
});

describe("pet colours from DNA", () => {
  it("derives every material colour from the palette", () => {
    const t = dnaTraits(MASCOT.seed, MASCOT.hint);
    const k = petColours(t);
    expect(k.body).toBe(mix("#4A66E8", "#FFF1E4", 0.1));
    expect(k.base).toBe(mix("#3346B8", "#4A66E8", 0.12));
    expect(k.lite).toBe(mix(k.body, "#FFFFFF", 0.45));
    expect(k.arm).toBe(mix(k.body, k.base, 0.45));
    expect(k.screen).toBe(mix(k.body, "#FFFFFF", 0.8));
    for (const v of Object.values(k)) if (typeof v === "string") expect(v).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("blushes pink only for the blush pattern", () => {
    const blush = petColours({ pal: ["#4A66E8", "#3346B8"], pat: "blush" });
    const plain = petColours({ pal: ["#4A66E8", "#3346B8"], pat: "stripes" });
    expect(blush.cheek).toBe(mix(blush.body, "#FF4F86", 0.62));
    expect(blush.cheekOpacity).toBe(0.8);
    expect(plain.cheek).toBe(plain.lite);
    expect(plain.cheekOpacity).toBe(0.35);
  });
});

describe("fallback and reduced motion", () => {
  it("keeps the poster when the scene is unavailable (no WebGL or a weak device: see webgl.test sceneAvailable)", () => {
    expect(stageMode({ scene: false, motionOK: true })).toBe("poster");
    expect(stageMode({ scene: false, motionOK: false })).toBe("poster");
  });

  it("draws one still frame for reduced motion, the loop otherwise (phones included)", () => {
    expect(stageMode({ scene: true, motionOK: false })).toBe("still");
    expect(stageMode({ scene: true, motionOK: true })).toBe("live");
  });

  it("darkens the plinth and deepens the floor shadow in the dark theme", () => {
    const light = stageTheme(false), dark = stageTheme(true);
    expect(light.plinth).toBe("#F6F3EE");
    expect(dark.plinth).toBe("#2A2B32");
    expect(dark.floorShadow).toBeGreaterThan(light.floorShadow);
    expect(dark.env).toBeLessThan(light.env);
  });
});

describe("framing the stage into the slot", () => {
  const tan = Math.tan((13 * Math.PI) / 180);
  it("fits like CSS contain: the binding side decides the distance", () => {
    const canvas = { w: 1440, h: 800 };
    const wide = fitCamera(canvas, { x: 720, y: 100, w: 700, h: 200 }, 26);
    expect(wide.dist).toBeCloseTo((2.1 * 800) / (200 * tan)); // height binds
    const tall = fitCamera(canvas, { x: 720, y: 100, w: 600, h: 600 }, 26);
    expect(tall.dist).toBeCloseTo((3.7 * 800) / (600 * tan)); // width binds
  });

  it("shifts the lens onto the slot centre (zero when the slot is centred)", () => {
    expect(fitCamera({ w: 1000, h: 800 }, { x: 250, y: 200, w: 500, h: 400 }, 26)).toMatchObject({ sx: 0, sy: 0 });
    const right = fitCamera({ w: 1000, h: 800 }, { x: 500, y: 0, w: 500, h: 400 }, 26);
    expect(right.sx).toBeCloseTo(0.5);
    expect(right.sy).toBeCloseTo(0.5);
  });

  it("lets the plinth bleed on phones so the pets stay big", () => {
    expect(fitBox(true).halfW).toBeLessThan(fitBox(false).halfW);
    const phone = fitCamera({ w: 390, h: 800 }, { x: 0, y: 300, w: 390, h: 300 }, 26);
    expect(phone.dist).toBeCloseTo((fitBox(true).halfW * 800) / (390 * tan));
  });
});
