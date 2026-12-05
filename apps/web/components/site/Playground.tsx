"use client";
/**
 * The arena as a pet playground. One climbing frame is the chart: each bot has a pole, and its ledge clamps to the pole
 * at its season return on one shared ±15% scale (playground-logic.ts). The lit rail is the $100,000 start; the pit
 * below it is down. Pets live on their ledges (idle play, a shared ball, gaze) and climb or slide on a call.
 *
 * Positions are CSS only (percent of the plot box from --r), so the server render is final and needs no measuring.
 * A call re-renders the new --r; a layout effect then FLIPs the ledge and pet back to the old height before paint and
 * the frame loop eases them home. One rAF loop owns every pet (state outside React, joints written only on change); it
 * runs only on screen, in a visible tab, with motion allowed. Names and reasons are JSX text only; the SVG strings
 * (runner-art.ts, playground-art.ts) take traits and palette hex, never user text. The stage is aria-hidden: the ranked
 * list and the live region carry every fact.
 */
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { short } from "@/lib/site/format";
import { dnaHash, type DnaMood, type DnaTraits } from "@/lib/dna";
import { easeOut, loopEnabled, mulberry32, rankRows, usdAt } from "./runner-chart-logic";
import { JOINTS, poseTransforms, runnerSvg, runnerUid, STAND, traitsForBot, type RunPose } from "./runner-art";
import {
  assignProps, boxH, climbMs, FLAT, GEO, idleGap, moveKind, offScale, pickIdle, placeBubble, plankW, propIdle,
  ptsText, restsAsleep, signFit, signText, slideMs, yPct, type BubbleAt, type PropKind, type Rect,
} from "./playground-logic";
import * as Pose from "./pet-poses";
import { BALL_SVG, BUCKET_SVG, CASTLE_SVG, PROP_DX, PROP_VB, propSvg, RAKE_SVG, TUNNEL_SVG } from "./playground-art";
import styles from "./Playground.module.css";

export interface PlaygroundRow {
  id: string; name: string; personaText?: string; dnaSeed?: string | null; isHouse?: boolean; you?: boolean; owner?: string;
  ret: number; mood: DnaMood; thinking: boolean; bubble: string | null; move: number | null; crown: boolean;
}

// The top human-raised bot's marker: a plain dot, not a crown (no trophy imagery, CLAUDE.md). Still read out by its label.
const CROWN = <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true" focusable="false"><circle cx="4" cy="4" r="3.5" fill="currentColor" /></svg>;
const f1 = (n: number) => n.toFixed(1);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const REACH = 220; // ms: step to the pole before a climb or slide

/* ------------------------------------------------------------------ engine (no React) */

type ActKind = "stand" | "walk" | "wave" | "hop" | "cheer" | "think" | "lookaround" | "lookprop" | "header" | "rock" | "lounge" | "sleep"
  | "grab" | "climb" | "slide" | "land" | "shake" | "sigh" | "catch" | "toss" | "visit" | "back";
interface Act { kind: ActKind; t0: number; dur: number; dir: 1 | -1; hard?: boolean; post?: boolean }
interface Move { kind: "hop" | "climb" | "slide"; t0: number; dur: number; y0: number; hard: boolean; cross: boolean }
interface Pet {
  id: string; i: number; prop: PropKind; ret: number; prevRet: number; mood: DnaMood; thinking: boolean;
  wrap: HTMLElement | null; joints: Record<string, Element>; written: Record<string, string>; last: RunPose | null; tf: string;
  col: HTMLElement | null; ledge: HTMLElement | null; notch: HTMLElement | null; stem: HTMLElement | null; ghost: HTMLElement | null;
  flash: HTMLElement | null; spark: HTMLElement | null; rocker: Element | null; burst: Element | null;
  rng: () => number; off: number; blinkEvery: number; blinkOff: number; phase: number;
  act: Act; pending: { at: number; kind: ActKind; dur: number } | null;
  move: Move | null; ledgeTw: { t0: number; y0: number; s0: number; flip: boolean } | null; ledgeOff: number;
  dx: number; yo: number; lift: number; face: 1 | -1; turnAt: number; home: number; rock: number; rockW: string; sleeping: boolean;
  look: { pet: Pet; until: number } | null; sacc: { gx: number; gy: number; until: number }; waveAt: number; lastMove: number;
  puffs: ({ t0: number; x: number; dx: number } | null)[];
}
interface Geo { W: number; H: number; plotTop: number; plotH: number; axis: number; colW: number; pet: number; bh: number; k: number; narrow: boolean; n: number; beam: number }
interface Ball {
  el: HTMLElement | null; shadow: HTMLElement | null; owner: Pet; mode: "rest" | "toss" | "out" | "held" | "toss2" | "back";
  x: number; y: number; vy: number; t0: number; next: number; to: Pet | null; ax: number; ay: number; z: string; w: string;
}
interface Engine {
  pets: Map<string, Pet>; geo: Geo | null; ball: Ball | null; running: boolean; motionOK: boolean; frame: number; scripted: boolean;
  pointer: { x: number; y: number; t: number } | null; leaderId: string | null; humanId: string | null; bigPending: boolean;
  turnAt: number; eventAt: number; rng: () => number;
}

/** The engine lives in a ref and is only touched from effects and event handlers, never during render. */
type EngineRef = RefObject<Engine | null>;
const engOf = (ref: EngineRef): Engine => (ref.current ??= newEngine());
const newEngine = (): Engine => ({
  pets: new Map(), geo: null, ball: null, running: false, motionOK: true, frame: 0, scripted: false, pointer: null, leaderId: null, humanId: null, bigPending: false,
  turnAt: -1e9, eventAt: 0, rng: mulberry32(0x5eed),
});

function newPet(id: string, i: number, prop: PropKind, ret: number, mood: DnaMood, thinking: boolean): Pet {
  const h = dnaHash(id);
  const asleep = restsAsleep(ret, mood);
  return {
    id, i, prop, ret, prevRet: ret, mood, thinking, wrap: null, joints: {}, written: {}, last: null, tf: "",
    col: null, ledge: null, notch: null, stem: null, ghost: null, flash: null, spark: null, rocker: null, burst: null,
    rng: mulberry32(h ^ 0xa5a5), off: (h % 1000) / 1000, blinkEvery: 3.2 + (h % 1500) / 1000, blinkOff: (h % 997) / 997, phase: 0,
    act: { kind: asleep ? "sleep" : "stand", t0: 0, dur: 0, dir: 1 }, pending: null, move: null, ledgeTw: null, ledgeOff: 0,
    dx: 0, yo: 0, lift: 0, face: 1, turnAt: -1e9, home: 0, rock: 0, rockW: "", sleeping: asleep,
    look: null, sacc: { gx: 0, gy: 0, until: 0 }, waveAt: -1e9, lastMove: 0, puffs: [null, null, null, null],
  };
}

const colCx = (g: Geo, i: number) => g.axis + g.colW * (i + 0.5);
const ledgeY = (g: Geo, ret: number) => g.plotTop + (yPct(ret) / 100) * g.plotH;
const pdx = (g: Geo, p: Pet) => (p.prop === "rocker" ? 2 : g.narrow ? -2 : 4) * g.k;
const petX = (g: Geo, p: Pet) => colCx(g, p.i) + pdx(g, p) + p.dx;
const petFeet = (g: Geo, p: Pet) => ledgeY(g, p.ret) + p.yo + p.lift;
/** The pet's centre offset (from its stand) when it holds its pole. */
const poleDx = (g: Geo, p: Pet) => plankW(g.colW, g.narrow, g.n) / 2 + 2 - pdx(g, p) - 0.27 * g.pet;
/** How far a visiting pet walks from its stand to its plank's edge. */
const edgeDx = (g: Geo) => Math.max(4 * g.k, plankW(g.colW, g.narrow, g.n) / 2 - 0.28 * g.pet);

