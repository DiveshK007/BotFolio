// The paper layer, ported from the owner's portfolio (src/gl/paper.js). Where the pointer passes, the page takes a
// faint pencil rub of square cells that winks out within a second, and a click on bare page sends a ring of the same
// cells outward. The trail lives on the document, so it travels with the scroll. At rest nothing draws and the loop
// sleeps (zero rAF calls). The portfolio runs this as two WebGL2 passes; here it is the same maths on Canvas2D (a small
// CPU trail grid, one texel per 4 px, stepped only where it is live), because WebGL is kept for the home stage alone.
//
// BotFolio change: bands are opaque, so the canvas sits ABOVE content with mix-blend-mode: difference and prints WHITE
// cells. Difference turns them into grey dots on the paper field and light dots on the ink band (and in dark theme)
// without reading the theme.

export const CELL = 4; // dot pitch, CSS px
export const GAP = 1; // clear space between dots, CSS px
export const TEXEL = 4; // trail buffer texel, CSS px
export const STEP = 1 / 60; // the trail integrates at a fixed 60 Hz
export const KEEP = 0.94; // trail energy kept per step
export const FLOOR = 0.004; // subtracted per step, so 8-bit energy reaches zero
export const BLEED = 0.5; // share of the 4-neighbour average mixed in per step
export const RADIUS = 10; // splat radius of a slow stroke, CSS px
export const WIDEN = 1.2; // a full-speed stroke is this much wider again
const STRETCH = 0.65; // along-stroke squash of the splat: a drawn mark, not a stamp
export const SPEED = 1600; // px/s that counts as a full-speed stroke
const INK = 0.8; // energy laid per radius of travel, so a slow line and a fast one print alike
const DENSITY = 0.4; // share of cells lit at full energy: a pencil rub, not a fill
const WINK = 0.4; // share of each cell's threshold re-rolled on the 8 Hz clock
const TICK = 8; // Hz
// White cell alpha. Under difference: a soft grey on the paper field, about ALPHA light on the ink band. Quiet, never a fill (v5: 0.42 read a touch loud on warm paper).
export const ALPHA = 0.34;
export const DPR_CAP = 1.5;
const TRAIL_LIFE = 1.1; // s after the last stroke before the loop sleeps
export const MAX_STEPS = 4; // a long frame catches up at most this many steps, then drops the rest
const RINGS = 6;
const RING_BAND = 9; // half-width of the front, CSS px
const RING_TAIL = 90; // the comet tail behind the front, CSS px

// Controls, chrome, dialogs and the arena playground (poking a pet) are not bare page: a click there sends no ring.
const SOLID =
  'a, button, input, textarea, select, label, summary, [role="button"], [role="option"], [role="menu"], [role="menuitem"], [role="dialog"], [role="tab"], [contenteditable], dialog, header, nav, .arena';

/* ---------- pure helpers (unit-tested) ---------- */

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Cell pitch and lit square size in device px for a given device pixel ratio. */
export function cellGeometry(dpr: number): { pitch: number; dot: number } {
  const pitch = Math.max(2, Math.round(CELL * dpr));
  return { pitch, dot: pitch - Math.max(1, Math.round(GAP * dpr)) };
}

/** Trail buffer size in texels for a viewport; spare rows absorb the whole-texel scroll shift. */
export function trailGrid(w: number, h: number): { cols: number; rows: number } {
  return { cols: Math.ceil(w / TEXEL) + 1, rows: Math.ceil(h / TEXEL) + 2 };
}

/** CPU mirror of one SIM decay step for a texel: bleed toward the 4-neighbour average, keep, subtract the floor. */
export function decayStep(c: number, neighbourAvg: number): number {
  return Math.max((c * (1 - BLEED) + neighbourAvg * BLEED) * KEEP - FLOOR, 0);
}

/** Fixed-step accumulator: how many 60 Hz steps this frame runs, and the carried remainder. */
export function fixedSteps(acc: number, dt: number): { n: number; acc: number } {
  const a = acc + dt;
  const n = Math.min(MAX_STEPS, Math.floor(a / STEP + 1e-9));
  return { n, acc: n === MAX_STEPS ? 0 : Math.max(0, a - n * STEP) };
}

/** Splat radius of a stroke moving at `speed` px/s. */
export function strokeRadius(speed: number): number {
  return RADIUS * (1 + clamp(speed / SPEED, 0, 1) * WIDEN);
}

export interface Ring {
  x: number;
  y: number; // document px
  t0: number;
  delay: number;
  life: number;
  reach: number;
  amp: number;
}

