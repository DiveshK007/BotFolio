"use client";
/**
 * The season race stage: one lane per bot, ranked. Each lane's pet stands on the head of its own season line. In
 * example mode it really runs along that line: the first time the stage comes on screen every pet runs its season
 * from the start (the line is drawn behind it), and on each call it dashes ahead onto the new segment before the line
 * scrolls one slot to re-centre it. Pets are SVG strings from runner-art.ts; one rAF loop drives every pet and runs
 * only while the stage is on screen and motion is allowed. Reduced motion and no-JS show the standing pose at the
 * head. Live mode has no history: one marker, the pet never leaves it.
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { motion } from "framer-motion";
import { Icon } from "./ui";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { short } from "@/lib/site/format";
import { dnaHash, type DnaMood } from "@/lib/dna";
import {
  easeOut, feetY, gridStep, laneMax, loopEnabled, PET_FEET_PX, PET_PX, pathD, pathYAt, petTopFor, PET_X, rankRows, slopeNorm, SLOT_X, TRACK_H, TRACK_W, usdAt,
} from "./runner-chart-logic";
import { dustAmplitude, JOINTS, moodGait, poseAt, poseTransforms, runnerSvg, runnerUid, STAND, traitsForBot, type RunPose } from "./runner-art";
import styles from "./RunnerChart.module.css";

export interface RunnerRow {
  id: string; name: string; personaText?: string; dnaSeed?: string | null; isHouse?: boolean; you?: boolean; owner?: string;
  ret: number; path: number[] | null; mood: DnaMood; thinking: boolean; bubble: string | null; crown: boolean;
}

const CROWN = <svg width="14" height="11" viewBox="0 0 16 12" aria-hidden="true" focusable="false" style={{ color: "var(--sun)" }}><path d="M1 11 2.5 3.5 6 7 8 1.5 10 7l3.5-3.5L15 11z" fill="currentColor" /></svg>;
const CENTRE_Y = feetY(0);
// Between calls the pets keep a steady jog on the line, then sprint for RUN_MS after a call moves them. The jog stride
// must read at a glance (0.55 left the legs swinging a few px: QA saw still pets). Every foot strike kicks dust; the
// jog's is fainter than the sprint's.
// A call: the pet dashes onto the new segment in CALL_RUN_MS, the line follows CAM_LAG later over MOVE_MS. The first
// view: each pet runs its whole season in ENTER_MS (about 0.3 px/ms on a desktop lane), lanes ENTER_GAP apart.
const CALL_RUN_MS = 600, CAM_LAG = 450, ENTER_MS = 1800, ENTER_GAP = 90;
const MOVE_MS = 900, RUN_MS = 1400, HOP_MS = 280, DUST_MS = 420, BASE_CADENCE = 1.6, IDLE_CADENCE = 1.2, IDLE_AMP = 0.85, HOP_PX = 7;
const DUST_JOG = 0.35, DUST_SPRINT = 0.55;
// Where each foot lands (pet units): the near foot at contact (phase 0), the far foot at phase 0.5.
const STRIKE_X = [64, 56];
// Lane and pet size come from the logic constants, so the CSS box always matches the maths that places the feet.
const STAGE_VARS = { "--track-h": `${TRACK_H}px`, "--pet": `${PET_PX}px` } as CSSProperties;
const f2 = (n: number) => n.toFixed(2);

/** Per-bot state the frame loop writes. Kept in a Map owned by RunnerLanes, never in React state. */
interface Lane {
  wrap: HTMLElement | null; pathG: SVGGElement | null; clip: Element | null; joints: Record<string, Element>; written: Record<string, string>;
  ret: number; max: number; path: number[] | null; mood: DnaMood; slope: number;
  /** y: feet px. dx: pet offset from its stand (PET_X), track units. xOff: line offset, track units. */
  y: number; dx: number; xOff: number;
  /** p0: how far behind the head (track units) the run starts on the line; cam0: line offset at t0, eased out after camLag. */
  tween: { y0: number; y1: number; t0: number; runMs: number; p0: number; cam0: number; camLag: number } | null;
  phase: number; a: number; key: number; runUntil: number; hopT0: number; blinkEvery: number; blinkOff: number;
  puffs: ({ t0: number; x: number; dx: number; o: number } | null)[]; puffNext: number;
}