/**
 * Turning round is an instant mirror swap, hidden by a tiny hop and a blink (stepPet), never a squashed card flip.
 * Idle turns wait TURN_GAP per pet and go one pet at a time; call moves, walks and the ball (forced) always turn.
 */
const TURN_GAP = 4800, TURN_SOLO = 450, TURN_HOP = 170;
const canTurn = (eng: Engine, p: Pet, now: number) => now - p.turnAt >= TURN_GAP && now - eng.turnAt >= TURN_SOLO;
function turn(eng: Engine, p: Pet, dir: 1 | -1, now: number, forced: boolean): boolean {
  if (p.face === dir) return true;
  if (!forced && !canTurn(eng, p, now)) return false;
  p.face = dir; p.turnAt = now; eng.turnAt = now;
  return true;
}
const asleepNow = (p: Pet) => p.act.kind === "sleep";
const seated = (p: Pet) => p.act.kind === "sleep" || p.act.kind === "rock" || p.act.kind === "lounge";
const CALL_KINDS: ActKind[] = ["think", "grab", "climb", "slide", "land", "shake", "cheer", "sigh"];
const busy = (p: Pet) => !!p.move || p.thinking || CALL_KINDS.includes(p.act.kind) || p.act.kind === "catch" || p.act.kind === "toss";

function setAct(p: Pet, kind: ActKind, dur: number, now: number, extra: Partial<Act> = {}) {
  p.act = { kind, t0: now, dur, dir: 1, ...extra };
  if (kind === "lookprop" && p.burst) (p.burst as SVGGElement).animate?.([{ transform: "rotate(0deg)" }, { transform: "rotate(432deg)" }], { duration: 1200, easing: "cubic-bezier(.16,1,.3,1)" });
}

/** Writes only the joints whose transform changed (most joints are still most of the time). */
function writePose(p: Pet, q: RunPose) {
  p.last = q;
  const T = poseTransforms(q);
  for (const k of JOINTS) {
    if (p.written[k] === T[k]) continue;
    p.written[k] = T[k];
    p.joints[k]?.setAttribute("transform", T[k]);
  }
}
function placeWrap(p: Pet) {
  const tf = `translate(${f1(p.dx)}px, ${f1(p.yo + p.lift)}px) rotate(${p.rock.toFixed(2)}deg) scaleX(${p.face.toFixed(3)})`;
  if (tf !== p.tf && p.wrap) { p.tf = tf; p.wrap.style.transform = tf; }
}
function setLedgeOff(p: Pet, off: number, stemScale: number | null) {
  p.ledgeOff = off;
  const tf = Math.abs(off) < 0.05 ? "" : `translateY(${f1(off)}px)`;
  if (p.ledge) p.ledge.style.transform = tf;
  if (p.notch) p.notch.style.transform = tf;
  if (p.stem && stemScale !== null) p.stem.style.transform = Math.abs(stemScale - 1) < 0.001 ? "" : `scaleY(${stemScale.toFixed(3)})`;
}
function setSleeping(p: Pet, on: boolean) {
  if (p.sleeping === on) return;
  p.sleeping = on;
  if (p.col) p.col.dataset.sleep = on ? "1" : "0";
}
function puff(p: Pet, now: number, n: number) {
  for (let j = 0; j < 4; j++) p.puffs[j] = j < n ? { t0: now - j * 40, x: 48 + (j % 2 ? 14 : -14), dx: j % 2 ? 9 : -9 } : null;
}

/** Calm final state: no transforms in flight, the rest pose (reduced motion, or the loop stopping mid-move). */
function settle(p: Pet, pose: boolean) {
  p.move = null; p.ledgeTw = null; p.dx = 0; p.home = 0; p.yo = 0; p.lift = 0; p.rock = 0; p.face = 1; p.pending = null;
  setLedgeOff(p, 0, 1);
  if (p.stem) p.stem.style.opacity = "";
  const asleep = restsAsleep(p.ret, p.mood) && !p.thinking;
  p.act = { kind: p.thinking ? "think" : asleep ? "sleep" : "stand", t0: 0, dur: p.thinking ? Infinity : 0, dir: 1 };
  setSleeping(p, asleep);
  p.puffs.fill(null);
  for (let j = 0; j < 4; j++) p.joints[`puff${j}`]?.setAttribute("opacity", "0");
  if (p.rocker && p.rockW) { p.rocker.setAttribute("transform", "rotate(0 0 0)"); p.rockW = ""; }
  placeWrap(p);
  if (pose) writePose(p, Pose.restPose(asleep));
}
function settleBall(eng: Engine) {
  const B = eng.ball;
  if (!B) return;
  B.mode = "rest"; B.x = 0; B.y = 0; B.vy = 0; B.to = null;
  writeBall(B, 0);
}
function writeBall(B: Ball, spin: number) {
  const z = B.mode === "rest" || B.mode === "toss" ? "" : "900";
  if (B.el && z !== B.z) { B.z = z; B.el.style.zIndex = z; }
  const w = `translate(${f1(B.x)}px, ${f1(B.y + B.owner.ledgeOff)}px) rotate(${spin.toFixed(0)}deg)`;
  if (B.el && w !== B.w) { B.w = w; B.el.style.transform = w; }
  if (B.shadow) {
    const away = B.mode !== "rest" && B.mode !== "toss";
    B.shadow.style.transform = `translate(${f1(away ? 0 : B.x)}px, ${f1(B.owner.ledgeOff)}px) scaleX(${(away ? 0.4 : clamp(1 + B.y / 120, 0.4, 1)).toFixed(2)})`;
  }
}

/** Points the pets look at, in stage px. */
const headOf = (g: Geo, p: Pet) => ({ x: petX(g, p), y: petFeet(g, p) - g.bh * 0.6 });

function attract(eng: Engine, src: Pet, now: number, ms: number) {
  eng.pets.forEach(o => { if (o !== src && !busy(o) && !seated(o) && Math.abs(o.i - src.i) <= 2) o.look = { pet: src, until: now + ms }; });
}
function poke(eng: Engine, p: Pet) {
  if (!eng.running || busy(p)) return;
  const now = performance.now();
  if (asleepNow(p)) { setAct(p, "shake", 700, now); setSleeping(p, false); return; }
  setAct(p, "hop", 520, now);
  attract(eng, p, now, 1500);
}

