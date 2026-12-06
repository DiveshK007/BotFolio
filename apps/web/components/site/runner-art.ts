/**
 * Runner pets for the season race: side-on chibi creatures drawn as plain SVG strings (no DOM, no user text).
 * Identity comes from the frozen DNA traits (dnaTraits), read here and never re-derived: same palette, body shape,
 * antenna and accessory as the same bot's face-on head elsewhere on the site. Only the drawing is new.
 * The run cycle is pure maths (poseAt); the arena playground (Playground.tsx) writes the joint transforms each frame.
 */
import { botSeed, dnaHash, dnaTraits, type DnaMood, type DnaTraits } from "@/lib/dna";

/** gx/gy: optional pupil gaze in viewBox units (callers clamp to ±2.2 / ±1.6); absent = eyes centred. */
export interface RunPose { hipN: number; kneeN: number; hipF: number; kneeF: number; armN: number; armF: number; bob: number; squash: number; lean: number; tilt: number; tail: number; ant: number; ears: number; blink: number; gx?: number; gy?: number }

const INK = "#1B1B2E";
const f = (n: number) => n.toFixed(2);
const TAU = Math.PI * 2;
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * One step (near leg leading) as four key poses at phase 0, 1/8, 2/8, 3/8; the second step mirrors near and far.
 * Angles in degrees. Hip and arm: positive = forward. Knee: positive = bent back. bob: body y offset (down = +),
 * sq: vertical squash, lean: forward body lean. The first cut swung the legs +-24 degrees with no down/up keys and read
 * as a sway at 56-72 px (QA R3-1): the swing is now ~70 degrees, the rear foot kicks high and "up" is a real flight.
 * bob is set so the support foot sits on the ground line (y 92.6) at contact, down and pass.
 */
const KEYS = [
  { hipN: 30, kneeN: 4, hipF: -38, kneeF: 50, armN: -40, armF: 40, bob: 2.4, sq: 0.96, lean: 6 }, // contact: front foot lands
  { hipN: 25, kneeN: 60, hipF: -14, kneeF: 108, armN: -18, armF: 18, bob: 2.8, sq: 0.9, lean: 9 }, // down: lowest, rear heel kicks up
  { hipN: -8, kneeN: 14, hipF: 36, kneeF: 100, armN: 14, armF: -14, bob: 0, sq: 1.02, lean: 7 }, // pass: knee drives through
  { hipN: -40, kneeN: 40, hipF: 46, kneeF: 30, armN: 40, armF: -40, bob: -4.5, sq: 1.07, lean: 5 }, // up: both feet off the ground
] as const;
type Key = { [K in keyof typeof KEYS[number]]: number };
/** Key i of the 8-key cycle: keys 4-7 are keys 0-3 with near and far swapped. */
const keyAt = (i: number): Key => {
  const k = KEYS[i % 4];
  return i < 4 ? k : { ...k, hipN: k.hipF, kneeN: k.kneeF, hipF: k.hipN, kneeF: k.kneeN, armN: k.armF, armF: k.armN };
};

export interface MoodGait { speed: number; bob: number; tilt: number }
/** Face and gait per mood. Unknown moods (dizzy, sleep) fall back to smile. */
export function moodGait(mood: DnaMood): MoodGait {
  switch (mood) {
    case "proud": return { speed: 1.25, bob: 1.4, tilt: 0 };
    case "sad": return { speed: 0.55, bob: 0.6, tilt: 6 };
    case "think": return { speed: 0.45, bob: 0.5, tilt: -4 };
    default: return { speed: 1, bob: 1, tilt: 0 };
  }
}

