/**
 * Season race maths for the arena (pure: no React, no Math.random, no Date, so server and client render the same).
 * Example mode invents a history that starts at 0 (season start) and ends exactly at the racer's return. Live mode
 * has no history at all: callers pass path = null and draw one marker at the real return.
 */
import { dnaHash } from "@/lib/dna";
import type { DnaMood } from "@/lib/dna";

export const RET_MAX = 14; // percent; the chart domain is [-14, +14] everywhere
export const TRACK_H = 168; // px, one lane (RunnerChart passes it to the CSS as --track-h); 140 left a 46 px band for the line
export const PET_PX = 76; // px, pet box: the pet itself is about 72 px tall, inside the 56-72 px spec (CSS --pet)
export const PET_FEET_PX = ((92 + 3) / 99) * PET_PX; // the feet line inside the pet box (viewBox 0 -3 96 99)
export const SAMPLES = 48;
export const SLOT_STEP = 4; // samples dropped and added on each call

export const clampRet = (r: number) => Math.max(-RET_MAX, Math.min(RET_MAX, r));

/** Track units: the lane SVG is 1000 wide (= 100% of the track). The pet stands at 72%, so its line runs to x = 720. */
export const TRACK_W = 1000;
export const PET_X = 720;
/** Horizontal shift of one call slot on the path, in track units. */
export const SLOT_X = (SLOT_STEP / (SAMPLES - 1)) * PET_X;

/** Path d for a history: sample i sits at x = i / (n - 1) * PET_X, y = feetY(sample, max). Empty below two points. */
export function pathD(path: number[], max = RET_MAX): string {
  const n = path.length;
  if (n < 2) return "";
  return path.map((r, i) => `${i ? "L" : "M"}${((i / (n - 1)) * PET_X).toFixed(1)} ${feetY(r, max).toFixed(1)}`).join("");
}

/** Feet y on the drawn path at track x (0..PET_X), linear between samples: where a running pet stands. */
export function pathYAt(path: number[], x: number, max = RET_MAX): number {
  const n = path.length;
  if (n < 2) return feetY(path[0] ?? 0, max);
  const f = Math.max(0, Math.min(n - 1, (x / PET_X) * (n - 1))), i = Math.min(n - 2, Math.floor(f));
  return feetY(path[i] + (path[i + 1] - path[i]) * (f - i), max);
}

/**
 * Each lane's own symmetric domain half-width (percent): 15% headroom over its largest |return| on show, a floor of 8%
 * so small moves still read, rounded up to 2% steps so the axis does not twitch on every call. Labelled gridlines
 * (gridStep) make the per-lane scale visible.
 */
export function laneMax(ret: number, path: number[] | null): number {
  const m = Math.max(Math.abs(ret), ...(path ?? []).map(Math.abs));
  return Math.max(8, Math.ceil((m * 1.15) / 2) * 2);
}

/** The labelled ±gridline for a lane's domain, about half of it in 5% steps (8 -> 5, 16 -> 10, 50 -> 25). */
export const gridStep = (max: number) => 5 * Math.max(1, Math.round(max / 10));

/** The loop runs only when the stage is on screen, the tab is visible and motion is allowed. */
export const loopEnabled = (s: { motionOK: boolean; visible: boolean; hidden: boolean }) => s.motionOK && s.visible && !s.hidden;

/** Ease of cubic-bezier(.16,1,.3,1) (the DESIGN.md out curve), approximated for the frame loop. */
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 4);

/**
 * Feet y (px from the top of the lane) for a return. Higher return = smaller y. `max` is the domain half-width
 * (laneMax per lane). 0 stays centred.
 */
export function feetY(ret: number, max = RET_MAX): number {
  const r = Math.max(-max, Math.min(max, ret));
  return (TRACK_H - 10) - ((r + max) / (2 * max)) * ((TRACK_H - 10) - (PET_PX + 8));
}

/** Top of the pet box so that its feet sit on feetY. */
export const petTopFor = (ret: number, max = RET_MAX) => feetY(ret, max) - PET_FEET_PX;

/** Deterministic PRNG in [0, 1) from a 32-bit seed (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const streamSeed = (id: string | number, call: number, stream: number) =>
  (dnaHash(String(id)) ^ Math.imul(call + 1, 0x9e3779b1) ^ Math.imul(stream, 0x85ebca77)) >>> 0;

/** Pre-call history: starts at 0 (season start), random-walks, then bridges so the last sample is exactly endRet. */
export function seriesFor(id: string | number, vol: number, endRet: number, n = SAMPLES): number[] {
  const end = clampRet(endRet);
  const rng = mulberry32(streamSeed(id, -1, 0));
  const walk = [0];
  for (let i = 1; i < n; i++) walk.push(walk[i - 1] + (rng() * 2 - 1) * vol * 0.4);
  const out = walk.map((w, i) => clampRet(w + (end - walk[n - 1]) * (i / (n - 1))));
  out[0] = 0;
  out[n - 1] = end;
  return out;
}

/**
 * Slide the window: keep sample 0 (season start, 0%) so the key's "left = start" stays true, drop the oldest
 * SLOT_STEP later samples, append new ones bridging to nextRet (last sample exact). Older history is compressed.
 */
export function advance(prev: number[], id: string | number, call: number, vol: number, nextRet: number): number[] {
  const end = clampRet(nextRet);
  const last = prev[prev.length - 1] ?? 0;
  const rng = mulberry32(streamSeed(id, call, 1));
  const fresh: number[] = [];
  for (let k = 1; k <= SLOT_STEP; k++) {
    const wobble = k < SLOT_STEP ? (rng() * 2 - 1) * vol * 0.4 : 0;
    fresh.push(clampRet(last + (end - last) * (k / SLOT_STEP) + wobble));
  }
  fresh[SLOT_STEP - 1] = end;
  return [0, ...prev.slice(SLOT_STEP + 1), ...fresh];
}

/** The return after one call (example mode). Rounded to 2 decimals so the figure and the path agree. */
export function nextRet(ret: number, vol: number, id: string | number, call: number): number {
  const rng = mulberry32(streamSeed(id, call, 2));
  const move = (rng() - 0.45) * vol * 3.2;
  return Math.round(clampRet(ret + move) * 100) / 100;
}

/** Mood after a call from the bot's own move (percentage points). */
export function moodForMove(move: number): DnaMood {
  if (move >= 1.5) return "o";
  if (move > 0.15) return "proud";
  if (move < -0.15) return "sad";
  return "smile";
}

/** Dollar value of a season return on a $100,000 start. Manual grouping so server and client strings match. */
export function usdAt(ret: number): string {
  const v = Math.round(100000 * (1 + ret / 100)).toString(); // not clamped: money is the real figure
  return "$" + v.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Local trend of the history, -1..1: average change over the last few samples. Used for the pet's cadence. */
export function slopeNorm(path: number[] | null): number {
  if (!path || path.length < SLOT_STEP + 1) return 0;
  const n = path.length;
  const per = (path[n - 1] - path[n - 1 - SLOT_STEP]) / SLOT_STEP;
  return Math.max(-1, Math.min(1, per / 0.8));
}

/** Ranked by return, highest first; ties by id so the order is stable. */
export function rankRows<T extends { id: string | number; ret: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.ret - a.ret || String(a.id).localeCompare(String(b.id)));
}
