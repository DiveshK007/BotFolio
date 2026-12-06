// Pure rules of the hero stage: no three.js, no DOM, so they run in unit tests and on the server.
import { mix, sentenceSeed, type DnaTraits } from "@/lib/dna";

/** What the visitor's pet says. The page shows it in the bubble and announces it in the bubble's live region. */
export const LINES = {
  hello: "Hi. I watch the prices for you.",
  more: "Hmm. Tell me a bit more.",
  ready: "Looks right. Make me and I'm on QIE.",
  go: "Here I go. Next stop: QIE.",
} as const;
export type Line = (typeof LINES)[keyof typeof LINES];

/** Three states while typing (empty, too short, enough), plus the line after a valid submit. */
export function speechFor(text: string, submitted = false): Line {
  if (submitted) return LINES.go;
  const s = text.trim();
  if (!s) return LINES.hello;
  return s.length < 12 ? LINES.more : LINES.ready;
}

/** The BotFolio mascot stands on the stage until the visitor types. */
export const MASCOT = { seed: "botfolio", hint: "botfolio" } as const;

/** Which pet a sentence makes: the same seed the 2D DnaBot preview uses, so 2D and 3D agree. */
export function petFor(text: string): { seed: string; hint: string } {
  const s = text.trim();
  return s ? { seed: sentenceSeed(s), hint: "" } : MASCOT;
}

/** Wait this long after the last keystroke before swapping the pet (clearing the box goes back to the mascot sooner). */
export const debounceFor = (text: string): number => (text.trim() ? 420 : 200);

/** A new pet drops in only when the seed changes (typing a space or re-typing the same sentence does nothing). */
export const shouldSpawn = (current: string, next: string): boolean => current !== next;

/** Every colour of a vinyl pet, derived from its DNA palette exactly as the prototype does. */
export function petColours(t: Pick<DnaTraits, "pal" | "pat">) {
  const c = mix(t.pal[0], "#FFF1E4", 0.1);
  const c2 = mix(t.pal[1], t.pal[0], 0.12);
  const lite = mix(c, "#FFFFFF", 0.45);
  const deep = mix(c2, "#1B1433", 0.14);
  const blush = t.pat === "blush";
  return {
    body: c,
    base: c2,
    lite,
    deep,
    ink: mix("#15172C", c2, 0.22),
    sheen: mix(c, "#FFFFFF", 0.5),
    arm: mix(c, c2, 0.45),
    foot: mix(c2, deep, 0.4),
    screen: mix(c, "#FFFFFF", 0.8),
    visor: mix(c2, "#14162E", 0.7),
    visorEye: mix(c, "#FFFFFF", 0.85),
    cheek: blush ? mix(c, "#FF4F86", 0.62) : lite,
    cheekOpacity: blush ? 0.8 : 0.35,
  };
}

export type StageMode = "poster" | "still" | "live";
/**
 * What the hero shows (Hero.tsx renders the stage from this). `scene` is sceneAvailable(): WebGL works and the device is
 * not weak. poster: the pre-rendered image stays. still: reduced motion, one calm frame per change. live: the loop.
 */
export function stageMode({ scene, motionOK }: { scene: boolean; motionOK: boolean }): StageMode {
  if (!scene) return "poster";
  return motionOK ? "live" : "still";
}

/** Scene values that change with the site theme (the pets keep their DNA colours in both). */
export function stageTheme(dark: boolean) {
  return dark
    ? // The groove stays cream in the dark: the prototype's light rim ring that keeps the dark plinth from melting into the page.
      { plinth: "#2A2B32", groove: "#E4DED4", env: 0.34, floorShadow: 0.35, floorBlob: 0.45 }
    : { plinth: "#F6F3EE", groove: "#E4DED4", env: 0.5, floorShadow: 0.16, floorBlob: 0.2 };
}

/**
 * Half-size of what must fit in the slot, in scene units: the plinth plus the tallest prop. Phones let the plinth bleed so
 * pets stay big, but fit the cast (orange arm at x -3.27 to the blocks at +2.98 from the centre): `dx` moves the camera
 * target so that span is centred, and halfW keeps about 7 px of paper either side at 390 px.
 */
export const fitBox = (narrow: boolean) => (narrow ? { halfW: 3.25, halfH: 1.9, dx: -0.15 } : { halfW: 3.7, halfH: 2.1, dx: 0 });

/**
 * Camera distance and lens shift that frame the stage into the slot box of a canvas that covers the whole hero.
 * Distance fits the box like CSS `contain`; the shift (in clip space) moves the projection centre onto the slot centre.
 */
export function fitCamera(
  canvas: { w: number; h: number },
  slot: { x: number; y: number; w: number; h: number },
  fovDeg: number,
  narrow = canvas.w < 720,
) {
  const tan = Math.tan(((fovDeg / 2) * Math.PI) / 180);
  const { halfW, halfH } = fitBox(narrow);
  const sw = Math.max(200, slot.w);
  const sh = Math.max(160, slot.h);
  return {
    dist: Math.max((halfW * canvas.h) / (sw * tan), (halfH * canvas.h) / (sh * tan)),
    sx: ((slot.x + sw / 2) / canvas.w) * 2 - 1,
    sy: 1 - ((slot.y + sh / 2) / canvas.h) * 2,
  };
}

/** Your pet hops now and then, but never mid-drop and never while you are typing. */
export const shouldHop = (t: number, lastHop: number, msSinceTyping: number, dropping: boolean): boolean =>
  !dropping && t - lastHop > 5.5 && msSinceTyping > 2500;
