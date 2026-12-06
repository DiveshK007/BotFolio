/**
 * Season race maths shared by the arena (pure: no React, no Math.random, no Date, so server and client render the same).
 * Example mode moves each bot once per call with a seeded step; live mode only ever shows the real current return.
 * Drawing geometry lives in playground-logic.ts.
 */
import { dnaHash } from "@/lib/dna";
import type { DnaMood } from "@/lib/dna";

export const RET_MAX = 15; // percent; example moves stay inside the playground's shared ±15% scale

export const clampRet = (r: number) => Math.max(-RET_MAX, Math.min(RET_MAX, r));

/** The loop runs only when the stage is on screen, the tab is visible and motion is allowed. */
export const loopEnabled = (s: { motionOK: boolean; visible: boolean; hidden: boolean }) => s.motionOK && s.visible && !s.hidden;

/** Ease of cubic-bezier(.16,1,.3,1) (the DESIGN.md out curve), approximated for the frame loop. */
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 4);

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

/** The return after one call (example mode). Rounded to 2 decimals so the ledge and the list agree. */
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

/** Ranked by return, highest first; ties by id so the order is stable. */
export function rankRows<T extends { id: string | number; ret: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.ret - a.ret || String(a.id).localeCompare(String(b.id)));
}