/** A call starts: everyone thinks, any move is cancelled, the ball goes home. */
function startThink(eng: Engine, p: Pet, now: number) {
  p.move = null; p.pending = null; p.look = null; p.lift = 0; p.yo = 0;
  p.home = 0; // back to its stand: the bubbles are placed over the column centre
  setAct(p, "think", Infinity, now);
  setSleeping(p, false);
  settleBall(eng);
}
/** The call resolved: the ledge already sits at the new return (CSS). Put it back where it was and ease it home. */
function resolve(eng: Engine, p: Pet, prev: number, now: number, ghostOn: boolean) {
  const g = eng.geo;
  p.prevRet = prev;
  p.lastMove = p.ret - prev;
  p.home = 0;
  if (!g || !eng.running) { settle(p, !eng.motionOK); return; }
  const dy = ((yPct(prev) - yPct(p.ret)) / 100) * g.plotH; // old y minus new y: positive = rose
  const r0 = Math.abs(clamp(prev, -15, 15)), r1 = Math.abs(clamp(p.ret, -15, 15));
  const flip = prev >= 0 !== p.ret >= 0;
  p.ledgeTw = Math.abs(dy) > 0.05 ? { t0: now, y0: dy, s0: r1 > 0.01 ? r0 / r1 : 1, flip } : null;
  setLedgeOff(p, p.ledgeTw ? dy : 0, p.ledgeTw && !flip ? p.ledgeTw.s0 : 1);
  if (flip && p.stem) p.stem.style.opacity = "0";
  if (ghostOn && p.ghost && Math.abs(dy) > 0.5) {
    p.ghost.style.transform = `translateY(${f1(dy)}px)`;
    p.ghost.animate?.([{ opacity: 0.6 }, { opacity: 0.6, offset: 0.3 }, { opacity: 0 }], { duration: 2000, easing: "ease-out" });
  }
  if (p.flash) {
    p.flash.dataset.dir = p.ret >= prev ? "up" : "down";
    p.flash.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: "ease-out" });
  }
  if (flip && p.spark) p.spark.animate?.([{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 500 });
  const kind = moveKind(dy, g.narrow);
  const hard = flip || (kind === "slide" && Math.abs(dy) >= 40);
  p.move = kind === "hop"
    ? { kind, t0: now, dur: 560, y0: dy, hard: flip, cross: flip }
    : { kind, t0: now + 120, dur: kind === "climb" ? climbMs(dy) : slideMs(dy), y0: dy, hard, cross: flip };
  p.yo = dy;
  setAct(p, kind === "hop" ? "hop" : "stand", kind === "hop" ? 560 : Infinity, now);
  placeWrap(p);
  eng.bigPending = true;
}
function land(eng: Engine, p: Pet, now: number, hard: boolean, cross: boolean) {
  puff(p, now, hard ? 4 : 2);
  setAct(p, "land", hard ? 300 : 220, now, { hard, post: true });
  if (cross && p.stem) p.stem.animate?.([{ opacity: 0 }, { opacity: 0.5 }], { duration: 300 }).finished.then(() => { if (p.stem) p.stem.style.opacity = ""; }, () => {});
  const B = eng.ball;
  if (B && B.owner === p && B.mode === "rest") B.vy = -(hard ? 4.6 : 3);
}
/** After a call's landing: cheer, sigh or a calm stand, by mood. */
function react(eng: Engine, p: Pet, now: number) {
  if (p.mood === "proud" || p.mood === "o") { setAct(p, "cheer", 1250, now, { post: true }); attract(eng, p, now, 1400); }
  else if (p.mood === "sad") setAct(p, "sigh", 2200, now, { post: true });
  else setAct(p, "stand", 1200, now, { post: true });
}
/** The current action ran out: chain the call reaction, else a stand gap, else the next idle pick. */
function finish(eng: Engine, p: Pet, now: number) {
  const a = p.act;
  if (a.kind === "land") { if (a.hard) setAct(p, "shake", 760, now, { post: true }); else react(eng, p, now); return; }
  if (a.kind === "shake" && a.post) { react(eng, p, now); return; }
  // A visit ends at the plank's edge: stay there a while (a stand), then walk home before anything else.
  if (a.kind === "visit") { p.home = a.dir * (eng.geo ? edgeDx(eng.geo) : 0); setAct(p, "stand", 2400 + p.rng() * 1600, now); return; }
  if (a.kind === "back") p.home = 0;
  if (a.kind !== "stand") { setAct(p, "stand", a.post ? 2400 : idleGap(p.rng), now); return; }
  if (p.home) {
    const dir = p.home > 0 ? -1 : 1;
    if (turn(eng, p, dir, now, false)) setAct(p, "back", 1500, now, { dir }); else setAct(p, "stand", 900, now);
    return;
  }
  const pick = pickIdle(p.rng, { mood: p.mood, ret: p.ret, prop: p.prop });
  // A walk turns round half way, so it starts the way the pet faces and only when that turn keeps the turn gap.
  if (pick.kind === "walk" && now + pick.durMs / 2 - p.turnAt < TURN_GAP) { setAct(p, "lookaround", 2600, now); return; }
  setAct(p, pick.kind as ActKind, pick.durMs, now, { dir: pick.kind === "walk" ? p.face : pick.dir ?? 1 });
}

/**
 * The shared idle event, one at a time every 6-10 s: an idle pet walks to the edge of its plank, faces a neighbour and
 * waves; the neighbour looks over and waves back. Skipped while the ball is in play (that is the other shared event).
 */
function visit(eng: Engine, now: number) {
  const B = eng.ball;
  if (B && (B.mode !== "rest" || B.owner.act.kind === "header")) return;
  const free = (x: Pet) => !busy(x) && !seated(x) && !asleepNow(x) && x.home === 0 && x.act.kind !== "visit" && x.act.kind !== "back";
  const pets = [...eng.pets.values()];
  const cands = pets.filter(x => free(x) && (x.act.kind === "stand" || x.act.kind === "lookaround" || x.act.kind === "lookprop"));
  for (let tries = cands.length; tries > 0; tries--) {
    const p = cands.splice(Math.floor(eng.rng() * cands.length), 1)[0];
    const nbs = pets.filter(x => Math.abs(x.i - p.i) === 1 && free(x));
    if (!nbs.length) continue;
    const nb = nbs[Math.floor(eng.rng() * nbs.length)], dir: 1 | -1 = nb.i > p.i ? 1 : -1;
    if (!turn(eng, p, dir, now, false)) continue;
    setAct(p, "visit", 2800, now, { dir });
    p.look = { pet: nb, until: now + 2800 };
    nb.pending = { at: now + 1250, kind: "wave", dur: 1700 };
    nb.look = { pet: p, until: now + 3400 };
    if (B) B.next = Math.max(B.next, now + 3600);
    return;
  }
}

/** The first second: every pet already busy with its own thing, staggered; the leader hops, the top human waves. */
function script(eng: Engine, now: number) {
  eng.scripted = true;
  eng.pets.forEach(p => {
    if (p.thinking || p.move) return;
    const sleepy = restsAsleep(p.ret, p.mood);
    const pick = sleepy ? { kind: "sleep" as const, durMs: 9000 } : propIdle(p.prop);
    setAct(p, pick.kind, pick.kind === "rock" || pick.kind === "lounge" ? 5200 : pick.durMs, now - 200 + p.i * 140);
    if (p.id === eng.leaderId && !sleepy) p.pending = { at: now + 300, kind: "hop", dur: 520 };
    else if (p.id === eng.humanId && !sleepy) p.pending = { at: now + 500, kind: "wave", dur: 1700 };
  });
}

