// The paper layer, ported from the owner's portfolio (src/gl/paper.js). Where the pointer passes, the page takes a
// faint pencil rub of square cells that winks out within a second, and a click on bare page sends a ring of the same
// cells outward. The trail lives on the document, so it travels with the scroll. At rest nothing draws and the loop
// sleeps (zero rAF calls). Raw WebGL2: a ping-pong trail buffer with one texel per 4 px, and one pass that switches
// whole cells on against per-cell thresholds.
//
// BotFolio change: bands are opaque (paper and navy), so the canvas sits ABOVE content with mix-blend-mode:
// difference and prints WHITE cells. Difference turns them into grey dots on paper bands and light dots on navy bands
// (and in dark theme) without reading the theme.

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
// White cell alpha. Under difference: 1 - ALPHA grey on white, about ALPHA light on navy. Quiet, never a fill.
export const ALPHA = 0.42;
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

/* ---------- shaders ---------- */

const VERT = `#version 300 es
void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Trail: advect by the scroll (whole texels, so it never blurs), bleed into the four neighbours, decay, then lay the
// stroke segment in as a capsule squashed along its own direction and widened by speed.
const SIM = `#version 300 es
precision highp float;
uniform sampler2D uPrev;
uniform vec2 uSize;
uniform float uShift;
uniform vec2 uA;
uniform vec2 uB;
uniform float uForce;
uniform float uRadius;
out vec4 outColor;

float tap(vec2 p) {
    if (p.x < 0.0 || p.y < 0.0 || p.x > uSize.x || p.y > uSize.y) return 0.0;
    return texture(uPrev, p / uSize).r;
}

void main() {
    vec2 p = gl_FragCoord.xy + vec2(0.0, uShift);
    float c = tap(p);
    float n = tap(p + vec2(1.0, 0.0)) + tap(p - vec2(1.0, 0.0)) + tap(p + vec2(0.0, 1.0)) + tap(p - vec2(0.0, 1.0));
    float v = max(mix(c, n * 0.25, ${BLEED.toFixed(3)}) * ${KEEP.toFixed(3)} - ${FLOOR.toFixed(4)}, 0.0);
    if (uForce > 0.0) {
        vec2 q = gl_FragCoord.xy * ${TEXEL.toFixed(1)};
        vec2 ab = uB - uA;
        float l2 = dot(ab, ab);
        float h = l2 > 0.0 ? clamp(dot(q - uA, ab) / l2, 0.0, 1.0) : 0.0;
        vec2 d = q - (uA + ab * h);
        vec2 dir = l2 > 0.0 ? ab * inversesqrt(l2) : vec2(0.0);
        d -= dir * dot(d, dir) * ${STRETCH.toFixed(3)};
        v += uForce * exp(-dot(d, d) / (uRadius * uRadius));
    }
    outColor = vec4(min(v, 1.0), 0.0, 0.0, 1.0);
}`;

// Print: the page is a grid of square cells fixed to the document. A cell is lit where trail or ring energy beats
// its own threshold, part fixed and part re-rolled on the 8 Hz clock, so the wake winks instead of fading.
const DRAW = `#version 300 es
precision highp float;
uniform sampler2D uTrail;
uniform vec2 uSize;
uniform vec2 uRes;
uniform float uDpr;
uniform float uScroll;
uniform float uOrigin;
uniform float uPitch;
uniform float uDot;
uniform float uTick;
uniform float uTrailOn;
uniform vec4 uRings[${RINGS}];
out vec4 outColor;

// Integer hash: cell ids run into the thousands down a long page, where a float hash loses its bits.
float hash(vec2 p, uint s) {
    uvec2 q = uvec2(ivec2(p) + 65536);
    uint h = (q.x * 1597334677u) ^ (q.y * 3812015801u) ^ (s * 2654435761u);
    h ^= h >> 15;
    h *= 2246822519u;
    h ^= h >> 13;
    h *= 3266489917u;
    h ^= h >> 16;
    return float(h >> 8) * (1.0 / 16777216.0);
}

float ring(vec4 r, vec2 c) {
    if (r.w < 0.001) return 0.0;
    float d = length(c - r.xy);
    float e = (d - r.z) / ${RING_BAND.toFixed(1)};
    float behind = r.z - d;
    float tail = smoothstep(${RING_TAIL.toFixed(1)}, 0.0, behind) * step(0.0, behind) * 0.16;
    return (exp(-e * e) * 1.25 + tail) * r.w;
}