function newLane(id: string, ret: number, max: number, path: number[] | null, mood: DnaMood): Lane {
  const h = dnaHash(id);
  return {
    wrap: null, pathG: null, clip: null, joints: {}, written: {}, ret, max, path, mood, slope: slopeNorm(path), y: feetY(ret, max), dx: 0, xOff: 0, tween: null,
    phase: (h % 997) / 997, a: IDLE_AMP, key: -1, runUntil: 0, hopT0: -Infinity, blinkEvery: 3.5 + (h % 1500) / 1000, blinkOff: (h % 1000) / 1000,
    puffs: [null, null, null, null], puffNext: 0,
  };
}

// The wrapper spans the whole track, so a translate in % of its own width is a move in track units.
const petTransform = (dx: number, top: number) => `translate(${f2((dx / TRACK_W) * 100)}%, ${f2(top)}px)`;
function place(st: Lane, hop = 0) {
  if (st.wrap) st.wrap.style.transform = petTransform(st.dx, st.y - PET_FEET_PX - hop);
}
function setPathOffset(st: Lane) {
  st.pathG?.setAttribute("transform", `translate(${f2(st.xOff)} 0)`);
}
/** Shows the line up to track x (path units): the part the pet has not run yet stays hidden. */
function setClip(st: Lane, x: number) {
  st.clip?.setAttribute("transform", `translate(${f2(x)} 0)`);
}
/** Position for a run in progress: the pet's point on the line, the line offset, the reveal. No layout reads. */
function track(st: Lane, now: number, hop = 0): boolean {
  const T = st.tween;
  if (!T) return true;
  const t = now - T.t0, eR = easeOut(t / T.runMs), eC = easeOut((t - T.camLag) / MOVE_MS);
  const p = PET_X - T.p0 * (1 - eR);
  st.xOff = T.cam0 * (1 - eC);
  st.dx = p - PET_X + st.xOff;
  st.y = st.path && T.p0 ? pathYAt(st.path, p, st.max) : T.y0 + (T.y1 - T.y0) * eR;
  setClip(st, p);
  setPathOffset(st);
  place(st, hop);
  const done = eR >= 1 && eC >= 1;
  if (done) st.tween = null;
  return done;
}
/** First view (example mode): run the whole season from the start, drawing the line behind. */
function enter(st: Lane, t0: number) {
  if (!st.path) return;
  st.tween = { y0: st.y, y1: st.y, t0, runMs: ENTER_MS, p0: PET_X, cam0: 0, camLag: 0 };
  st.runUntil = t0 + ENTER_MS;
}
/** Writes only the joints whose transform changed since the last frame (the shadow and eyes are mostly still). */
function writePose(st: Lane, pose: RunPose) {
  const T = poseTransforms(pose);
  for (const k of JOINTS) {
    if (st.written[k] === T[k]) continue;
    st.written[k] = T[k];
    st.joints[k]?.setAttribute("transform", T[k]);
  }
}
/** Calm final state (reduced motion): feet on the current return, line in place, standing pose, no dust. */
function settle(st: Lane) {
  st.tween = null;
  st.y = feetY(st.ret, st.max);
  st.dx = 0;
  st.xOff = 0;
  setClip(st, PET_X);
  st.puffs.fill(null);
  st.puffs.forEach((_, i) => st.joints[`puff${i}`]?.setAttribute("opacity", "0"));
  setPathOffset(st);
  place(st);
  writePose(st, STAND);
}