function stepPet(eng: Engine, p: Pet, now: number, dt: number) {
  const g = eng.geo!;
  const k = g.k;
  // The ledge (and its axis notch and stem) eases from the old level to the new one.
  if (p.ledgeTw) {
    const e = easeOut((now - p.ledgeTw.t0) / 520);
    setLedgeOff(p, p.ledgeTw.y0 * (1 - e), p.ledgeTw.flip ? 1 : lerp(p.ledgeTw.s0, 1, e));
    if (e >= 1) p.ledgeTw = null;
  }
  if (p.pending && now >= p.pending.at) { if (!busy(p)) setAct(p, p.pending.kind, p.pending.dur, now); p.pending = null; }
  // The body's move on a call: hop in place, or walk to the pole and climb or slide it.
  let xTarget = p.home, moveLift: number | null = null;
  if (p.move) {
    const M = p.move, mt = now - M.t0;
    if (M.kind === "hop") {
      const e = clamp(mt / M.dur, 0, 1);
      p.yo = M.y0 * (1 - Pose.easeInOut(e));
      moveLift = -(g.narrow ? 16 : 26) * Pose.hopLift(e);
      if (e >= 1) { p.move = null; p.yo = 0; moveLift = 0; land(eng, p, now, M.hard, M.cross); }
    } else if (mt < 0) {
      p.yo = M.y0;
    } else if (mt < REACH) {
      p.yo = M.y0; xTarget = poleDx(g, p);
      if (p.act.kind !== "grab") setAct(p, "grab", REACH, now);
    } else if (mt < REACH + M.dur) {
      const tt = (mt - REACH) / 1000, prog = M.kind === "climb" ? Pose.climbProgress(tt, M.dur / 1000) : Pose.easeIn((mt - REACH) / M.dur);
      p.yo = M.y0 * (1 - prog); xTarget = poleDx(g, p); p.dx = xTarget;
      if (p.act.kind !== M.kind) setAct(p, M.kind, M.dur, now - (mt - REACH));
    } else {
      p.yo = 0; p.move = null; xTarget = poleDx(g, p);
      land(eng, p, now, M.hard, M.cross);
    }
  }
  if (!p.move && !p.thinking && now - p.act.t0 >= p.act.dur) finish(eng, p, now);

  const A = p.act.kind, t = Math.max(0, (now - p.act.t0) / 1000), u = p.act.dur > 0 && p.act.dur < Infinity ? clamp((now - p.act.t0) / p.act.dur, 0, 1) : 0;
  // Pointer wave: an idle, awake pet waves once when the pointer comes near (8 s cooldown).
  const ptr = eng.pointer && now - eng.pointer.t < 2600 ? eng.pointer : null;
  if (A === "stand" && !busy(p) && ptr && now - p.waveAt > 8000 && Math.hypot(ptr.x - petX(g, p), ptr.y - (petFeet(g, p) - g.bh * 0.5)) < 90) {
    setAct(p, "wave", 1700, now); p.waveAt = now;
  }

  // Pose for the action.
  let q: RunPose, lift = 0, rock = 0, idle = 1, face: 1 | -1 = p.face, gazeOK = false, faceFree = false;
  switch (A) {
    case "walk": q = Pose.walk(p.phase, u, p.mood); idle = 0; xTarget = Pose.walkDx(u, p.act.dir) * (g.narrow ? 6 : 14) * k; face = Pose.walkFace(u, p.act.dir); p.phase = (p.phase + dt * 1.5) % 1; gazeOK = true; break;
    case "visit": { // 0-40%: walk to the plank's edge; then wave at the neighbour (gaze on its head via p.look)
      const w = clamp(u / 0.4, 0, 1);
      face = p.act.dir; xTarget = p.act.dir * edgeDx(g) * Pose.easeInOut(w); gazeOK = true;
      if (w < 1) { q = Pose.walk(p.phase, w, p.mood); idle = 0; p.phase = (p.phase + dt * 1.5) % 1; } else q = Pose.wave(t - (0.4 * p.act.dur) / 1000);
      break;
    }
    case "back": q = Pose.walk(p.phase, u, p.mood); idle = 0; face = p.act.dir; xTarget = p.home * (1 - Pose.easeInOut(u)); p.phase = (p.phase + dt * 1.5) % 1; gazeOK = true; break;
    case "wave": q = Pose.wave(t); gazeOK = faceFree = true; break;
    case "hop": q = Pose.hop(u); idle = 0; lift = -(g.narrow ? 12 : 18) * Pose.hopLift(u); gazeOK = faceFree = true; break;
    case "cheer": q = Pose.cheer(t); idle = 0; lift = -(g.narrow ? 12 : 20) * Pose.cheerLift(t); break;
    case "think": q = Pose.think(t); idle = 0.5; break;
    case "lookaround": q = Pose.lookaround(u); face = Pose.lookaroundFace(u); gazeOK = true; break;
    case "lookprop": q = Pose.lookprop(); face = PROP_DX[p.prop] < 0 ? -1 : 1; break;
    case "header": q = Pose.header(t); lift = Pose.headerNod(t) ? -3 * k : 0; break;
    case "rock": q = Pose.sit(t, 16, true); rock = Pose.rockDeg(t); idle = 0.5; break;
    case "lounge": q = Pose.sit(t, 8, true, true); idle = 0.5; break;
    case "sleep": q = Pose.sleep(); idle = 0.6; break;
    case "grab": q = Pose.grab(); idle = 0; face = 1; break;
    case "climb": q = Pose.climb(t); idle = 0; face = 1; break;
    case "slide": q = Pose.slide(t); idle = 0; face = 1; break;
    case "land": q = Pose.land(u, !!p.act.hard); idle = 0; break;
    case "shake": q = Pose.shake(t, u); idle = 0; break;
    case "sigh": q = Pose.sigh(u); break;
    case "catch": q = Pose.catchBall(u); idle = 0; break;
    case "toss": q = Pose.tossHead(u); idle = 0; break;
    default: q = Pose.stand(); gazeOK = faceFree = true;
  }
  setSleeping(p, A === "sleep");
  if (idle) q = Pose.withIdle(q, now, p.off, idle);

  // Gaze: the ball in flight, a pet that jumps nearby (or the biggest mover after a call), the pointer, else wander.
  if (p.look && now > p.look.until) p.look = null;
  if (gazeOK && !busy(p)) {
    const B = eng.ball, me = headOf(g, p);
    let tgt: { x: number; y: number } | null = null;
    if (B && (B.mode === "out" || B.mode === "back" || B.mode === "held") && Math.abs(B.owner.i - p.i) <= 2) tgt = ballPoint(eng, B);
    else if (p.look) tgt = headOf(g, p.look.pet);
    else if (ptr && Math.hypot(ptr.x - me.x, ptr.y - me.y) < 260) tgt = ptr;
    if (tgt) {
      const dx = tgt.x - me.x, dy = tgt.y - me.y;
      if (faceFree && Math.abs(dx) > 6) face = dx >= 0 ? 1 : -1;
      q.tilt = clamp(dy / 9, -12, 9);
      q.gx = clamp((face * dx) / 40, -2.2, 2.2); q.gy = clamp(dy / 60, -1.6, 1.6);
    } else {
      if (now > p.sacc.until) p.sacc = { gx: (p.rng() * 2 - 1) * 1.6, gy: (p.rng() * 2 - 1) * 1, until: now + 2000 + p.rng() * 2000 };
      q.gx = p.sacc.gx; q.gy = p.sacc.gy;
    }
  }
  // Call moves, walks and the ball always turn; everything else (gaze, look-around, prop) waits its turn (see turn()).
  turn(eng, p, face, now, A === "grab" || A === "climb" || A === "slide" || A === "walk" || A === "visit" || A === "back" || A === "catch" || A === "toss");
  if (q.blink === 1 && ((now / 1000 + p.blinkOff) % p.blinkEvery) < 0.12) q.blink = 0.1;
  // The swap happens under a tiny hop and a blink, so it reads as a quick hop round, not a flipped card.
  const sinceTurn = now - p.turnAt;
  if (sinceTurn < TURN_HOP && moveLift === null && !seated(p)) { lift -= (g.narrow ? 3 : 5) * k * Math.sin((Math.PI * sinceTurn) / TURN_HOP); q.blink = Math.min(q.blink, 0.1); }

  if (!p.move || now - p.move.t0 < REACH) p.dx += (xTarget - p.dx) * Math.min(1, dt * 9);
  p.lift = moveLift ?? lift;
  p.rock = rock;
  // Calm actions write joints at 30 Hz; anything fast (hops, climbs, landings) every frame.
  const calm = idle > 0 && A !== "hop" && A !== "cheer";
  if (!calm || !(eng.frame & 1)) writePose(p, q);
  placeWrap(p);
  if (p.rocker) {
    const w = `rotate(${rock.toFixed(2)} 0 0)`;
    if (w !== p.rockW) { p.rockW = w; p.rocker.setAttribute("transform", w); }
  }
  // Dust: each puff is a unit circle, one transform plus opacity.
  p.puffs.forEach((pf, j) => {
    const el = p.joints[`puff${j}`];
    if (!el || !pf) return;
    const age = (now - pf.t0) / 520;
    if (age >= 1) { p.puffs[j] = null; el.setAttribute("opacity", "0"); return; }
    if (age < 0) return;
    el.setAttribute("transform", `translate(${(pf.x + pf.dx * age).toFixed(2)} ${(92 - 3 * age).toFixed(2)}) scale(${(2.2 + 3 * age).toFixed(2)})`);
    el.setAttribute("opacity", (0.55 * (1 - age)).toFixed(2));
  });
}