/** The run cycle at phase p (0..1, loops). a = stride amplitude (1 running, 0.18 idle shuffle, 0 standing). Pure. */
export function poseAt(p: number, a: number, mood: DnaMood): RunPose {
  const ph = ((p % 1) + 1) % 1;
  const seg = Math.floor(ph * 8) % 8, s = smooth(ph * 8 - Math.floor(ph * 8));
  const a0 = keyAt(seg), a1 = keyAt((seg + 1) % 8);
  const mix = (k: keyof Key) => (a0[k] + (a1[k] - a0[k]) * s) * a;
  const g = moodGait(mood);
  // Secondary motion follows each step (twice per cycle), lagging the body so ears, antenna and tail trail behind.
  const lag = (amp: number, d: number) => amp * a * Math.sin(2 * TAU * (ph - d));
  return {
    hipN: mix("hipN"), kneeN: mix("kneeN"), hipF: mix("hipF"), kneeF: mix("kneeF"), armN: mix("armN"), armF: mix("armF"),
    bob: mix("bob") * g.bob,
    squash: 1 + (mix("sq") - a),
    lean: mix("lean"),
    tilt: g.tilt + lag(3, 0.1),
    tail: lag(16, 0.2),
    ant: lag(12, 0.25),
    ears: lag(8, 0.3),
    blink: 1,
  };
}

/** Standing pose: what a pet shows before JS, and under reduced motion. */
export const STAND: RunPose = poseAt(0, 0, "smile");

// The stride must show below the belly (QA read short legs as a head sliding): hips at y 67, thigh 13.5, shin to sole
// 12.1, so feet still land on y 92.6 (67 + 13.5 + 12.1).
const HIP_N: [number, number] = [50, 67], HIP_F: [number, number] = [42, 67], THIGH = 13.5;
const SHOULDER_N: [number, number] = [56, 56], SHOULDER_F: [number, number] = [38, 56];

/** Transform strings for every joint (data-j names). The loop writes the same strings, so SSR and client match. */
export function poseTransforms(q: RunPose): Record<string, string> {
  // Torso, head and arms lean forward together about the hips; squash widens as it flattens and is anchored at the hips.
  const lean = `rotate(${f(q.lean)} 46 72)`;
  return {
    rig: `translate(0 ${f(q.bob)})`,
    body: `${lean} translate(48 74) scale(${f(1 + (1 - q.squash) * 0.6)} ${f(q.squash)}) translate(-48 -74)`,
    head: `rotate(${f(q.tilt)} 48 56)`,
    hipN: `translate(${HIP_N[0]} ${HIP_N[1]}) rotate(${f(-q.hipN)})`,
    kneeN: `translate(0 ${THIGH}) rotate(${f(q.kneeN)})`,
    hipF: `translate(${HIP_F[0]} ${HIP_F[1]}) rotate(${f(-q.hipF)})`,
    kneeF: `translate(0 ${THIGH}) rotate(${f(q.kneeF)})`,
    armN: `${lean} translate(${SHOULDER_N[0]} ${SHOULDER_N[1]}) rotate(${f(-q.armN)})`,
    armF: `${lean} translate(${SHOULDER_F[0]} ${SHOULDER_F[1]}) rotate(${f(-q.armF)})`,
    // The contact shadow shrinks while the pet is in the air and spreads as it lands.
    shadow: `translate(48 92.5) scale(${f(1 + q.bob * 0.03)} 1) translate(-48 -92.5)`,
    ears: `rotate(${f(q.ears)} 48 30)`,
    ant: `rotate(${f(q.ant)} 48 16)`,
    tail: `translate(30 66) rotate(${f(q.tail)})`,
    // The gaze prefix is only written when set, so a pose without gaze gives the same string as before.
    eyes: `${q.gx || q.gy ? `translate(${f(q.gx ?? 0)} ${f(q.gy ?? 0)}) ` : ""}translate(60 38) scale(1 ${f(q.blink)}) translate(-60 -38)`,
  };
}

/** Pulls a palette tone; anything that is not a #RRGGBB value is returned as is. */
export function mixHex(a: string, b: string, t: number): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(a) || !/^#[0-9a-fA-F]{6}$/.test(b)) return a;
  const A = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), B = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/** Same seed and hint rule as DnaBot, so a bot keeps its look on every page. */