void main() {
    vec2 dev = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y + uScroll);
    vec2 cid = floor(dev / uPitch);
    vec2 f = dev - cid * uPitch;
    if (f.x >= uDot || f.y >= uDot) {
        outColor = vec4(0.0);
        return;
    }
    vec2 c = (cid + 0.5) * uPitch / uDpr;
    float e = 0.0;
    if (uTrailOn > 0.5) e = texture(uTrail, vec2(c.x, c.y - uOrigin) / ${TEXEL.toFixed(1)} / uSize).r;
    for (int i = 0; i < ${RINGS}; i++) e += ring(uRings[i], c);
    float thr = mix(hash(cid, 0u), hash(cid, uint(uTick) + 1u), ${WINK.toFixed(3)});
    float on = step(thr, min(e, 1.0) * ${DENSITY.toFixed(3)}) * step(0.02, e);
    outColor = vec4(${ALPHA.toFixed(3)}) * on;
}`;

/* ---------- renderer ---------- */

type Uniform = (name: string) => WebGLUniformLocation | null;
interface Prog {
  p: WebGLProgram;
  u: Uniform;
}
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

/** Starts the paper layer on `canvas`. Returns a stop function that removes every listener and GL resource. */
export function initPaper(canvas: HTMLCanvasElement): () => void {
  let gl: WebGL2RenderingContext | null = null;
  let sim: Prog | null = null;
  let draw: Prog | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let tex: [WebGLTexture | null, WebGLTexture | null] = [null, null];
  let fbo: [WebGLFramebuffer | null, WebGLFramebuffer | null] = [null, null];
  let cur = 0;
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
  let from: Point | null = null;
  let to: Point | null = null;
  let lastTake = 0;
  let rings: Ring[] = [];
  const ringData = new Float32Array(RINGS * 4);
  const root = document.documentElement;

  function compile(g: WebGL2RenderingContext, type: number, src: string): WebGLShader {
    const s = g.createShader(type);
    if (!s) throw new Error("shader");
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) || "shader");
    return s;
  }

  function program(g: WebGL2RenderingContext, frag: string): Prog {
    const p = g.createProgram();
    if (!p) throw new Error("program");
    const vs = compile(g, g.VERTEX_SHADER, VERT);
    const fs = compile(g, g.FRAGMENT_SHADER, frag);
    g.attachShader(p, vs);
    g.attachShader(p, fs);
    g.linkProgram(p);
    g.deleteShader(vs);
    g.deleteShader(fs);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || "link");
    const cache = new Map<string, WebGLUniformLocation | null>();
    const u: Uniform = (name) => {
      if (!cache.has(name)) cache.set(name, g.getUniformLocation(p, name));
      return cache.get(name) ?? null;
    };
    return { p, u };
  }

  function makeTarget(g: WebGL2RenderingContext): [WebGLTexture | null, WebGLFramebuffer | null] {
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.R8, cols, rows, 0, g.RED, g.UNSIGNED_BYTE, null);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    const f = g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER, f);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
    return [t, f];
  }

  function clearTrail(g: WebGL2RenderingContext): void {
    g.clearColor(0, 0, 0, 0);
    for (const f of fbo) {
      g.bindFramebuffer(g.FRAMEBUFFER, f);
      g.clear(g.COLOR_BUFFER_BIT);
    }
    trailOn = false;
  }

  function size(g: WebGL2RenderingContext): void {
    W = Math.max(1, canvas.clientWidth || window.innerWidth);
    H = Math.max(1, canvas.clientHeight || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ({ cols, rows } = trailGrid(W, H));
    for (let i = 0; i < 2; i++) {
      if (tex[i]) g.deleteTexture(tex[i]);
      if (fbo[i]) g.deleteFramebuffer(fbo[i]);
      [tex[i], fbo[i]] = makeTarget(g);
    }
    clearTrail(g);
    origin = Math.floor(window.scrollY / TEXEL) * TEXEL;
  }

  // Build every GL resource. False (and nothing drawn) when WebGL2 is missing or a shader fails.
  function setup(): boolean {
    try {
      const g = canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
      });
      if (!g || g.isContextLost()) return false;
      sim = program(g, SIM);
      draw = program(g, DRAW);
      g.disable(g.BLEND);
      g.disable(g.DEPTH_TEST);
      vao = g.createVertexArray();
      g.bindVertexArray(vao);
      tex = [null, null];
      fbo = [null, null];
      gl = g;
      size(g);
      return true;
    } catch {
      gl = null;
      return false;
    }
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

  // One 60 Hz step. A frame that runs several steps lays its path in equal pieces, so the mark reads the same at any
  // frame rate.
  function step(g: WebGL2RenderingContext, s: Prog, scroll: number, seg: Seg | null, i: number, n: number): void {
    const next = Math.floor(scroll / TEXEL) * TEXEL;
    const shift = (next - origin) / TEXEL;
    origin = next;
    if (!trailOn) return;
    let force = 0;
    let radius = RADIUS;
    let ax = 0;
    let ay = 0;
    let bx = 0;
    let by = 0;
    if (seg) {
      const off = scroll - origin;
      const t0 = i / n;
      const t1 = (i + 1) / n;
      radius = seg.radius;
      force = Math.min(1, seg.len / n / radius) * INK;
      ax = seg.ax + (seg.bx - seg.ax) * t0;
      ay = seg.ay + (seg.by - seg.ay) * t0 + off;
      bx = seg.ax + (seg.bx - seg.ax) * t1;
      by = seg.ay + (seg.by - seg.ay) * t1 + off;
    }
    const src = cur;
    cur = 1 - cur;
    g.bindFramebuffer(g.FRAMEBUFFER, fbo[cur]);
    g.viewport(0, 0, cols, rows);
    g.useProgram(s.p);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, tex[src]);
    g.uniform1i(s.u("uPrev"), 0);
    g.uniform2f(s.u("uSize"), cols, rows);
    g.uniform1f(s.u("uShift"), shift);
    g.uniform2f(s.u("uA"), ax, ay);
    g.uniform2f(s.u("uB"), bx, by);
    g.uniform1f(s.u("uForce"), force);
    g.uniform1f(s.u("uRadius"), radius);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }

  function render(g: WebGL2RenderingContext, d: Prog, scroll: number, now: number): void {
    ringData.fill(0);
    rings = rings.filter((r) => !ringDone(r, now));
    rings.slice(-RINGS).forEach((r, i) => {
      const front = ringAt(r, now);
      if (front) ringData.set(front, i * 4);
    });
    const ratio = canvas.width / W;
    const { pitch, dot } = cellGeometry(dpr);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, canvas.width, canvas.height);
    g.useProgram(d.p);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, tex[cur]);
    g.uniform1i(d.u("uTrail"), 0);
    g.uniform2f(d.u("uSize"), cols, rows);
    g.uniform2f(d.u("uRes"), canvas.width, canvas.height);
    g.uniform1f(d.u("uDpr"), ratio);
    g.uniform1f(d.u("uScroll"), Math.round(scroll * ratio));
    g.uniform1f(d.u("uOrigin"), origin);
    g.uniform1f(d.u("uPitch"), pitch);
    g.uniform1f(d.u("uDot"), dot);
    g.uniform1f(d.u("uTick"), Math.floor(now * TICK) % 4096);
    g.uniform1f(d.u("uTrailOn"), trailOn ? 1 : 0);
    g.uniform4fv(d.u("uRings[0]"), ringData);
    g.drawArrays(g.TRIANGLES, 0, 3);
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
    if (!gl || gl.isContextLost()) return;
    clearTrail(gl);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function frame(ms: number): void {
    raf = 0;
    if (!gl || !sim || !draw) return;
    const now = ms / 1000;
    const dt = last ? Math.min(0.1, now - last) : STEP;
    last = now;
    const scroll = window.scrollY;
    const fixed = fixedSteps(acc, dt);
    acc = fixed.acc;
    if (fixed.n > 0) {
      const seg = take(now);
      for (let i = 0; i < fixed.n; i++) step(gl, sim, scroll, seg, i, fixed.n);
    }
    if (now > aliveUntil && rings.every((r) => ringDone(r, now))) {
      sleep();
      return;
    }
    render(gl, draw, scroll, now);
    raf = requestAnimationFrame(frame);
  }

  function wake(): void {
    if (raf || !gl || document.hidden) return;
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
    if (!gl || gl.isContextLost()) return;
    size(gl);
    if (raf && draw) render(gl, draw, window.scrollY, performance.now() / 1000);
  }

  // A lost context stops everything; preventDefault lets the browser restore it, and restore rebuilds from scratch.
  function onLost(e: Event): void {
    e.preventDefault();
    sleep();
    gl = null;
    from = to = null;
  }

  function onRestored(): void {
    setup();
  }

  function freeGl(): void {
    if (!gl || gl.isContextLost()) return;
    for (const t of tex) gl.deleteTexture(t);
    for (const f of fbo) gl.deleteFramebuffer(f);
    if (sim) gl.deleteProgram(sim.p);
    if (draw) gl.deleteProgram(draw.p);
    if (vao) gl.deleteVertexArray(vao);
  }

  canvas.style.visibility = "hidden";
  if (!setup()) return () => {};

  window.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerout", onOut, { passive: true });
  window.addEventListener("click", onClick, { passive: true });
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    window.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerout", onOut);
    window.removeEventListener("click", onClick);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    sleep();
    freeGl();
    gl = null;
    sim = draw = null;
    vao = null;
    tex = [null, null];
    fbo = [null, null];
    from = to = null;
  };
}