/** The ball's point in stage px (its bottom centre). */
function ballPoint(eng: Engine, B: Ball) {
  const g = eng.geo!;
  return { x: colCx(g, B.owner.i) + PROP_DX.ball * g.k + B.x, y: ledgeY(g, B.owner.ret) + B.owner.ledgeOff + B.y };
}
/** Where the ball sits on a pet's head, relative to the ball's rest spot. */
function headSpot(g: Geo, B: Ball, p: Pet) {
  return { x: petX(g, p) + (p.face >= 0 ? 6 : -6) * g.k - (colCx(g, B.owner.i) + PROP_DX.ball * g.k), y: petFeet(g, p) - g.bh * 0.86 - ledgeY(g, B.owner.ret) };
}

function stepBall(eng: Engine, now: number, dt: number) {
  const B = eng.ball, g = eng.geo;
  if (!B || !g) return;
  const o = B.owner, k = g.k, f = dt * 60;
  let spin = B.x * 3;
  const fly = (to: { x: number; y: number }, e: number) => {
    const apexAbs = Math.max(g.beam + 12 + 18 * k, Math.min(B.ay, to.y) + ledgeY(g, o.ret) - 40 * k) - ledgeY(g, o.ret);
    const H = Math.max(0, (B.ay + to.y) / 2 - apexAbs);
    B.x = lerp(B.ax, to.x, Pose.easeInOut(e));
    B.y = lerp(B.ay, to.y, e) - H * 4 * e * (1 - e);
    spin = e * 540;
  };
  if (B.mode === "rest") {
    if (o.act.kind === "header" && !o.thinking) {
      // Keepy-uppy: the ball pops onto the head three times and back to the ledge.
      const t = (now - o.act.t0) / 1000, c = (t * 1.9) % 1, n = Math.floor(t * 1.9);
      const hx = pdx(g, o) + o.dx - PROP_DX.ball * k + 6 * k, hh = g.bh * 0.86 - o.lift;
      if (t < 0 || n > 3) { B.vy += 0.35 * f; B.y = Math.min(0, B.y + B.vy * f); if (B.y === 0) B.vy = B.vy > 1.5 ? -B.vy * 0.45 : 0; B.x += (0 - B.x) * Math.min(1, 0.08 * f); }
      else if (n === 0) { B.x = hx * Pose.easeInOut(c); B.y = -hh * Math.sin(Math.PI * c * 0.5) - 30 * k * Math.sin(Math.PI * c); }
      else if (n <= 2) { B.x = hx; B.y = -hh - 34 * k * Math.sin(Math.PI * c); }
      else { B.x = hx * (1 - Pose.easeInOut(c)); B.y = -hh * Math.cos(Math.PI * c * 0.5) - 20 * k * Math.sin(Math.PI * c); }
    } else {
      B.vy += 0.35 * f; B.y = Math.min(0, B.y + B.vy * f);
      if (B.y === 0) B.vy = B.vy > 1.5 ? -B.vy * 0.45 : 0;
      B.x += (0 - B.x) * Math.min(1, 0.08 * f);
    }
    // Pass it to an awake, idle neighbour now and then; with nobody to play with, the owner keeps doing headers.
    const atHome = (x: Pet) => x.home === 0 && x.act.kind !== "visit" && x.act.kind !== "back";
    if (now > B.next && B.y === 0 && !busy(o) && !seated(o) && atHome(o) && o.act.kind !== "header") {
      B.next = now + 7000 + o.rng() * 4000;
      // The throw and the throw back turn both pets (forced), so pick only a neighbour whose turns keep the turn gap.
      const turnsOK = (x: Pet, to: Pet) => x.face === (to.i > x.i ? 1 : -1) || now - x.turnAt >= TURN_GAP;
      const nbs = [...eng.pets.values()].filter(x => Math.abs(x.i - o.i) === 1 && !busy(x) && !seated(x) && atHome(x) && turnsOK(o, x) && turnsOK(x, o));
      if (nbs.length) {
        B.to = nbs[Math.floor(o.rng() * nbs.length)];
        B.mode = "toss"; B.t0 = now;
        setAct(o, "toss", 700, now);
        turn(eng, o, B.to.i > o.i ? 1 : -1, now, true);
        eng.eventAt = Math.max(eng.eventAt, now + 4500); // one shared event at a time
        const sp = headSpot(g, B, o); B.x = sp.x; B.y = sp.y; // up onto its head for the throw
      }
    }
  } else if (B.mode === "toss" || B.mode === "toss2") {
    const thrower = B.mode === "toss" ? o : B.to!;
    const sp = headSpot(g, B, thrower); B.x = sp.x; B.y = sp.y;
    if (now - B.t0 >= 700 * Pose.TOSS_AT) {
      B.ax = B.x; B.ay = B.y; B.t0 = now;
      if (B.mode === "toss") { B.mode = "out"; setAct(B.to!, "catch", 1500, now); }
      else B.mode = "back";
    }
  } else if (B.mode === "out") {
    const e = clamp((now - B.t0) / 900, 0, 1);
    fly(headSpot(g, B, B.to!), e);
    if (e >= 1) { B.mode = "held"; B.t0 = now; }
  } else if (B.mode === "held") {
    const sp = headSpot(g, B, B.to!); B.x = sp.x; B.y = sp.y;
    if (now - B.t0 >= 600) { B.mode = "toss2"; B.t0 = now; setAct(B.to!, "toss", 700, now); turn(eng, B.to!, o.i > B.to!.i ? 1 : -1, now, true); }
  } else if (B.mode === "back") {
    const e = clamp((now - B.t0) / 900, 0, 1);
    fly({ x: 0, y: 0 }, e);
    if (e >= 1) { B.mode = "rest"; B.x = 0; B.y = 0; B.vy = -3; B.to = null; }
  }
  writeBall(B, spin);
}

function frame(eng: Engine, now: number, dt: number) {
  if (!eng.geo) return;
  eng.frame++;
  if (!eng.scripted) script(eng, now);
  if (!eng.eventAt) eng.eventAt = now + 3500;
  else if (now >= eng.eventAt) { eng.eventAt = now + 6000 + eng.rng() * 4000; visit(eng, now); }
  if (eng.bigPending) {
    // After a call resolves every other pet looks at the biggest mover for 1.6 s.
    eng.bigPending = false;
    let big: Pet | null = null;
    eng.pets.forEach(p => { if (!big || Math.abs(p.lastMove) > Math.abs(big.lastMove)) big = p; });
    const b = big as Pet | null;
    if (b) eng.pets.forEach(p => { if (p !== b) p.look = { pet: b, until: now + 1600 }; });
  }
  eng.pets.forEach(p => stepPet(eng, p, now, dt));
  stepBall(eng, now, dt);
}

/* ------------------------------------------------------------------ React */

type Mode = "example" | "live";
interface ColProps {
  row: PlaygroundRow; i: number; rank: number; prop: PropKind; traits: DnaTraits; engRef: EngineRef; mode: Mode; motionOK: boolean;
  fit: { text: string; px: number } | null; ballOwner: boolean;
}