export function traitsForBot(bot: { id: string | number; name?: string; personaText?: string; dnaSeed?: string | null }): DnaTraits {
  const seed = bot.dnaSeed || (typeof bot.id === "string" && !/^\d+$/.test(bot.id) ? bot.id : botSeed(bot.id));
  return dnaTraits(seed, `${bot.name ?? ""} ${bot.personaText ?? ""}`);
}

/** Unique, markup-safe id prefix per pet instance: letters and digits only, never the bot's name. */
export const runnerUid = (seed: string, index: number) => `rn${index}x${dnaHash(seed).toString(36)}`;

function headShape(body: string, fill: string): string {
  if (body === "square" || body === "tv") return `<rect x="25" y="15" width="46" height="46" rx="16" fill="${fill}"/>`;
  if (body === "egg" || body === "capsule") return `<ellipse cx="48" cy="38" rx="22" ry="24" fill="${fill}"/>`;
  return `<circle cx="48" cy="38" r="23" fill="${fill}"/>`;
}

function eyes(kind: string, mid: string, squint: number): string {
  const catch_ = `<circle cx="58" cy="34" r="2.4" fill="#fff"/><circle cx="62.5" cy="41.5" r="1.1" fill="#fff"/>`;
  if (kind === "visor") return `<rect x="51" y="33" width="19" height="9" rx="4.5" fill="${INK}"/><rect x="54" y="35" width="7" height="2" rx="1" fill="#fff" opacity=".9"/>`;
  if (kind === "cyclops") return `<ellipse cx="60" cy="38" rx="8.5" ry="${f(9.5 * squint)}" fill="${INK}"/><circle cx="57" cy="34" r="2.8" fill="#fff"/><circle cx="63" cy="42" r="1.3" fill="#fff"/>`;
  const lid = kind === "sleepy" ? `<path d="M52.5 37Q60 29.5 67.5 37Z" fill="${mid}"/>` : "";
  return `<ellipse cx="60" cy="38" rx="6.5" ry="${f(8 * squint)}" fill="${INK}"/>${catch_}${lid}`;
}

/** Mouth and tear per mood: the only part of the face that changes with mood. */
function mouth(mood: DnaMood): string {
  const stroke = `fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"`;
  switch (mood) {
    case "proud": return `<path d="M54.5 49.5Q61 59 67.5 49.5Z" fill="#3A1F2E" opacity=".85"/>`;
    case "sad": return `<path d="M55.5 55.5Q61 50 66.5 55.5" ${stroke}/><circle cx="71.5" cy="47" r="2" fill="#8FA2FF"/>`;
    case "think": return `<path d="M56 53.5q2.5-2 5 0t5 0" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`;
    case "o": return `<circle cx="61" cy="53" r="2.6" fill="${INK}"/>`;
    default: return `<path d="M55 50.5Q61 56.5 67 50.5" ${stroke}/>`;
  }
}

function antenna(kind: string, p0: string, p1: string): string {
  switch (kind) {
    case "ball": return `<path d="M48 16Q48.5 9 49 5" fill="none" stroke="${p1}" stroke-width="1.8" stroke-linecap="round"/><circle cx="49" cy="4.6" r="3.6" fill="${p0}"/><circle cx="47.8" cy="3.4" r="1.1" fill="#fff"/>`;
    case "bolt": return `<path d="M48 16L49 9" stroke="${p1}" stroke-width="1.8"/><path d="M50 1.5L47.6 5.2H49.6L47.8 8.2L51.2 3.8H49.2Z" fill="#FFC93C"/>`;
    case "sprout": return `<path d="M48 16Q48 9 48 6" fill="none" stroke="${p1}" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="44.5" cy="5.5" rx="3.6" ry="2.2" fill="#38C79A" transform="rotate(-25 44.5 5.5)"/><ellipse cx="51.5" cy="5.5" rx="3.6" ry="2.2" fill="#38C79A" transform="rotate(25 51.5 5.5)"/>`;
    case "coil": return `<polyline points="48,16 51,13 45,10 51,7 46,4 49,2" fill="none" stroke="${p1}" stroke-width="1.6" stroke-linejoin="round"/>`;
    case "twin": return `<path d="M44 16L42 6M52 16L54 6" stroke="${p1}" stroke-width="1.5"/><circle cx="42" cy="4.6" r="2.8" fill="${p0}"/><circle cx="54" cy="4.6" r="2.8" fill="${p0}"/>`;
    default: return "";
  }
}