/** One frame for one pet: position tween, gait, dust, joints. No layout reads. */
function stepLane(st: Lane, now: number, dt: number) {
  const since = now - st.hopT0, hop = since >= 0 && since < HOP_MS ? HOP_PX * Math.sin(Math.PI * since / HOP_MS) : 0;
  if (st.tween) track(st, now, hop);
  else if (hop > 0) place(st, hop);
  const running = now < st.runUntil;
  st.a += ((running ? 1 : IDLE_AMP) - st.a) * Math.min(1, dt * 5);
  const g = moodGait(st.mood);
  const cadence = running ? BASE_CADENCE * (1 + 0.55 * st.slope) * g.speed : IDLE_CADENCE * g.speed;
  st.phase = (st.phase + dt * cadence) % 1;
  const key = Math.floor(st.phase * 2); // contact at phase 0 and 0.5
  if (key !== st.key) {
    st.key = key;
    if (st.a >= 0.5) { // a foot strike: no dust while the stride is still ramping up from a stand
      const i = st.puffNext;
      st.puffs[i] = { t0: now, x: STRIKE_X[key], dx: -6 * dustAmplitude(st.ret), o: running ? DUST_SPRINT : DUST_JOG };
      st.puffNext = (i + 1) % st.puffs.length;
    }
  }
  // Each puff is a unit circle at the origin: one transform (drift and growth) plus opacity, no geometry writes.
  st.puffs.forEach((p, i) => {
    const el = st.joints[`puff${i}`];
    if (!el || !p) return;
    const age = (now - p.t0) / DUST_MS;
    if (age >= 1) { st.puffs[i] = null; el.setAttribute("opacity", "0"); return; }
    el.setAttribute("transform", `translate(${f2(p.x + p.dx * age)} ${f2(92 - 2 * age)}) scale(${f2(2 + 2.5 * age)})`);
    el.setAttribute("opacity", f2(p.o * (1 - age)));
  });
  const pose = poseAt(st.phase, st.a, st.mood);
  pose.blink = ((now / 1000 + st.blinkOff) % st.blinkEvery) < 0.12 ? 0.1 : 1;
  writePose(st, pose);
}