/** One bot's pole, stem, ghost, ledge (sign, bracket, prop), pet and sleep z's. Inside the aria-hidden stage. */
const Column = memo(function Column({ row, i, rank, prop, traits, engRef, mode, motionOK, fit, ballOwner }: ColProps) {
  const id = row.id;
  const col = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null);
  const ledge = useRef<HTMLDivElement>(null), stem = useRef<HTMLElement>(null), ghost = useRef<HTMLElement>(null), flash = useRef<HTMLElement>(null);
  const spark = useRef<HTMLElement>(null), propHost = useRef<HTMLSpanElement>(null), ball = useRef<HTMLDivElement>(null), ballSh = useRef<HTMLElement>(null);
  const asleep = restsAsleep(row.ret, row.mood) && !row.thinking;
  // data-sleep is React's only on the first render (SSR); after that the engine owns it (setSleeping).
  const [sleep0] = useState(asleep);
  // Our own SVG string (runner-art.ts): traits and palette only, never the name. Memoised object so the countdown's
  // re-render every second never rebuilds the SVG under the frame loop.
  const html = useMemo(() => runnerSvg(traits, runnerUid(id, 0), row.mood, Pose.restPose(asleep)), [traits, id, row.mood, asleep]);
  const inner = useMemo(() => ({ __html: html }), [html]);
  const propHtml = useMemo(() => ({ __html: propSvg(prop, traits.pal) }), [prop, traits]);
  const ballHtml = useMemo(() => ({ __html: BALL_SVG }), []);

  // Register the pet and its joints whenever the markup is written (a mood change rewrites the face).
  useLayoutEffect(() => {
    const eng = engOf(engRef);
    const p = eng.pets.get(id) ?? newPet(id, i, prop, row.ret, row.mood, row.thinking);
    eng.pets.set(id, p);
    p.i = i; p.prop = prop;
    p.wrap = wrap.current; p.col = col.current; p.ledge = ledge.current; p.stem = stem.current; p.ghost = ghost.current; p.flash = flash.current; p.spark = spark.current;
    p.notch = col.current?.closest(`.${styles.stage}`)?.querySelector(`[data-notch="${i}"]`) as HTMLElement | null ?? null;
    p.rocker = propHost.current?.querySelector('[data-p="rocker"]') ?? null;
    p.burst = propHost.current?.querySelector('[data-p="burst"]') ?? null;
    p.joints = {}; p.written = {};
    host.current?.querySelectorAll("[data-j]").forEach(el => { p.joints[el.getAttribute("data-j") ?? ""] = el; });
    // New markup is baked in the rest pose: put the live pose back before paint (the loop may skip this frame's write).
    if (p.last) writePose(p, p.last);
    if (ballOwner) {
      if (!eng.ball) eng.ball = { el: null, shadow: null, owner: p, mode: "rest", x: 0, y: 0, vy: 0, t0: 0, next: 0, to: null, ax: 0, ay: 0, z: "", w: "" };
      eng.ball.el = ball.current; eng.ball.shadow = ballSh.current; eng.ball.owner = p;
      if (!eng.ball.next) eng.ball.next = performance.now() + 5000 + p.rng() * 3000;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the row fields are read on first registration only; the effect below follows them
  }, [html, engRef, id, i, prop, ballOwner]);
  useLayoutEffect(() => () => { engOf(engRef).pets.delete(id); }, [engRef, id]);

  // A call: thinking starts, or the return changed (FLIP before paint).
  useLayoutEffect(() => {
    const eng = engOf(engRef), p = eng.pets.get(id);
    if (!p) return;
    const now = performance.now(), prev = p.ret, wasThinking = p.thinking;
    p.mood = row.mood;
    p.thinking = row.thinking;
    if (row.thinking && !wasThinking) { p.prevRet = p.ret; if (eng.running) startThink(eng, p, now); else settle(p, !motionOK); }
    if (row.ret !== prev || (wasThinking && !row.thinking)) { p.ret = row.ret; resolve(eng, p, prev, now, mode === "example"); }
  }, [row.ret, row.thinking, row.mood, engRef, id, mode, motionOK]);

  const r = row.ret, rc = clamp(r, -15, 15), off = offScale(r), up = r >= 0;
  const vars = { "--r": rc.toFixed(2), "--ra": Math.abs(rc).toFixed(2) } as CSSProperties;
  const [vx, vy, vw, vh] = PROP_VB[prop];
  const propVars = { "--vx": vx, "--vy": vy + (prop === "beanbag" ? 2 : 0), "--vw": vw, "--vh": vh, "--dx": PROP_DX[prop] } as CSSProperties;
  const [bx, by, bw, bh] = PROP_VB.ball;
  const ballVars = { "--vx": bx, "--vy": by, "--vw": bw, "--vh": bh, "--dx": PROP_DX.ball } as CSSProperties;
  // Lower on screen draws in front (pets overlap their neighbours on a phone).
  const z = 100 + Math.round((15 - rc) * 10);
  return (
    <div ref={col} className={styles.col} style={vars} data-prop={prop} data-sleep={sleep0 ? "1" : "0"} data-off={off ?? undefined}>
      <span className={styles.swag} aria-hidden="true"><svg viewBox="0 0 100 20" preserveAspectRatio="none" focusable="false"><path d="M0 1Q50 37 100 1" vectorEffect="non-scaling-stroke" /></svg><i className={i % 3 === 1 ? styles.bulbLit : styles.bulb} style={{ animationDelay: `${-i * 1.7}s` }} /></span>
      <i className={styles.pole} />
      <svg className={styles.knobs} focusable="false">{Array.from({ length: 13 }, (_, j) => <circle key={j} cx="4" cy={`${((j * 2.5) / 30) * 100}%`} r={j % 2 ? 1.5 : 2.4} className={j % 2 ? styles.knobS : styles.knobL} />)}</svg>
      <i ref={stem} className={styles.stem} data-dir={up ? "up" : "down"} />
      {mode === "example" && <i ref={ghost} className={styles.ghost} />}
      <i ref={spark} className={styles.spark} />
      <div ref={ledge} className={styles.ledge}>
        <i className={styles.plankShadow} />
        <i className={styles.bracket}><b /></i>
        {prop === "ball" ? <i ref={ballSh} className={styles.ballShadow} /> : <span ref={propHost} className={`${styles.prop} ${styles[`p_${prop}`] ?? ""}`} style={propVars} dangerouslySetInnerHTML={propHtml} />}
        <div className={styles.sign} data-you={row.you ? "1" : undefined}>
          <span className={styles.signRow}><span className={up ? styles.up : styles.down}>{signText(r)}</span><span className={styles.rk}>{rank}</span></span>
          <span className={styles.signName}>{row.name}</span>
          {off && <span className={styles.signOff}>{off === "up" ? "beyond +15%" : "beyond −15%"}</span>}
          <span className={`${styles.signPhone} ${up ? styles.up : styles.down}`} style={fit ? { fontSize: `${fit.px}px` } : undefined}>{fit ? fit.text : `${signText(r)}${off === "up" ? "▲" : off === "down" ? "▼" : ""}`}</span>
        </div>
        <i ref={flash} className={styles.flash} />
        {off && <i className={styles.chev} data-dir={off} />}
      </div>
      {ballOwner && <div ref={ball} className={`${styles.prop} ${styles.ball}`} style={ballVars} dangerouslySetInnerHTML={ballHtml} />}
      <div ref={wrap} className={styles.pet} style={{ zIndex: z }} onPointerDown={e => { e.preventDefault(); const eng = engOf(engRef), p = eng.pets.get(id); if (p) poke(eng, p); }}>
        <div ref={host} className={styles.petBox} dangerouslySetInnerHTML={inner} />
        {row.crown && <svg className={styles.stageCrown} viewBox="0 0 16 12" focusable="false" aria-hidden="true"><circle cx="8" cy="6" r="3.5" /></svg>}
      </div>
      <span className={styles.zz}>z</span><span className={styles.zz}>z</span>
    </div>
  );
});

