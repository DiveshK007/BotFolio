/**
 * Pose builders for the playground pets (pure, no DOM). Each returns a full RunPose for runner-art's poseTransforms.
 * t = seconds into the action, u = t / duration clamped to 0..1. Breathing and idle sway are added by the frame loop
 * (withIdle), not here. Vertical lifts (hops, cheers) are separate helpers in "lift" units (0..1) the loop scales to px.
 */
import type { DnaMood } from "@/lib/dna";
import { poseAt, type RunPose } from "./runner-art";

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeInOut = (t: number) => { const x = clamp01(t); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const easeIn = (t: number) => { const x = clamp01(t); return x * x * x; };
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 4);

export const P0: RunPose = { hipN: 0, kneeN: 0, hipF: 0, kneeF: 0, armN: 0, armF: 0, bob: 0, squash: 1, lean: 0, tilt: 0, tail: 0, ant: 0, ears: 0, blink: 1 };
const P = (o: Partial<RunPose>): RunPose => ({ ...P0, ...o });

/** Breathing and the slow sway of tail, antenna and ears, added on top of a calm pose. off: per-pet phase 0..1. */
export function withIdle(q: RunPose, nowMs: number, off: number, amt = 1): RunPose {
  const br = Math.sin((TAU * nowMs) / 3400 + off * 6) * amt;
  const sway = (amp: number, f: number, d: number) => amp * amt * Math.sin(TAU * (nowMs / 1000) * f + d + off * 9);
  return { ...q, armN: q.armN + 2 * br, armF: q.armF - 2 * br, squash: q.squash + 0.018 * br, tail: q.tail + sway(10, 0.5, 0), ant: q.ant + sway(7, 0.7, 1), ears: q.ears + sway(3, 0.45, 2) };
}

export const stand = (): RunPose => P({});
/** A few steps along its own plank and back. The x offset is walkDx. */
export const walk = (phase: number, u: number, mood: DnaMood): RunPose => poseAt(phase * 1.6, 0.55 * Math.min(1, 3 * Math.sin(Math.PI * clamp01(u))), mood);
export const walkDx = (u: number, dir: 1 | -1) => dir * Math.sin(Math.PI * clamp01(u)); // times 14 px (desktop) or 6 (phone)
export const walkFace = (u: number, dir: 1 | -1): 1 | -1 => (u < 0.5 ? dir : dir === 1 ? -1 : 1);
export function wave(t: number): RunPose {
  const w = Math.sin(TAU * 1.8 * t);
  return P({ armN: 152 + 16 * w, lean: -2, tilt: -4 + 2 * w, ears: 4 * w });
}
export function hop(u: number): RunPose {
  const e = Math.sin(Math.PI * clamp01(u));
  return P({ squash: u < 0.15 || u > 0.85 ? 0.9 : 1.06, armN: 60 * e, armF: 60 * e, tail: 14 });
}
export const hopLift = (u: number) => Math.sin(Math.PI * clamp01(u)); // times 18 px (desktop) or 12 (phone)
export function cheer(t: number): RunPose {
  const c = (t * 2.4) % 1, n = Math.floor(t * 2.4), s = Math.sin(TAU * 3 * t);
  return P({ armN: 158 + 10 * s, armF: 150 - 10 * s, squash: n < 2 && (c < 0.12 || c > 0.9) ? 0.86 : 1.04, tilt: -6, ant: 16 * Math.sin(TAU * 2 * t) });
}
/** Two hops, then still. Times 20 px (desktop) or 12 (phone). */
export const cheerLift = (t: number) => (Math.floor(t * 2.4) < 2 ? Math.sin(Math.PI * ((t * 2.4) % 1)) : 0);
export const think = (t: number): RunPose =>
  P({ tilt: -6 + 2 * Math.sin(TAU * 0.6 * t), armN: 118, ant: 12 * Math.sin(TAU * 1.6 * t), ears: 4 * Math.sin(TAU * 1.2 * t) });