/** One lane: the bot's name and tags, the track with its line and pet, and the return figures. */
function Lane({ row, index, reg, motionOK, mode }: { row: RunnerRow; index: number; reg: Map<string, Lane>; motionOK: boolean; mode: "example" | "live" }) {
  const wrap = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), pathG = useRef<SVGGElement>(null), clip = useRef<SVGRectElement>(null);
  const clipId = `rc${useId().replace(/[^\w-]/g, "")}`;
  // Per-lane scale (QA-2): a shared ±14% domain left +4% about 5 px off the centre line.
  const max = useMemo(() => laneMax(row.ret, row.path), [row.ret, row.path]);
  const step = gridStep(max);
  const [initialTop] = useState(() => petTopFor(row.ret, max));
  const traits = useMemo(() => traitsForBot({ id: row.id, name: row.name, personaText: row.personaText, dnaSeed: row.dnaSeed }), [row.id, row.name, row.personaText, row.dnaSeed]);
  // Our own SVG string (runner-art.ts): no user text goes in, only palette and trait values from the frozen DNA.
  const html = useMemo(() => runnerSvg(traits, runnerUid(row.id, 0), row.mood, STAND), [traits, row.id, row.mood]);
  // Next's React re-sets innerHTML whenever the __html object is new, even for the same string. A fresh object each
  // render (the countdown re-renders every second) rebuilt the SVG and left the loop posing detached joints: pets froze.
  const inner = useMemo(() => ({ __html: html }), [html]);
  const pathStr = useMemo(() => (row.path ? pathD(row.path, max) : null), [row.path, max]);

  // Register the pet and its joints whenever its markup is written (a mood change rewrites the face).
  useLayoutEffect(() => {
    const st = reg.get(row.id) ?? newLane(row.id, row.ret, max, row.path, row.mood);
    reg.set(row.id, st);
    st.wrap = wrap.current;
    st.pathG = pathG.current;
    st.clip = clip.current;
    st.joints = {};
    st.written = {}; // fresh markup: the transform cache no longer matches the DOM
    host.current?.querySelectorAll("[data-j]").forEach(el => { st.joints[el.getAttribute("data-j") ?? ""] = el; });
    if (!motionOK) writePose(st, STAND);
    // The row fields are read only on first registration; later changes go through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  // A call changed the return and/or the history: tween the feet and the line, or set them outright (reduced motion).
  useLayoutEffect(() => {
    const st = reg.get(row.id);
    if (!st) return;
    st.pathG = pathG.current;
    st.clip = clip.current;
    st.mood = row.mood;
    st.slope = slopeNorm(row.path);
    const prevPath = st.path, moved = row.ret !== st.ret || row.path !== prevPath || max !== st.max;
    st.path = row.path;
    if (!moved) return;
    const up = row.ret > st.ret;
    st.ret = row.ret;
    st.max = max;
    if (!motionOK) { settle(st); return; }
    const now = performance.now();
    if (up) st.hopT0 = now; // a rise hops once (concept C); a fall does not
    // With a history the pet runs from the old head (one slot back on the new line) and the line re-centres behind it.
    const p0 = prevPath && row.path ? SLOT_X : 0;
    st.tween = { y0: st.y, y1: feetY(row.ret, max), t0: now, runMs: p0 ? CALL_RUN_MS : MOVE_MS, p0, cam0: p0, camLag: p0 ? CAM_LAG : 0 };
    st.runUntil = now + RUN_MS;
    track(st, now); // same frame as the new path: no flash of the unshifted, unclipped line
  }, [row.ret, row.mood, row.path, max, motionOK, row.id, reg]);

  useLayoutEffect(() => () => { reg.delete(row.id); }, [reg, row.id]);

  const up = row.ret >= 0;
  const abs = Math.abs(row.ret).toFixed(2);
  return (
    // layoutDependency: measure only when the rank changes, not on every countdown re-render.
    <motion.li layout={motionOK ? "position" : false} layoutDependency={index} transition={{ duration: DUR.base, ease: [...EASE_OUT] as [number, number, number, number] }}
      className={`${styles.lane} ${row.you ? styles.you : ""}`}>
      <div className={styles.who}>
        <b>{row.name}</b>
        {row.isHouse ? <span className={styles.tag}>HOUSE</span> : row.you ? <span className={`${styles.tag} ${styles.tagYou}`}>YOURS</span> : row.owner ? <span className={styles.owner}>{short(row.owner)}</span> : null}
      </div>
      {/* Only the drawing is aria-hidden: the crown and the call bubble stay readable in the lane. */}
      <div className={styles.track}>
        <svg className={styles.line} viewBox={`0 0 ${TRACK_W} ${TRACK_H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <line x1="0" x2={TRACK_W} y1={CENTRE_Y} y2={CENTRE_Y} className={styles.centre} vectorEffect="non-scaling-stroke" />
          {[step, -step].map(g => <line key={g} x1="0" x2={TRACK_W} y1={feetY(g, max)} y2={feetY(g, max)} className={styles.grid} vectorEffect="non-scaling-stroke" />)}
          {/* The clip rect ends 4 units past x so the round cap at the head is not cut. At rest x = PET_X: whole line. */}
          {pathStr && <g ref={pathG}>
            <clipPath id={clipId}><rect ref={clip} x={-TRACK_W} y={-8} width={TRACK_W + 4} height={TRACK_H + 16} transform={`translate(${PET_X} 0)`} /></clipPath>
            <path d={pathStr} clipPath={`url(#${clipId})`} className={up ? styles.up : styles.down} vectorEffect="non-scaling-stroke" />
          </g>}
        </svg>
        <span className={styles.tick} style={{ top: CENTRE_Y - 17 }} aria-hidden="true">$100k</span>
        <span className={styles.gridTick} style={{ top: feetY(step, max) }} aria-hidden="true">{`+${step}%`}</span>
        <span className={styles.gridTick} style={{ top: feetY(-step, max) }} aria-hidden="true">{`−${step}%`}</span>
        <div ref={wrap} className={styles.pet} style={{ transform: petTransform(0, initialTop) }}>
          <div className={styles.petAt}>
            <div ref={host} className={styles.petBox} aria-hidden="true" dangerouslySetInnerHTML={inner} />
            {row.crown && <span className="crown" role="img" aria-label="Top human-raised bot">{CROWN}</span>}
          </div>
        </div>
        {mode === "live" && <span className={styles.marker} style={{ left: `${(PET_X / TRACK_W) * 100}%`, top: feetY(row.ret, max) }} aria-hidden="true" />}
        {row.thinking ? <span className={`${styles.bubble} ${styles.dots}`}>thinking</span>
          : row.bubble ? <span className={styles.bubble}>{row.bubble}</span> : null}
      </div>
      <div className={styles.figs}>
        <span className={`${styles.ret} ${up ? styles.up : styles.down}`} aria-hidden="true">
          <Icon name={up ? "arrowUp" : "arrowDown"} size={14} />{`${up ? "+" : "−"}${abs}%`}
        </span>
        <span className={styles.sr}>{`${up ? "up" : "down"} ${abs} percent`}</span>
        <span className={styles.usd} aria-hidden="true">{usdAt(row.ret)}</span>
      </div>
    </motion.li>
  );
}

/** The stage: key, ranked lanes. Owns the single frame loop. Pets are drawn in one place (runner-art.ts). */
export function RunnerLanes({ rows, mode, announce = "" }: { rows: RunnerRow[]; mode: "example" | "live"; announce?: string }) {
  const motionOK = useMotionOK();
  const [reg] = useState(() => new Map<string, Lane>());
  const root = useRef<HTMLDivElement>(null);
  const ranked = useMemo(() => rankRows(rows), [rows]);
  const entered = useRef(false); // the season run plays once per mount, the first time the stage is seen

  useEffect(() => {
    // Motion switched off (OS setting or the footer toggle) can stop the loop mid-stride: put every pet at rest.
    if (!motionOK) { reg.forEach(settle); return; }
    let raf = 0, last = 0, visible = true, running = false;
    const frame = (now: number) => {
      // Clamped at 0 too: the first rAF timestamp can predate the performance.now() taken in sync().
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      reg.forEach(st => stepLane(st, now, dt));
      raf = requestAnimationFrame(frame);
    };
    const sync = () => {
      const on = loopEnabled({ motionOK, visible, hidden: document.hidden });
      if (on && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
      if (!on && running) { running = false; cancelAnimationFrame(raf); }
    };
    const io = typeof IntersectionObserver === "undefined" ? null
      : new IntersectionObserver(([e]) => {
        visible = !!e?.isIntersecting;
        if (visible && !entered.current && mode === "example") {
          entered.current = true;
          const t0 = performance.now();
          let i = 0;
          reg.forEach(st => enter(st, t0 + ENTER_GAP * i++)); // Map order = first-render rank order: top lane first
        }
        sync();
      }, { threshold: 0.05 });
    if (root.current && io) io.observe(root.current);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => { running = false; cancelAnimationFrame(raf); io?.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [motionOK, reg, mode]);

  const keyText = mode === "example"
    ? "Line = return since season start. Left = start, right = now. Dashed = $100,000, up = above it. Each lane has its own scale: see its ± lines."
    : "Marker = current season return. Dashed = $100,000, up = above it. Each lane has its own scale: see its ± lines.";
  return (
    <div className={styles.stage} ref={root} style={STAGE_VARS}>
      <div className={styles.keyRow}>
        <p className={styles.key}>{keyText}</p>
        <span className={styles.stageTag}>{mode === "example" ? "Example: history simulated" : "Current return only, no history yet"}</span>
      </div>
      <ol className={styles.lanes} aria-label="Season return by bot, ranked">
        {ranked.map((r, i) => <Lane key={r.id} row={r} index={i} reg={reg} motionOK={motionOK} mode={mode} />)}
      </ol>
      <div className={styles.sr} role="status" aria-live="polite" aria-atomic="true">{announce}</div>
    </div>
  );
}