/** One ranked row: avatar (the same pet, head only), name, tag, figures, and the call line for screen readers. */
const RankRow = memo(function RankRow({ row, index, traits, motionOK, example }: { row: PlaygroundRow; index: number; traits: DnaTraits; motionOK: boolean; example: boolean }) {
  const av = useMemo(() => ({ __html: runnerSvg(traits, runnerUid(row.id, 1), "smile", STAND).replace('viewBox="0 -3 96 99"', 'viewBox="20 -2 60 60"') }), [traits, row.id]);
  const up = row.ret >= 0, abs = Math.abs(row.ret).toFixed(2);
  // The last reason stays after the stage bubble clears: on phone the line is in the list flow, and a line that
  // came and went shifted the list twice per call (CLS). Example mode reserves it from the start, one line tall.
  const [last, setLast] = useState<{ text: string; move: number | null } | null>(null);
  if (row.bubble && (row.bubble !== last?.text || row.move !== last.move)) setLast({ text: row.bubble, move: row.move });
  const said = row.bubble ? { text: row.bubble, move: row.move } : last;
  return (
    // layoutDependency: measure only when the rank changes, not on every countdown re-render.
    <motion.li layout={motionOK ? "position" : false} layoutDependency={index} transition={{ duration: DUR.slow, ease: [...EASE_OUT] as [number, number, number, number] }}
      className={`${styles.row} ${row.you ? styles.you : ""}`}>
      <span className={styles.n} aria-hidden="true">{index + 1}</span>
      <span className={styles.av} aria-hidden="true" dangerouslySetInnerHTML={av} />
      <span className={styles.who}>
        <b><span className={styles.nm}>{row.name}</span>{row.crown && <span className="crown" role="img" aria-label="Top human-raised bot">{CROWN}</span>}</b>
        <span className={styles.meta}>{row.isHouse ? <span className={styles.tag}>HOUSE</span> : row.you ? <span className={`${styles.tag} ${styles.tagYou}`}>YOURS</span> : row.owner ? short(row.owner) : null}</span>
      </span>
      <span className={styles.fig}>
        <span className={`${styles.ret} ${up ? styles.up : styles.down}`} aria-hidden="true">{signText(row.ret)}</span>
        <span className={styles.usd} aria-hidden="true">{usdAt(row.ret)}</span>
        <span className={styles.sr}>{`${up ? "up" : "down"} ${abs} percent, ${usdAt(row.ret)}`}</span>
      </span>
      {row.thinking ? <span className={styles.said}><span aria-hidden="true">Thinking…</span><span className={styles.sr}>thinking</span></span>
        : said ? <span className={styles.said}>{`“${said.text}”`}{said.move !== null && <span className={styles.sr}>{` ${ptsText(said.move).replace("pts", "points")}`}</span>}</span>
        : example ? <span className={`${styles.said} ${styles.wait}`} aria-hidden="true">No call yet</span> : null}
    </motion.li>
  );
});

const AXIS: [number, string][] = [[15, "+15%"], [10, "+10%"], [5, "+5%"], [0, "$100k"], [-5, "−5%"], [-10, "−10%"], [-15, "−15%"]];

