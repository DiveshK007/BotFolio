/**
 * Pure maths for the arena playground (Playground.tsx): the shared scale, ledge signs, props, the idle scheduler, call
 * moves and bubble placement. No React, no DOM, no Math.random, no Date: server and client agree and tests can seed.
 */
import { botSeed, dnaHash, type DnaMood } from "@/lib/dna";

/** Same identity that DnaBot reads from the public bot or the example fixture. */
export function arenaIdentity(row: { id: string; name: string; dnaSeed?: string | null; personaText?: string }) {
  const seed = row.dnaSeed || (/^\d+$/.test(row.id) ? botSeed(row.id) : row.id);
  return { seed, hint: `${row.name} ${row.personaText ?? ""}` };
}

/** One shared scale for every bot: ±15% (percent of the $100,000 start). Positions clamp to it; values never do. */
export const SCALE = 15;
export const clampScale = (ret: number) => Math.max(-SCALE, Math.min(SCALE, ret));
/** Ledge top as a percent of the plot box height: +15 at 0, the $100k rail at 50, -15 at 100. */
export const yPct = (ret: number) => ((SCALE - clampScale(ret)) / (2 * SCALE)) * 100;
export const offScale = (ret: number): "up" | "down" | null => (ret > SCALE ? "up" : ret < -SCALE ? "down" : null);
/** Signed percent with the real minus sign. */
export const signText = (ret: number, digits = 2) => `${ret >= 0 ? "+" : "−"}${Math.abs(ret).toFixed(digits)}%`;
/** A call's move in percentage points, never unitless. */
export const ptsText = (move: number) => `${move >= 0 ? "+" : "−"}${Math.abs(move).toFixed(2)} pts`;
/** |move| at or below this reads as flat (the same threshold as moodForMove's smile). */
export const FLAT = 0.15;

/**
 * Stage geometry per breakpoint, in px. Playground.module.css carries the same numbers as CSS variables (keep in
 * sync); the CSS places everything at SSR, these are for tests and the client's bubble placement.
 */
export const GEO = {
  wide: { stageH: 520, pet: 112, plotTop: 128, plotBot: 26, axis: 64, padR: 16, beam: 40, signH: 34, signOffH: 46, hop: 24 },
  narrow: { stageH: 400, pet: 78, plotTop: 88, plotBot: 22, axis: 44, padR: 6, beam: 22, signH: 16, signOffH: 16, hop: 14 },
} as const;
/** Pet box height from its width (runner viewBox 0 -3 96 99). */
export const boxH = (pet: number) => (pet * 99) / 96;
/** The sole line inside the pet box: runnerSvg's ground at viewBox y 92.5, which is 95.5 of the 99 units down. */
export const FEET_FRAC = (92.5 + 3) / 99;
export const feetPx = (pet: number) => boxH(pet) * FEET_FRAC;

/** Desktop plank width: min(colW - 18, 132). Phone: min(colW - 6, 60), or colW - 4 with six bots. Same as the CSS. */
export const plankW = (colW: number, narrow: boolean, n: number) =>
  narrow ? (n >= 6 ? colW - 4 : Math.min(colW - 6, 60)) : Math.min(colW - 18, 132);

/** Phone sign text that fits its plank: tier 1 "1·+4.20%", tier 2 "+4.20%", tier 3 "+4.2%", tier 4 "+4%". Width = chars*0.6*px + 6. */
export function signFit(plank: number, ret: number, rank: number): { text: string; px: number } {
  const cue = ret > SCALE ? "▲" : ret < -SCALE ? "▼" : "";
  const fits = (t: string, px: number) => t.length * 0.6 * px + 6 <= plank;
  const t1 = `${rank}·${signText(ret)}${cue}`, t2 = `${signText(ret)}${cue}`, t3 = `${signText(ret, 1)}${cue}`;
  if (fits(t1, 10)) return { text: t1, px: 10 };
  if (fits(t2, 10)) return { text: t2, px: 10 };
  if (fits(t3, 9.5)) return { text: t3, px: 9.5 };
  // Six bots on a 360 px phone: whole percent, still signed (the list carries the exact figure).
  return { text: `${signText(ret, 0)}${cue}`, px: 9 };
}

export type PropKind = "ball" | "lantern" | "rocker" | "beanbag" | "pennant" | "pinwheel";
export const PROPS: PropKind[] = ["ball", "lantern", "rocker", "beanbag", "pennant", "pinwheel"];
/** One prop per bot, unique for up to six bots, from the bot's hash (linear probing). Order-independent. */
export function assignProps(ids: (string | number)[]): Record<string, PropKind> {
  const used = new Set<PropKind>(), out: Record<string, PropKind> = {};
  for (const id of [...ids].map(String).sort()) {
    let k = dnaHash("prop" + id) % PROPS.length;
    for (let j = 0; j < PROPS.length && used.has(PROPS[k]); j++) k = (k + 1) % PROPS.length;
    used.add(PROPS[k]);
    out[id] = PROPS[k];
  }
  return out;
}

/** The face shown before the first call: a deep loss looks sad, a good season proud. */
export const restMood = (ret: number): DnaMood => (ret <= -5 ? "sad" : ret >= 3 ? "proud" : "smile");
/** A sad bot this far down sleeps on its ledge. The one rule for SSR, reduced motion and the frame loop. */
export const restsAsleep = (ret: number, mood: DnaMood) => ret <= -4 && mood === "sad";