export const lookaround = (u: number): RunPose => P({ tilt: -4 + 3 * Math.sin(TAU * u) });
export const lookaroundFace = (u: number): 1 | -1 => (u < 0.3 || u > 0.75 ? 1 : -1);
export const lookprop = (): RunPose => P({ tilt: 4, armF: 10 });
/** Keepy-uppy: looks up, nods the ball on beats 1-3. */
export function header(t: number): RunPose {
  const nod = headerNod(t);
  return P({ tilt: nod ? -2 : -9, armN: 24, armF: 24, squash: nod ? 0.94 : 1 });
}
export const headerNod = (t: number) => { const c = (t * 1.9) % 1, n = Math.floor(t * 1.9); return n >= 1 && n <= 3 && c < 0.18; };
/** Seated: thighs forward, shins out. seat = seat height in pet units (16 rocker, 8 beanbag, 0 the plank). */
export function sit(t: number, seat: number, kicking: boolean, lounge = false): RunPose {
  const kick = kicking ? Math.sin(TAU * 0.9 * t) * 10 : 0;
  return P({ hipN: 86 + kick, kneeN: 12 - 0.6 * kick, hipF: 82 - 0.6 * kick, kneeF: 16, bob: 18 - seat, lean: lounge ? -12 : -3, armN: 30, armF: 16 });
}
export const rockDeg = (t: number) => 4 * Math.sin(TAU * 0.45 * t);
export const sleep = (): RunPose => ({ ...sit(0, 0, false), tilt: 13, blink: 0.08, armN: 8, armF: 4, lean: 4 });

export const CLIMB_BEAT = 0.38; // s per hand-over-hand pull
/** Climb progress 0..1 in steps: each beat pulls over its first 60%, then holds, so the pet visibly hauls itself up. */
export function climbProgress(t: number, durS: number): number {
  const nb = Math.max(1, Math.round(durS / CLIMB_BEAT)), per = durS / nb;
  const i = Math.floor(t / per), f = (t - i * per) / per;
  return clamp01((i + smooth(Math.min(1, f / 0.6))) / nb);
}
/** Hand over hand facing the pole: reach with one arm while the other pulls, legs alternate knee-up and extended. */
export function climb(t: number): RunPose {
  const beat = Math.floor(t / CLIMB_BEAT), f = smooth(Math.min(1, ((t / CLIMB_BEAT) % 1) / 0.3));
  const A = { armN: 150, armF: 95, hipN: 70, kneeN: 90, hipF: 20, kneeF: 10 }, B = { armN: 95, armF: 150, hipN: 20, kneeN: 10, hipF: 70, kneeF: 90 };
  const [from, to] = beat % 2 ? [A, B] : [B, A];
  const mix = (k: keyof typeof A) => from[k] + (to[k] - from[k]) * f;
  return P({ armN: mix("armN"), armF: mix("armF"), hipN: mix("hipN"), kneeN: mix("kneeN"), hipF: mix("hipF"), kneeF: mix("kneeF"), lean: -8, tilt: -8 });
}
/** Both hands up on the pole, knees tucked, tail whipping. y follows easeIn. */
export const slide = (t: number): RunPose =>
  P({ armN: 168, armF: 158, hipN: 48, kneeN: 56, hipF: 38, kneeF: 66, lean: -4, tilt: -10, tail: 20 * Math.sin(TAU * 3 * t), ant: -18, ears: -10 });
/** Reaching for the pole before a climb or slide. */
export const grab = (): RunPose => P({ armN: 60, armF: 40, tilt: -6 });
export function land(u: number, hard: boolean): RunPose {
  const e = clamp01(u);
  return P({ squash: 1 - (hard ? 0.2 : 0.16) * Math.sin(Math.PI * e) * (1 - 0.4 * e), bob: 3 * Math.sin(Math.PI * e), armN: 40 * (1 - e), armF: 40 * (1 - e) });
}
export function shake(t: number, u: number): RunPose {
  const d = 1 - clamp01(u), w = TAU * 4.5 * t;
  return P({ tilt: 12 * Math.sin(w) * d, ears: 16 * Math.sin(w + 1) * d, ant: 22 * Math.sin(w + 2) * d, tail: 18 * Math.sin(w) * d });
}
export function sigh(u: number): RunPose {
  const e = easeOut(Math.min(1, 2 * clamp01(u)));
  return P({ tilt: 10 * e, armN: -6, armF: -8, squash: 1 - 0.04 * e, lean: 2 });
}
/** Arms forward, looking up for the ball; squashes on contact (u = contact). */
export const catchBall = (u: number, contact = 0.6): RunPose =>
  P({ armN: 120, armF: 110, tilt: -10, gy: -1.6, squash: Math.abs(u - contact) < 0.08 ? 0.94 : 1 });
/** Wind up (tilt +6), snap the head at u = 0.4 to send the ball off. */
export function tossHead(u: number): RunPose {
  const x = clamp01(u);
  return P({ tilt: x < 0.4 ? 6 * smooth(x / 0.4) : -14 * (1 - easeOut((x - 0.4) / 0.6)), squash: Math.abs(x - 0.4) < 0.05 ? 0.95 : 1, gy: -1.2 });
}
export const TOSS_AT = 0.4;

/** The first frame (SSR, no JS, reduced motion): deep losers sleep on their ledge, everyone else stands. */
export const restPose = (asleep: boolean): RunPose => (asleep ? sleep() : stand());