export function Playground({ rows, mode, announce = "", summary = "", foot }: { rows: PlaygroundRow[]; mode: Mode; announce?: string; summary?: string; foot?: ReactNode }) {
  const motionOK = useMotionOK();
  const engRef = useRef<Engine | null>(null);
  const stage = useRef<HTMLDivElement>(null), plot = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/[^\w-]/g, "");
  const ranked = useMemo(() => rankRows(rows), [rows]);
  // Columns keep their first-load rank order: on a call pets climb or slide in their own column and pass each other.
  const [order] = useState(() => rankRows(rows).map(r => r.id));
  const cols = useMemo(() => {
    const byId = new Map(rows.map(r => [r.id, r]));
    const known = order.filter(id => byId.has(id)).map(id => byId.get(id)!);
    return [...known, ...rows.filter(r => !order.includes(r.id))];
  }, [rows, order]);
  const n = Math.max(1, cols.length);
  const idKey = cols.map(c => c.id).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the id list, not the row objects
  const props = useMemo(() => assignProps(cols.map(c => c.id)), [idKey]);
  const traitKey = cols.map(c => `${c.id}:${c.dnaSeed ?? ""}:${c.name}:${c.personaText ?? ""}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the identity fields only
  const traits = useMemo(() => new Map(cols.map(c => [c.id, traitsForBot(c)])), [traitKey]);
  const rankOf = new Map(ranked.map((r, i) => [r.id, i + 1]));
  const [geo, setGeo] = useState<Geo | null>(null);
  const leaderId = ranked[0]?.id ?? null, humanId = rows.find(r => r.crown)?.id ?? null;
  useLayoutEffect(() => {
    const eng = engOf(engRef);
    eng.motionOK = motionOK; eng.leaderId = leaderId; eng.humanId = humanId;
  }, [motionOK, leaderId, humanId]);

  // Measure once on mount and on resize: never inside the frame loop.
  useLayoutEffect(() => {
    const s = stage.current, pl = plot.current, gr = grid.current, eng = engOf(engRef);
    if (!s || !pl || !gr) return;
    const measure = () => {
      const pet = (s.querySelector(`.${styles.pet}`) as HTMLElement | null)?.offsetWidth || GEO.wide.pet;
      const narrow = pet < 100, G = narrow ? GEO.narrow : GEO.wide;
      const g: Geo = { W: s.clientWidth, H: s.clientHeight, plotTop: pl.offsetTop, plotH: pl.clientHeight, axis: gr.offsetLeft, colW: gr.clientWidth / n, pet, bh: boxH(pet), k: pet / 112, narrow, n, beam: G.beam };
      eng.geo = g;
      setGeo(prev => (prev && prev.W === g.W && prev.H === g.H && prev.pet === g.pet && prev.n === g.n ? prev : g));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(s);
    return () => ro.disconnect();
  }, [n]);

  // The single frame loop: on screen, visible tab, motion allowed. Off screen it stops and the CSS keyframes pause.
  useEffect(() => {
    const s = stage.current, eng = engOf(engRef);
    if (!motionOK) { eng.running = false; eng.pets.forEach(p => settle(p, true)); settleBall(eng); return; }
    let raf = 0, last = 0, visible = true;
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); // the first rAF stamp can predate performance.now()
      last = now;
      frame(eng, now, dt);
      raf = requestAnimationFrame(tick);
    };
    const sync = () => {
      const on = loopEnabled({ motionOK, visible, hidden: document.hidden });
      if (on && !eng.running) { eng.running = true; last = performance.now(); raf = requestAnimationFrame(tick); s?.removeAttribute("data-paused"); }
      if (!on && eng.running) {
        eng.running = false; cancelAnimationFrame(raf); s?.setAttribute("data-paused", "");
        eng.pets.forEach(p => { if (p.move || p.ledgeTw) settle(p, false); }); // never leave a ledge half-way
      }
    };
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; sync(); }, { threshold: 0.05 });
    if (s && io) io.observe(s);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => { eng.running = false; cancelAnimationFrame(raf); io?.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [motionOK]);

  // Bubbles: measured once per text change, then placed left to right so none overlaps another, a sign or the crown.
  const bubbleEls = useRef(new Map<string, HTMLDivElement>());
  const [placed, setPlaced] = useState<Record<string, BubbleAt | null>>({});
  const bubbleSig = geo ? cols.map(c => (c.thinking ? `${c.id}:…` : c.bubble ? `${c.id}:${c.bubble}` : "")).join("|") + `@${geo.W}x${geo.pet}` : "";
  useLayoutEffect(() => {
    const eng = engOf(engRef), g = eng.geo;
    if (!g || !bubbleSig) return;
    const G = g.narrow ? GEO.narrow : GEO.wide, pw = plankW(g.colW, g.narrow, g.n);
    const headTop = (c: PlaygroundRow) => {
      const p = eng.pets.get(c.id);
      return Math.min(ledgeY(g, p?.prevRet ?? c.ret), ledgeY(g, c.ret)) - g.bh * 0.92 - G.hop;
    };
    const signs: Rect[] = cols.map((c, i) => ({ x: colCx(g, i) - pw / 2, y: ledgeY(g, c.ret), w: pw, h: offScale(c.ret) ? G.signOffH : G.signH }));
    const apex: Rect[] = cols.map((c, i) => ({ x: colCx(g, i) - 0.3 * g.pet, y: headTop(c), w: 0.6 * g.pet, h: 0.35 * g.bh }));
    const ci = cols.findIndex(c => c.crown);
    const crown: Rect[] = ci < 0 ? [] : [{ x: colCx(g, ci) - 8 * g.k, y: ledgeY(g, cols[ci].ret) - g.bh * 0.97 - 6 - 12 * g.k, w: 16 * g.k, h: 12 * g.k }];
    const out: Record<string, BubbleAt | null> = {}, done: Rect[] = [];
    cols.forEach((c, i) => {
      if (!c.thinking && !c.bubble) return;
      const el = bubbleEls.current.get(`${c.id}-${c.thinking ? "dots" : g.narrow ? "chip" : "text"}`);
      if (!el) return;
      const w = el.offsetWidth, h = el.offsetHeight;
      const at = placeBubble(i, {
        colL: g.axis + g.colW * i, colW: g.colW, cx: colCx(g, i), headTop: headTop(c), signRect: signs[i], stageW: g.W, stageH: g.H,
        w, h, narrow: g.narrow, placed: done, obstacles: [...signs, ...crown, ...apex],
      });
      out[c.id] = at;
      if (at) done.push({ x: at.x, y: at.y, w, h });
    });
    setPlaced(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bubbleSig covers the texts and the geometry
  }, [bubbleSig]);

  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return; // gaze follows a fine pointer only
    const b = e.currentTarget.getBoundingClientRect();
    engOf(engRef).pointer = { x: e.clientX - b.left, y: e.clientY - b.top, t: performance.now() };
  };
  const fits = useMemo(() => {
    if (!geo || !geo.narrow) return null;
    const pw = plankW(geo.colW, true, geo.n), rk = new Map(ranked.map((r, i) => [r.id, i + 1]));
    return new Map(cols.map(c => [c.id, signFit(pw, c.ret, rk.get(c.id) ?? 0)]));
  }, [geo, cols, ranked]);
  const ballOwnerId = cols.find(c => props[c.id] === "ball")?.id ?? null;
  const example = mode === "example";

  return (
    <div className={styles.board} data-n={n}>
      <div className={styles.side}>
        <p className={styles.key}>
          <b>Higher ledge = more up</b> since the $100,000 season start. One scale for every bot, −15% to +15%; beyond it a ledge waits at the edge and says so.
          <span className={styles.stageTag}>{example ? "Example: moves simulated" : "Current return only, no history yet"}</span>
        </p>
        <ol className={styles.list} role="list" aria-label="Season return by bot, ranked">
          {ranked.map((r, i) => <RankRow key={r.id} row={r} index={i} traits={traits.get(r.id)!} motionOK={motionOK} example={example} />)}
        </ol>
        <p className={styles.note}>{example ? summary || "Example bots. Moves are simulated until the app is live." : "Each ledge is the bot's current return. No history is drawn."}</p>
      </div>
      <div className={styles.stage} ref={stage} aria-hidden="true" onPointerMove={onMove} onPointerLeave={() => { engOf(engRef).pointer = null; }}>
        <div className={styles.pit}>
          <svg className={styles.sand} focusable="false"><defs><pattern id={`${uid}sand`} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".8" fill="#24252A" /><circle cx="5" cy="4.8" r=".6" fill="#1E1F24" /></pattern></defs><rect width="100%" height="100%" fill={`url(#${uid}sand)`} /></svg>
          <svg className={styles.mounds} viewBox="0 0 400 40" preserveAspectRatio="none" focusable="false"><path d="M0 40V20Q25 8 60 14T140 11T220 16T300 9T400 14V40Z" /><path className={styles.crest} d="M0 20Q25 8 60 14T140 11T220 16T300 9T400 14" vectorEffect="non-scaling-stroke" /></svg>
          <span className={styles.bucket} dangerouslySetInnerHTML={{ __html: BUCKET_SVG }} />
          <span className={styles.tunnel} dangerouslySetInnerHTML={{ __html: TUNNEL_SVG }} />
          <span className={styles.castle} dangerouslySetInnerHTML={{ __html: CASTLE_SVG }} />
          <span className={styles.rake} dangerouslySetInnerHTML={{ __html: RAKE_SVG }} />
        </div>
        <i className={styles.legL} /><i className={styles.legR} />
        <div className={styles.beam}><svg className={styles.rungs} focusable="false"><defs><pattern id={`${uid}rung`} width="24" height="7" patternUnits="userSpaceOnUse"><rect x="11" width="2" height="7" rx="1" fill="#323338" /></pattern></defs><rect width="100%" height="100%" fill={`url(#${uid}rung)`} /></svg></div>
        <div className={styles.plot} ref={plot}>
          <svg className={styles.dome} viewBox="0 0 1000 1000" preserveAspectRatio="none" focusable="false">
            <path d="M140 1000A360 1000 0 0 1 860 1000M276.8 1000A223.2 1000 0 0 1 723.2 1000M410 1000A90 1000 0 0 1 590 1000M170 580Q500 680 830 580M255 260Q500 360 745 260" vectorEffect="non-scaling-stroke" />
          </svg>
          {[10, 5, -5, -10].map(gl => <i key={gl} className={styles.gridLine} style={{ top: `${yPct(gl)}%` }} />)}
          {[15, -15].map(gl => <i key={gl} className={styles.gridDot} style={{ top: `${yPct(gl)}%` }} />)}
          <i className={styles.rail} />
          <span className={styles.downCap}>Below start: down this season</span>
          <div className={styles.axis}>
            <svg className={styles.ticks} focusable="false">{Array.from({ length: 31 }, (_, j) => <line key={j} x1={j % 5 ? 6 : 2} x2="10" y1={`${(j / 30) * 100}%`} y2={`${(j / 30) * 100}%`} className={j % 5 ? styles.tickS : styles.tickL} />)}</svg>
            {AXIS.map(([v, t]) => <span key={v} className={v === 0 ? styles.labStart : styles.lab} style={{ top: `${yPct(v)}%` }}>{t}{v === 0 && <small>start</small>}</span>)}
            {cols.map((c, i) => <i key={c.id} data-notch={i} className={styles.notch} style={{ "--r": clamp(c.ret, -15, 15).toFixed(2), background: traits.get(c.id)!.pal[0] } as CSSProperties} />)}
          </div>
          <div className={styles.cols} ref={grid} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {cols.map((c, i) => <Column key={c.id} row={c} i={i} rank={rankOf.get(c.id) ?? i + 1} prop={props[c.id]} traits={traits.get(c.id)!} engRef={engRef} mode={mode} motionOK={motionOK} fit={fits?.get(c.id) ?? null} ballOwner={c.id === ballOwnerId} />)}
          </div>
        </div>
        <svg className={styles.front} viewBox="0 0 400 10" preserveAspectRatio="none" focusable="false"><path d="M0 10V7Q14 3 28 7T56 6T84 8T112 5T140 7T168 6T196 8T224 5T252 7T280 6T308 8T336 5T364 7T400 6V10Z" /></svg>
        <div className={styles.overlay}>
          <AnimatePresence>
            {geo && cols.map(c => {
              if (!c.thinking && !c.bubble) return null;
              const at = placed[c.id], kind = c.thinking ? "dots" : geo.narrow ? "chip" : "text";
              const dir = c.move === null ? "flat" : c.move > FLAT ? "up" : c.move < -FLAT ? "down" : "flat";
              return (
                <motion.div key={`${c.id}-${kind}`} exit={{ opacity: 0, transition: { duration: 0.2 } }}
                  ref={(el: HTMLDivElement | null) => { if (el) bubbleEls.current.set(`${c.id}-${kind}`, el); else bubbleEls.current.delete(`${c.id}-${kind}`); }}
                  className={`${styles.bubble} ${styles[kind]} ${at?.below ? styles.below : ""}`} data-dir={dir}
                  style={{ left: at ? at.x : 0, top: at ? at.y : 0, visibility: at ? "visible" : "hidden", width: kind === "text" ? Math.min(geo.colW - 10, 168) : undefined, "--tail": at ? `${Math.round(at.tail)}px` : "50%" } as CSSProperties}>
                  {kind === "dots" ? <><i /><i /><i /></>
                    : kind === "chip" ? (c.move !== null ? ptsText(c.move) : "")
                    : <><span className={styles.reason}>{c.bubble}</span>{c.move !== null && <span className={styles.pts}>{ptsText(c.move)}</span>}</>}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
      {foot && <div className={styles.foot}>{foot}</div>}
      <div className={styles.sr} role="status" aria-live="polite" aria-atomic="true">{announce}</div>
    </div>
  );
}