export type IdleKind = "header" | "lookprop" | "rock" | "lounge" | "wave" | "lookaround" | "walk" | "hop" | "stand" | "sleep";
export interface IdlePick { kind: IdleKind; durMs: number; dir?: 1 | -1 }
const PROP_IDLE: Record<PropKind, IdlePick> = {
  ball: { kind: "header", durMs: 2600 }, lantern: { kind: "lookprop", durMs: 2400 }, rocker: { kind: "rock", durMs: 6500 },
  beanbag: { kind: "lounge", durMs: 6500 }, pennant: { kind: "wave", durMs: 2400 }, pinwheel: { kind: "lookprop", durMs: 2400 },
};
export const propIdle = (prop: PropKind): IdlePick => ({ ...PROP_IDLE[prop] });

/** The next idle action. Pure: the caller owns the seeded rng (mulberry32 per pet, created after mount). */
export function pickIdle(rng: () => number, s: { mood: DnaMood; ret: number; prop: PropKind }): IdlePick {
  const r = rng();
  if (restsAsleep(s.ret, s.mood)) return r < 0.7 ? { kind: "sleep", durMs: 9000 + rng() * 4000 } : { kind: "lookaround", durMs: 2600 };
  const proud = s.mood === "proud" || s.mood === "o" || s.ret >= 3;
  if (r < 0.3) return propIdle(s.prop);
  if (r < 0.46) return { kind: "lookaround", durMs: 2600 };
  if (r < 0.6) return { kind: "wave", durMs: 1700 };
  if (r < 0.78) return { kind: "walk", durMs: 2600, dir: rng() < 0.5 ? -1 : 1 };
  if (r < (proud ? 1 : 0.9)) return { kind: "hop", durMs: 520 }; // proud bots give the stand slot to a hop
  return { kind: "stand", durMs: 1400 };
}
/** Stand gap after each idle action, ms. */
export const idleGap = (rng: () => number) => 1200 + rng() * 2000;

/** dy = old pixel y minus new pixel y (positive = the ledge rose). Small moves hop in place. */
export const moveKind = (dy: number, narrow: boolean): "hop" | "climb" | "slide" =>
  Math.abs(dy) < (narrow ? 7 : 10) ? "hop" : dy > 0 ? "climb" : "slide";
export const climbMs = (dy: number) => Math.min(1500, Math.max(520, 380 + 9 * Math.abs(dy)));
export const slideMs = (dy: number) => Math.min(900, Math.max(380, 260 + 3.2 * Math.abs(dy)));

export interface Rect { x: number; y: number; w: number; h: number }
export const rectsOverlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export interface BubbleIn {
  colL: number; colW: number; cx: number; headTop: number; signRect: Rect; stageW: number; stageH: number;
  w: number; h: number; narrow: boolean; placed: Rect[]; obstacles: Rect[];
}
export interface BubbleAt { x: number; y: number; below: boolean; tail: number }
/**
 * Where bubble i goes: above the head, (phone, odd i) above and raised, below the sign, below the sign + 22. The first
 * candidate that stays inside the stage (2 px inset) and touches no placed bubble and no obstacle wins. Desktop bubbles
 * stay in their own column. Phone chips are wider than a column, so when all of those collide they try more heights
 * (raised 20 or 40, below + 44), each centred and then nudged a third of their width either way. null = no room at all
 * (the list row still has the move).
 */
export function placeBubble(i: number, a: BubbleIn): BubbleAt | null {
  const lo = a.narrow ? 2 : a.colL + 4, hi = a.narrow ? a.stageW - a.w - 2 : a.colL + a.colW - 4 - a.w;
  const xAt = (dx: number) => Math.max(lo, Math.min(hi, a.cx - a.w / 2 + dx));
  const above = a.headTop - a.h - 8, below = a.signRect.y + a.signRect.h + 10;
  const ys: [number, boolean][] = [[above, false]];
  if (a.narrow && i % 2 === 1) ys.push([above - 20, false]);
  ys.push([below, true], [below + 22, true]);
  const cands: [number, number, boolean][] = ys.map(([y, b]) => [xAt(0), y, b]);
  if (a.narrow) {
    const more: [number, boolean][] = [...(i % 2 === 1 ? [] : [[above - 20, false] as [number, boolean]]), [above - 40, false], [below + 44, true]];
    for (const [y, b] of [...ys, ...more]) for (const dx of [0, a.w / 3, -a.w / 3]) cands.push([xAt(dx), y, b]);
  }
  for (const [x, y, isBelow] of cands) {
    const r = { x, y, w: a.w, h: a.h };
    if (x < 2 || y < 2 || x + a.w > a.stageW - 2 || y + a.h > a.stageH - 2) continue;
    if (a.placed.some(p => rectsOverlap(p, r)) || a.obstacles.some(o => rectsOverlap(o, r))) continue;
    return { x, y, below: isBelow, tail: Math.max(12, Math.min(a.w - 12, a.cx - x)) };
  }
  return null;
}

/** "Call 1: 2 up, 1 down, 2 flat. Biggest move: AlphaWolf, +1.55 pts." */
export function callSummary(n: number, moves: { name: string; move: number }[]): string {
  const up = moves.filter(m => m.move > FLAT).length, down = moves.filter(m => m.move < -FLAT).length;
  const big = moves.reduce<{ name: string; move: number } | null>((b, m) => (!b || Math.abs(m.move) > Math.abs(b.move) ? m : b), null);
  return `Call ${n}: ${up} up, ${down} down, ${moves.length - up - down} flat.${big ? ` Biggest move: ${big.name}, ${ptsText(big.move)}.` : ""}`;
}