/** The two rings a click on bare page sends out, at document coordinates. */
export function makeRings(x: number, y: number, now: number, w: number, h: number): Ring[] {
  const reach = clamp(Math.min(w, h) * 0.34, 180, 340);
  return [
    { x, y, t0: now, delay: 0, life: 1.75, reach, amp: 1 },
    { x, y, t0: now, delay: 0.2, life: 1.5, reach: reach * 0.62, amp: 0.7 },
  ];
}

/** A ring's front at `now`: [x, y, radius, amplitude], or null before it starts and after it ends. */
export function ringAt(r: Ring, now: number): [number, number, number, number] | null {
  const t = (now - r.t0 - r.delay) / r.life;
  if (t <= 0 || t >= 1) return null;
  return [r.x, r.y, r.reach * (1 - (1 - t) ** 3), r.amp * (1 - t) ** 1.6];
}

export const ringDone = (r: Ring, now: number): boolean => now - r.t0 >= r.life + r.delay;

/* ---------- the print, as pure functions (they used to be the DRAW shader) ---------- */

/** Integer hash of a cell id and a clock seed, in [0, 1). Cell ids run into the thousands down a long page. */
export function cellHash(x: number, y: number, s: number): number {
  let h = Math.imul((x + 65536) >>> 0, 1597334677) ^ Math.imul((y + 65536) >>> 0, 3812015801) ^ Math.imul(s >>> 0, 2654435761);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917);
  h ^= h >>> 16;
  return (h >>> 8) / 16777216;
}

/** Energy a ring front [x, y, radius, amplitude] gives a point: a sharp band at the front plus a short comet tail. */
export function ringEnergy(front: readonly number[], x: number, y: number): number {
  const [rx, ry, rz, amp] = front;
  if (amp < 0.001) return 0;
  const d = Math.sqrt((x - rx) * (x - rx) + (y - ry) * (y - ry));
  const e = (d - rz) / RING_BAND;
  const behind = rz - d;
  // Three bands out the front is under 1.5e-4, and past the tail nothing is left: skip the exp for most of the box.
  if (e > 3 || behind > RING_TAIL) return 0;
  const k = clamp(behind / RING_TAIL, 0, 1);
  const tail = behind >= 0 ? (1 - k * k * (3 - 2 * k)) * 0.16 : 0; // smoothstep(RING_TAIL, 0, behind)
  return (Math.exp(-e * e) * 1.25 + tail) * amp;
}

/** Is a cell lit? Part of its threshold is fixed and part re-rolled on the 8 Hz clock, so the wake winks instead of fading. */
export function cellOn(cx: number, cy: number, tick: number, energy: number): boolean {
  if (energy < 0.02) return false;
  const thr = cellHash(cx, cy, 0) * (1 - WINK) + cellHash(cx, cy, tick + 1) * WINK;
  return thr <= Math.min(energy, 1) * DENSITY;
}

/* ---------- renderer ---------- */

interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  len: number;
  radius: number;
}
interface Point {
  x: number;
  y: number;
}
/** Live region of the trail buffer in texels, inclusive; empty when x0 > x1. */
interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
const EMPTY: Box = { x0: 1, x1: 0, y0: 1, y1: 0 };

/**
 * Starts the paper layer on `canvas`. Returns a stop function that removes every listener.
 * Canvas2D, not WebGL (DESIGN.md: WebGL only for the home stage): the trail is a small CPU grid (one texel per 4 px)
 * that is only stepped inside its live region, and only the cells over that region (and over a ring) are printed.
 */