/** shortcut: accessory and antenna values are the frozen dnaTraits sets; any other value draws nothing, upgrade if DNA adds shapes. */
/** Accessories drawn behind the head (pointed ears). */
// Side view: both ears sit on the back half of the head (the far one darker, peeking past the near one).
const accBack = (kind: string, p0: string, far: string) => kind === "ears" ? `<path d="M44 18L45 -1L58 15Z" fill="${far}"/><path d="M28 27L20 6L42 16Z" fill="${p0}"/>` : "";
/** Accessories drawn over the face. Unknown values draw nothing. */
function accFront(kind: string, p1: string): string {
  switch (kind) {
    case "headphones": return `<path d="M35 33Q33 13 52 13Q62 14 63 20" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/><rect x="29" y="29" width="12" height="15" rx="5.5" fill="${INK}"/><rect x="32" y="32" width="3" height="8" rx="1.5" fill="#fff" opacity=".25"/>`;
    case "glasses": return `<path d="M51.6 36.5L37 33.5" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/><circle cx="60" cy="38" r="8.5" fill="none" stroke="${INK}" stroke-width="1.8"/>`;
    case "bow": return `<path d="M68 17L59 10.5V23.5Z" fill="#F26A9A"/><path d="M68 17L77 10.5V23.5Z" fill="#F26A9A"/><circle cx="68" cy="17" r="2.2" fill="#FFB3C8"/>`;
    case "cap": return `<path d="M23 31Q23 12 48 12Q73 12 73 31Z" fill="${p1}"/><path d="M52 29Q70 25 84 30L83 34Q68 30 52 33Z" fill="${p1}"/>`;
    case "band": return `<path d="M25 27Q48 34 71 27" fill="none" stroke="#FF8A73" stroke-width="3.6" stroke-linecap="round"/>`;
    default: return "";
  }
}
/** Accessories on the body (scarf, gold chain). */
function accBody(kind: string): string {
  if (kind === "scarf") return `<path d="M28 57Q46 65 66 57L68 63Q46 71 26 63Z" fill="#8FA2FF"/>`;
  if (kind === "chain") return `<path d="M38 62Q48 71 58 62" fill="none" stroke="#FFC93C" stroke-width="1.6" stroke-dasharray="2 1.4"/><circle cx="48" cy="70" r="2.6" fill="#FFC93C"/>`;
  return "";
}
function pattern(kind: string, p1: string): string {
  if (kind === "stripes") return `<path d="M34 17Q39 28 36 40M44 15Q49 27 46 40M55 16Q60 27 57 39" fill="none" stroke="${p1}" stroke-width="2.2" stroke-linecap="round" opacity=".35"/>`;
  if (kind === "spots") return `<circle cx="34" cy="25" r="3" fill="${p1}" opacity=".3"/><circle cx="46" cy="19" r="2.2" fill="${p1}" opacity=".3"/><circle cx="31" cy="42" r="2.4" fill="${p1}" opacity=".3"/>`;
  return "";
}

function leg(kind: "N" | "F", q: Record<string, string>, tone: string, deep: string): string {
  return `<g data-j="hip${kind}" transform="${q[`hip${kind}`]}"><rect x="-4.5" y="-1" width="9" height="15" rx="4.5" fill="${tone}"/>`
    + `<g data-j="knee${kind}" transform="${q[`knee${kind}`]}"><rect x="-4" y="-1" width="8" height="13" rx="4" fill="${tone}"/><ellipse cx="2.6" cy="12.1" rx="5.4" ry="2.6" fill="${deep}"/></g></g>`;
}
function arm(kind: "N" | "F", q: Record<string, string>, tone: string): string {
  return `<g data-j="arm${kind}" transform="${q[`arm${kind}`]}"><rect x="-3.6" y="-1" width="7.2" height="12" rx="3.6" fill="${tone}"/><circle cx="0" cy="11.5" r="3.2" fill="${tone}"/></g>`;
}

