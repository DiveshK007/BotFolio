// Pure math for the How it works showcase (HowDrum): scroll to step, the spring that chases it, the drum and flat
// deck poses, the index list centring and fade, and the ordered-dither threshold matrix. Adapted from the owner's
// portfolio (src/components/Work.jsx). No DOM, no three.js: unit-tested in how-drum-logic.test.ts.

/** One step per this share of the viewport height of scrolling (the runway's CSS uses the same 72vh). */
export const STEP_VH = 0.72;
/** Drum geometry, radians: the turn between plates and the extra gap that opens around the plate in focus. */
export const DRUM_STEP = 0.4;
export const DRUM_GAP = 0.2;
/** Drum radius as a share of the plate height. */
export const DRUM_R = 1.18;
/** Spring that eases the deck toward the scroll position. Damping ratio 17 / (2 * sqrt(90)) = 0.9: lightly
 *  underdamped, so a plate lands on its detent with a settle of about 0.2 %, never a visible bounce (DESIGN.md). */
export const SPRING_K = 90;
export const SPRING_C = 17;

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Frame-rate independent smoothing: the share of the gap to close this frame. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Scroll progress in steps (0 .. n-1) from the runway's top edge in viewport px. */
export function progressAt(runwayTop: number, headerH: number, stepPx: number, n: number): number {
  return stepPx > 0 ? clamp((headerH - runwayTop) / stepPx, 0, n - 1) : 0;
}

export const activeIndex = (p: number, n: number): number => clamp(Math.round(p), 0, n - 1);

export type Spring = { x: number; v: number };

/** Advance the spring toward target by dt seconds in 120 Hz substeps. Returns true once it has settled (and snaps). */
export function springStep(s: Spring, target: number, dt: number): boolean {
  const steps = Math.max(1, Math.ceil(dt * 120));
  const h = dt / steps;
  for (let k = 0; k < steps; k++) {
    s.v += (SPRING_K * (target - s.x) - SPRING_C * s.v) * h;
    s.x += s.v * h;
  }
  if (Math.abs(s.x - target) < 5e-4 && Math.abs(s.v) < 2e-3) {
    s.x = target;
    s.v = 0;
    return true;
  }
  return false;
}

export type DrumPose = { x: number; y: number; z: number; rx: number; ry: number; alpha: number; bow: number };

/**
 * Pose of plate i on the drum when the deck sits at ps (in steps). H is the plate height in px; x, y are px from the
 * deck centre (y down, DOM style), z is px toward the viewer. The plate in focus is pulled out and squared to the
 * viewer and leans toward the pointer (tilt, radians); the others tilt away over the top and under the bottom, and
 * a fast scroll bows every sheet (bow, px).
 */
export function drumPose(i: number, ps: number, H: number, tilt: { x: number; y: number }, bow: number): DrumPose {
  const R = H * DRUM_R;
  const d = i - ps;
  const g = smooth(Math.min(1, Math.abs(d)));
  const f = 1 - g;
  const th = d * DRUM_STEP + Math.sign(d) * DRUM_GAP * g;
  const z = R * (Math.cos(th) - 1) + H * 0.06 * f;
  return {
    // A small drift right as plates recede (the portfolio uses 0.28): enough to read as a drum, never into the list.
    x: -z * 0.1,
    y: R * Math.sin(th),
    z,
    rx: th + tilt.y * f,
    ry: -0.2 * g + tilt.x * f,
    alpha: 1 - clamp((Math.abs(th) - 1.0) / 0.4, 0, 1),
    bow: bow * (0.4 + 0.6 * g),
  };
}

export type FlatPose = { tx: number; ty: number; rot: number; scale: number; alpha: number; z: number };

/** No-WebGL deck: past plates fly up and to the left, the next three wait behind (vh = viewport height, px). */
export function flatPose(i: number, p: number, n: number, vh: number): FlatPose {
  const d = i - p;
  if (d < 0) {
    const t = -d;
    return { tx: -t * 60, ty: -t * vh * 0.85, rot: -t * 9, scale: 1, alpha: 1 - clamp((t - 0.55) / 0.45, 0, 1), z: n - i };
  }
  const m = Math.min(d, 3);
  return { tx: m * 18, ty: m * 16, rot: m * 2.6, scale: 1 - m * 0.04, alpha: 1 - clamp(d - 2.2, 0, 1), z: n - i };
}

/** translateY for the index list so the point between the two nearest items' centres sits in the box centre. */
export function listOffset(centres: readonly number[], p: number, boxH: number): number {
  if (!centres.length) return 0;
  const last = centres.length - 1;
  const i0 = clamp(Math.floor(p), 0, last);
  const i1 = Math.min(last, i0 + 1);
  return boxH / 2 - lerp(centres[i0], centres[i1], clamp(p - i0, 0, 1));
}

/** Index list item fade: full ink in focus, fading and shrinking slightly with distance. The opacity floor keeps the
 *  ink name at 4.5:1 or better on the alt band; the step number is full ink (.list .num), not faded with it. */
export const LIST_FLOOR = 0.62;
export function listItemLook(i: number, p: number): { opacity: number; scale: number } {
  const d = Math.min(Math.abs(i - p), 3);
  return { opacity: Math.max(LIST_FLOOR, 1 - d * 0.28), scale: 1 - d * 0.035 };
}

/** Ordered-dither threshold matrix (Bayer), size x size, row-major, values k / size^2 in [0, 1). size: a power of 2. */
export function bayer(size: number): number[] {
  let m = [[0]];
  for (let s = 1; s < size; s *= 2) {
    const next: number[][] = Array.from({ length: s * 2 }, () => new Array<number>(s * 2).fill(0));
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const v = m[y][x] * 4;
        next[y][x] = v;
        next[y][x + s] = v + 2;
        next[y + s][x] = v + 3;
        next[y + s][x + s] = v + 1;
      }
    m = next;
  }
  const n = size * size;
  return m.flat().map((v) => v / n);
}
export const BAYER8 = bayer(8);

export type Variant = "cards" | "flat" | "drum";

/** Which layout the showcase uses. Cards are the server and no-JS default; the pinned stage needs a wide, tall
 *  viewport, motion and no data saver; the drum also needs WebGL on a capable device. */
export function pickVariant(env: { wide: boolean; motionOK: boolean; saveData: boolean; webgl: boolean }): Variant {
  if (!env.wide || !env.motionOK || env.saveData) return "cards";
  return env.webgl ? "drum" : "flat";
}

export const pad2 = (n: number): string => String(n).padStart(2, "0");