export function initPaper(canvas: HTMLCanvasElement): () => void {
  let ctx: CanvasRenderingContext2D | null = null;
  let buf: [Float32Array, Float32Array] = [new Float32Array(1), new Float32Array(1)];
  let cur = 0;
  let live: Box = { ...EMPTY };
  let W = 1;
  let H = 1;
  let dpr = 1;
  let cols = 1;
  let rows = 1;
  let origin = 0;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let aliveUntil = 0;
  let trailOn = false;
  let awake = false;
  let drawn = false;
  let from: Point | null = null;
  let to: Point | null = null;
  let lastTake = 0;
  let rings: Ring[] = [];
  // Print dedupe for overlapping regions: one stamp per viewport cell, bumped each render (no per-frame Set).
  let seen = new Int32Array(1);
  let seenCols = 1;
  let gen = 0;
  const root = document.documentElement;

  function clearTrail(): void {
    buf[0].fill(0);
    buf[1].fill(0);
    live = { ...EMPTY };
    trailOn = false;
  }

  function size(): void {
    W = Math.max(1, canvas.clientWidth || window.innerWidth);
    H = Math.max(1, canvas.clientHeight || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ({ cols, rows } = trailGrid(W, H));
    const { pitch } = cellGeometry(dpr);
    seenCols = Math.ceil(canvas.width / pitch) + 2;
    seen = new Int32Array(seenCols * (Math.ceil(canvas.height / pitch) + 3));
    buf = [new Float32Array(cols * rows), new Float32Array(cols * rows)];
    clearTrail();
    drawn = false;
    origin = Math.floor(window.scrollY / TEXEL) * TEXEL;
  }

  function setup(): boolean {
    ctx = canvas.getContext("2d");
    if (!ctx) return false;
    size();
    return true;
  }

  // The pointer's path since the last step batch, in viewport px, or null if it rested.
  function take(now: number): Seg | null {
    let seg: Seg | null = null;
    if (from && to && (to.x !== from.x || to.y !== from.y)) {
      const len = Math.hypot(to.x - from.x, to.y - from.y);
      const speed = len / Math.max(STEP, now - lastTake);
      seg = { ax: from.x, ay: from.y, bx: to.x, by: to.y, len, radius: strokeRadius(speed) };
      from = { x: to.x, y: to.y };
      trailOn = true;
    }
    lastTake = now;
    return seg;
  }

  // One 60 Hz step: advect by the scroll (whole texels, so it never blurs), bleed into the four neighbours, decay, then
  // lay the stroke piece in as a capsule squashed along its own direction and widened by speed. A frame that runs
  // several steps lays its path in equal pieces, so the mark reads the same at any frame rate.
  function step(scroll: number, seg: Seg | null, i: number, n: number): void {
    const next = Math.floor(scroll / TEXEL) * TEXEL;
    const shift = (next - origin) / TEXEL;
    origin = next;
    if (!trailOn) return;
    const prev = buf[cur];
    const out = buf[1 - cur];
    out.fill(0);
    // Energy moves at most one texel per step, plus the scroll shift.
    const box: Box = live.x0 > live.x1 ? { ...EMPTY } : { x0: Math.max(0, live.x0 - 1), x1: Math.min(cols - 1, live.x1 + 1), y0: Math.max(0, live.y0 - 1 - shift), y1: Math.min(rows - 1, live.y1 + 1 - shift) };
    const tap = (x: number, y: number) => (x < 0 || y < 0 || x >= cols || y >= rows ? 0 : prev[y * cols + x]);
    let force = 0;
    let radius = RADIUS;
    let ax = 0;
    let ay = 0;
    let dx = 0;
    let dy = 0;
    // The splat only reaches its own texel rect; the rest of the live box only decays.
    let sx0 = 1, sx1 = 0, sy0 = 1, sy1 = 0;
    if (seg) {
      const off = scroll - origin;
      const t0 = i / n;
      const t1 = (i + 1) / n;
      radius = seg.radius;
      force = Math.min(1, seg.len / n / radius) * INK;
      ax = seg.ax + (seg.bx - seg.ax) * t0;
      ay = seg.ay + (seg.by - seg.ay) * t0 + off;
      dx = (seg.bx - seg.ax) * (t1 - t0);
      dy = (seg.by - seg.ay) * (t1 - t0);
      // exp(-9) is under one 8-bit step, so three radii bound the splat.
      const reach = radius * 3;
      sx0 = Math.floor((Math.min(ax, ax + dx) - reach) / TEXEL);
      sx1 = Math.ceil((Math.max(ax, ax + dx) + reach) / TEXEL);
      sy0 = Math.floor((Math.min(ay, ay + dy) - reach) / TEXEL);
      sy1 = Math.ceil((Math.max(ay, ay + dy) + reach) / TEXEL);
      if (box.x0 > box.x1) Object.assign(box, { x0: sx0, x1: sx1, y0: sy0, y1: sy1 });
      else Object.assign(box, { x0: Math.min(box.x0, sx0), x1: Math.max(box.x1, sx1), y0: Math.min(box.y0, sy0), y1: Math.max(box.y1, sy1) });
      box.x0 = Math.max(0, box.x0);
      box.y0 = Math.max(0, box.y0);
      box.x1 = Math.min(cols - 1, box.x1);
      box.y1 = Math.min(rows - 1, box.y1);
    }
    const l2 = dx * dx + dy * dy;
    const inv = l2 > 0 ? 1 / Math.sqrt(l2) : 0;
    const ux = dx * inv;
    const uy = dy * inv;
    const r2 = radius * radius;
    const nb: Box = { ...EMPTY };
    for (let y = box.y0; y <= box.y1; y++) {
      const py = y + shift;
      const rowHit = force > 0 && y >= sy0 && y <= sy1;
      for (let x = box.x0; x <= box.x1; x++) {
        const c = tap(x, py);
        const avg = (tap(x + 1, py) + tap(x - 1, py) + tap(x, py + 1) + tap(x, py - 1)) * 0.25;
        let v = decayStep(c, avg);
        if (rowHit && x >= sx0 && x <= sx1) {
          const qx = (x + 0.5) * TEXEL;
          const qy = (y + 0.5) * TEXEL;
          const h = l2 > 0 ? clamp(((qx - ax) * dx + (qy - ay) * dy) / l2, 0, 1) : 0;
          let ex = qx - (ax + dx * h);
          let ey = qy - (ay + dy * h);
          const along = (ex * ux + ey * uy) * STRETCH;
          ex -= ux * along;
          ey -= uy * along;
          v += force * Math.exp(-(ex * ex + ey * ey) / r2);
        }
        // Stored as 8 bits, as the GPU version did: FLOOR is one step, so the trail reaches zero.
        v = Math.round(Math.min(v, 1) * 255) / 255;
        if (v > 0) {
          out[y * cols + x] = v;
          if (nb.x0 > nb.x1) Object.assign(nb, { x0: x, x1: x, y0: y, y1: y });
          else {
            if (x < nb.x0) nb.x0 = x;
            if (x > nb.x1) nb.x1 = x;
            nb.y1 = y;
          }
        }
      }
    }
    live = nb;
    cur = 1 - cur;
  }

  // Print: the page is a grid of square cells fixed to the document. Only cells over the live trail or a ring are visited.
  function render(scroll: number, now: number): void {
    const g = ctx;
    if (!g) return;
    rings = rings.filter((r) => !ringDone(r, now));
    const fronts = rings.slice(-RINGS).map((r) => ringAt(r, now)).filter((f): f is [number, number, number, number] => !!f);
    const ratio = canvas.width / W;
    const { pitch, dot } = cellGeometry(dpr);
    const S = Math.round(scroll * ratio);
    const tick = Math.floor(now * TICK) % 4096;
    if (drawn) g.clearRect(0, 0, canvas.width, canvas.height);
    drawn = false;
    // Regions to print, in viewport CSS px.
    const regions: [number, number, number, number][] = [];
    if (trailOn && live.x0 <= live.x1) {
      regions.push([(live.x0 - 1) * TEXEL, origin - scroll + (live.y0 - 1) * TEXEL, (live.x1 + 2) * TEXEL, origin - scroll + (live.y1 + 2) * TEXEL]);
    }
    for (const f of fronts) {
      const reach = f[2] + RING_BAND * 3;
      regions.push([f[0] - reach, f[1] - scroll - reach, f[0] + reach, f[1] - scroll + reach]);
    }
    // A region inside another (the second ring of a click sits inside the first) adds nothing.
    const inside = (a: number[], b: number[]) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
    for (let i = regions.length - 1; i >= 0; i--) if (regions.some((o, j) => j !== i && inside(regions[i], o) && (j < i || !inside(o, regions[i])))) regions.splice(i, 1);
    if (!regions.length) return;
    const field = buf[cur];
    const trail = (x: number, y: number): number => {
      // Bilinear, texel centres at (i + 0.5) * TEXEL, clamped at the edges like the GPU sampler.
      const tx = clamp(x / TEXEL - 0.5, 0, cols - 1);
      const ty = clamp((y - origin) / TEXEL - 0.5, 0, rows - 1);
      const x0 = Math.floor(tx);
      const y0 = Math.floor(ty);
      const x1 = Math.min(cols - 1, x0 + 1);
      const y1 = Math.min(rows - 1, y0 + 1);
      const fx = tx - x0;
      const fy = ty - y0;
      const a = field[y0 * cols + x0] + (field[y0 * cols + x1] - field[y0 * cols + x0]) * fx;
      const b = field[y1 * cols + x0] + (field[y1 * cols + x1] - field[y1 * cols + x0]) * fx;
      return a + (b - a) * fy;
    };
    g.fillStyle = `rgba(255,255,255,${ALPHA})`;
    const dedupe = regions.length > 1;
    if (dedupe && ++gen === 0x7fffffff) seen.fill((gen = 1) - 1);
    const row0 = Math.floor(S / pitch);
    // The live trail's box in document px: cells outside it skip the trail lookup.
    const tl = trailOn && live.x0 <= live.x1 ? [(live.x0 - 1) * TEXEL, origin + (live.y0 - 1) * TEXEL, (live.x1 + 2) * TEXEL, origin + (live.y1 + 2) * TEXEL] : null;
    for (const [l, t, r, b] of regions) {
      const cx0 = Math.max(0, Math.floor((l * ratio) / pitch));
      const cx1 = Math.min(Math.ceil(canvas.width / pitch), Math.ceil((r * ratio) / pitch));
      const cy0 = Math.floor((Math.max(0, t) * ratio + S) / pitch);
      const cy1 = Math.ceil((Math.min(H, b) * ratio + S) / pitch);
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          if (dedupe) {
            const k = (cy - row0) * seenCols + cx;
            if (seen[k] === gen) continue;
            seen[k] = gen;
          }
          const px = ((cx + 0.5) * pitch) / ratio;
          const py = ((cy + 0.5) * pitch) / ratio; // document px
          let e = tl && px >= tl[0] && px <= tl[2] && py >= tl[1] && py <= tl[3] ? trail(px, py) : 0;
          for (const f of fronts) e += ringEnergy(f, px, py);
          if (!cellOn(cx, cy, tick, e)) continue;
          g.fillRect(cx * pitch, cy * pitch - S, dot, dot);
          drawn = true;
        }
      }
    }
  }

  // Stop the loop, wipe the trail and hide the canvas, so an idle page pays for no blended layer at all.
  function sleep(): void {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    acc = 0;
    rings = [];
    awake = false;
    canvas.style.visibility = "hidden";
    clearTrail();
    if (ctx && drawn) ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawn = false;
  }

  function frame(ms: number): void {
    raf = 0;
    if (!ctx) return;
    const now = ms / 1000;
    const dt = last ? Math.min(0.1, now - last) : STEP;
    last = now;
    const scroll = window.scrollY;
    const fixed = fixedSteps(acc, dt);
    acc = fixed.acc;
    if (fixed.n > 0) {
      const seg = take(now);
      for (let i = 0; i < fixed.n; i++) step(scroll, seg, i, fixed.n);
    }
    if (now > aliveUntil && rings.every((r) => ringDone(r, now))) {
      sleep();
      return;
    }
    render(scroll, now);
    raf = requestAnimationFrame(frame);
  }

  function wake(): void {
    if (raf || !ctx || document.hidden) return;
    if (!awake) {
      origin = Math.floor(window.scrollY / TEXEL) * TEXEL;
      lastTake = performance.now() / 1000;
      awake = true;
      canvas.style.visibility = "visible";
    }
    raf = requestAnimationFrame(frame);
  }

  // The first-visit preloader covers the page; nothing prints under it.
  const blocked = (): boolean => root.dataset.preload === "on";

  function onMove(e: PointerEvent): void {
    if (e.pointerType === "touch" || blocked()) return;
    const p = { x: e.clientX, y: e.clientY };
    if (!from) from = p;
    to = p;
    aliveUntil = performance.now() / 1000 + TRAIL_LIFE;
    wake();
  }

  function onOut(e: PointerEvent): void {
    if (!e.relatedTarget) from = to = null;
  }

  function onClick(e: MouseEvent): void {
    if (e.button !== 0 || e.detail === 0 || blocked()) return;
    const el = e.target instanceof Element ? e.target : null;
    if (!el || el.closest(SOLID)) return;
    const sel = window.getSelection?.();
    if (sel && !sel.isCollapsed) return;
    rings.push(...makeRings(e.clientX, e.clientY + window.scrollY, performance.now() / 1000, W, H));
    wake();
  }

  function onVisibility(): void {
    if (!document.hidden) return;
    from = to = null;
    sleep();
  }

  function onResize(): void {
    if (!ctx) return;
    size();
    if (raf) render(window.scrollY, performance.now() / 1000);
  }

  canvas.style.visibility = "hidden";
  if (!setup()) return () => {};

  window.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerout", onOut, { passive: true });
  window.addEventListener("click", onClick, { passive: true });
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);

  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    window.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerout", onOut);
    window.removeEventListener("click", onClick);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
    sleep();
    ctx = null;
    from = to = null;
  };
}