/**
 * The full pet as one SVG (viewBox 0 -3 96 99, feet on y 92; the -3 leaves room for a bob and the antenna). Pure: same input gives the same string.
 * `uid` must come from runnerUid. The face (eyes and mouth) sits between the <!--face--> markers so a test can check that
 * only the face changes with mood.
 */
export function runnerSvg(t: DnaTraits, uid: string, mood: DnaMood, pose: RunPose = STAND): string {
  const [p0, p1] = t.pal;
  const mid = mixHex(p0, p1, 0.5), rim = mixHex(p0, "#FFFFFF", 0.3), far = mixHex(p1, "#000000", 0.12);
  const q = poseTransforms(pose), grad = `${uid}g`;
  const squint = mood === "proud" ? 0.85 : 1;
  const shape = (fill: string) => headShape(t.body, fill);
  const torso = `<ellipse cx="46" cy="62" rx="17" ry="14" fill="${rim}" transform="translate(1.2 1.2)"/><ellipse cx="46" cy="62" rx="17" ry="14" fill="url(#${grad})"/><ellipse cx="50" cy="71" rx="9" ry="3" fill="${rim}" opacity=".35"/>`;
  const head = `<g data-j="head" transform="${q.head}">`
    + `<g data-j="ears" transform="${q.ears}">${t.acc === "ears" ? accBack("ears", p0, far) : `<circle cx="44" cy="15.5" r="5" fill="${far}"/><circle cx="30" cy="22" r="6" fill="${p0}"/>`}</g>`
    + `<g data-j="ant" transform="${q.ant}">${antenna(t.ant, p0, p1)}</g>`
    + shape(rim).replace("/>", ' transform="translate(1.3 1.3)"/>') + shape(`url(#${grad})`)
    + `<ellipse cx="39" cy="25" rx="6.5" ry="2.4" fill="#fff" opacity=".55" transform="rotate(-28 39 25)"/>`
    + pattern(t.pat, p1)
    + `<ellipse cx="68" cy="47" rx="4.2" ry="2.4" fill="#FF8A73" opacity=".45"/>`
    + `<!--face--><g data-j="eyes" transform="${q.eyes}">${eyes(t.eyes, mid, squint)}</g>${mouth(mood)}<!--/face-->`
    + accFront(t.acc, p1)
    + `</g>`;
  const puffs = [0, 1, 2, 3].map(i => `<circle data-j="puff${i}" r="1" transform="translate(48 92) scale(2)" fill="#A4A9BE" opacity="0"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -3 96 99" aria-hidden="true" focusable="false">`
    + `<defs><radialGradient id="${grad}" cx=".36" cy=".3" r=".78"><stop offset="0" stop-color="${mixHex(p0, "#FFFFFF", 0.18)}"/><stop offset=".55" stop-color="${p0}"/><stop offset="1" stop-color="${p1}"/></radialGradient></defs>`
    + `<ellipse data-j="shadow" transform="${q.shadow}" cx="48" cy="92.5" rx="20" ry="3.4" fill="#000" opacity=".35"/>`
    + `<g data-j="rig" transform="${q.rig}">`
    + `<g data-j="tail" transform="${q.tail}"><path d="M0 0Q-14 -4 -12 -17" fill="none" stroke="${p0}" stroke-width="4.6" stroke-linecap="round"/></g>`
    + leg("F", q, far, p1) + arm("F", q, far)
    + `<g data-j="body" transform="${q.body}">${torso}${accBody(t.acc)}${head}</g>`
    + leg("N", q, p0, p1) + arm("N", q, p0)
    + `</g>${puffs}</svg>`;
}

/** Joint and puff ids the loop writes, for tests and the component. */
export const JOINTS = ["rig", "body", "head", "hipN", "kneeN", "hipF", "kneeF", "armN", "armF", "ears", "ant", "tail", "eyes", "shadow"] as const;
