// Sculpted clay pets built from the same frozen DNA traits as the rest of the site.
// A welded lattice gives the body a smooth silhouette. Blended joint normals and baked occlusion
// make the independently animated arms and feet read as part of the same clay figure.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { dnaTraits, mix, type DnaTraits } from "@/lib/dna";
import { disposeTree, type Kit } from "./kit";
import { petColours } from "./logic";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { smoothstep, clamp } = THREE.MathUtils;

/* ------------------------------------------------------------------ shapes */

/** Radius of a generalised superquadric along unit direction (x,y,z). q: exponent round the waist (xz), p: top to
 *  bottom. bb: half-height below the centre (a flatter base). taper: >0 narrows the top (egg), <0 the bottom. */
interface Shape {
  a: number;
  b: number;
  bb?: number;
  c?: number;
  p?: number;
  q?: number;
  taper?: number;
}

function superR({ a, b, bb = b, c = a, p = 2, q = p, taper = 0 }: Shape) {
  return Object.assign((x: number, y: number, z: number) => {
    const t = 1 - taper * y, A = a * t, C = c * t, B = y >= 0 ? b : bb;
    const h = Math.pow(Math.pow(Math.abs(x / A), q) + Math.pow(Math.abs(z / C), q), p / q);
    return 1 / Math.pow(h + Math.pow(Math.abs(y / B), p), 1 / p);
  }, { ax: [a, (b + bb) / 2, c] });
}

// Cache the welded, warped unit lattice. These templates are CPU-only and never reach a renderer.
const lattices = new Map<number, THREE.BufferGeometry>();
function lattice(N: number) {
  const cached = lattices.get(N);
  if (cached) return cached;
  const box = new THREE.BoxGeometry(2, 2, 2, N, N, N);
  box.deleteAttribute("normal");
  box.deleteAttribute("uv");
  const g = mergeVertices(box);
  box.dispose();
  const p = g.attributes.position, k = Math.PI / 4;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, Math.tan(p.getX(i) * k), Math.tan(p.getY(i) * k), Math.tan(p.getZ(i) * k));
  lattices.set(N, g);
  return g;
}

/** A spherified cube pushed out to radius R(u): N×N quads per face, welded, smooth normals. */
function radialGeo(R: ReturnType<typeof superR>, N: number) {
  const g = lattice(N).clone();
  const p = g.attributes.position, ax = R.ax;
  for (let i = 0; i < p.count; i++) {
    // stretch the direction by the shape's axes first, so long shapes get their vertices along the length, not the caps
    const sx = p.getX(i) * ax[0], sy = p.getY(i) * ax[1], sz = p.getZ(i) * ax[2];
    const l = Math.hypot(sx, sy, sz), ux = sx / l, uy = sy / l, uz = sz / l, r = R(ux, uy, uz);
    p.setXYZ(i, ux * r, uy * r, uz * r);
  }
  g.computeVertexNormals();
  return g;
}

/** A host surface for fillets and face placement: a radial shape round a centre. */
function host(R: ReturnType<typeof superR>, c: THREE.Vector3) {
  const tmp = V(0, 0, 0), sample = V(0, 0, 0);
  const dist = (P: THREE.Vector3) => { tmp.subVectors(P, c); const l = tmp.length() || 1e-6; return l - R(tmp.x / l, tmp.y / l, tmp.z / l); };
  const normal = ({ x, y, z }: THREE.Vector3, out = V(0, 0, 0)) => {
    const e = 1e-3;
    return out.set(
      dist(sample.set(x + e, y, z)) - dist(sample.set(x - e, y, z)),
      dist(sample.set(x, y + e, z)) - dist(sample.set(x, y - e, z)),
      dist(sample.set(x, y, z + e)) - dist(sample.set(x, y, z - e)),
    ).normalize();
  };
  /** Point on the surface along the ray from the centre towards `dir`. */
  const along = (dir: THREE.Vector3) => { const d = dir.clone().normalize(); return c.clone().addScaledVector(d, R(d.x, d.y, d.z)); };
  /** Front surface point at (x, y): the z where the ray from the front meets the shape. */
  const front = (x: number, y: number) => {
    let lo = c.z, hi = c.z + 2;
    const P = V(x, y, 0);
    for (let i = 0; i < 30; i++) { P.z = (lo + hi) / 2; if (dist(P) > 0) hi = P.z; else lo = P.z; }
    P.z = (lo + hi) / 2;
    return { p: P, n: normal(P) };
  };
  /** Side surface point at height y (s = ±1). */
  const side = (s: number, y: number, z = 0) => {
    let lo = c.x, hi = c.x + 2 * s;
    const P = V(0, y, z);
    for (let i = 0; i < 30; i++) { P.x = (lo + hi) / 2; if (dist(P) > 0) hi = P.x; else lo = P.x; }
    return { p: P, n: normal(P) };
  };
  return { dist, normal, along, front, side };
}

/**
 * Fuses a part into a host surface, in place. `geo` is already in the host's space. Vertices closer than k to the host
 * are pushed out along their own normal (a smooth-min skirt) and their normals blend into the host normal.
 */
function fuse(geo: THREE.BufferGeometry, H: ReturnType<typeof host>, k: number, push = 1) {
  const p = geo.attributes.position, n = geo.attributes.normal, P = V(0, 0, 0), N = V(0, 0, 0), HN = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    P.fromBufferAttribute(p, i);
    const d = H.dist(P);
    if (d > k) continue;
    N.fromBufferAttribute(n, i);
    const h = push * Math.pow(k - Math.max(d, 0), 2) / (4 * k) * (d < 0 ? Math.max(0, 1 + d / (0.5 * k)) : 1);
    H.normal(P, HN);
    // only outward-facing skirt vertices move: the buried cap stays buried
    const out = Math.max(0, 1 - Math.abs(N.dot(HN)));
    P.addScaledVector(N, h * out);
    p.setXYZ(i, P.x, P.y, P.z);
    const w = smoothstep(d, -0.005, k);
    N.lerp(HN, 1 - w).normalize();
    n.setXYZ(i, N.x, N.y, N.z);
  }
}

/* --------------------------------------------------------------- colour */

const lin = (hex: string) => new THREE.Color(hex);
/** Clay tone: a little less saturated and a touch warmer than the vinyl palette. */
function clayHex(hex: string, desat = 0.07) {
  const c = new THREE.Color(hex), hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s * (1 - desat), Math.min(0.9, hsl.l * 0.98 + 0.01));
  return mix("#" + c.getHexString(), "#F4E4D2", 0.07);
}

/**
 * Bakes vertex colours: base colour × (ambient occlusion from sphere occluders and the ground) × (lighter top,
 * warmer underside). Occluders: [{ c, r, w, id }]; a part never occludes itself. `toWorld` maps the geometry into
 * the pet's ground space (ground at y = 0).
 */
interface Occluder { c: THREE.Vector3; r: number; w: number; id: string }

function bake(geo: THREE.BufferGeometry, hex: string, occ: Occluder[], id: string, toWorld?: THREE.Matrix4) {
  const p = geo.attributes.position, n = geo.attributes.normal, cnt = p.count;
  const col = new Float32Array(cnt * 3), base = lin(hex);
  const P = V(0, 0, 0), N = V(0, 0, 0), D = V(0, 0, 0), nm = toWorld ? new THREE.Matrix3().getNormalMatrix(toWorld) : null;
  for (let i = 0; i < cnt; i++) {
    P.fromBufferAttribute(p, i); N.fromBufferAttribute(n, i);
    if (toWorld && nm) { P.applyMatrix4(toWorld); N.applyMatrix3(nm).normalize(); }
    let o = 0;
    for (const s of occ) {
      if (s.id === id) continue;
      D.subVectors(s.c, P);
      const d = Math.max(D.length(), s.r * 0.6);
      const cos = Math.max(0, N.dot(D) / d);
      o += s.w * cos * (s.r * s.r) / (d * d);
    }
    // ground: the underside and anything low and facing down
    o += (1 - smoothstep(P.y, 0, 0.32)) * (0.5 - 0.5 * N.y) * 0.85;
    o = Math.min(1, o);
    const top = 1 + 0.1 * Math.max(0, N.y), under = Math.max(0, -N.y) * 0.5;
    col[i * 3] = base.r * top * (1 - o * 0.42) * (1 - under * 0.06);
    col[i * 3 + 1] = base.g * top * (1 - o * 0.5) * (1 - under * 0.12);
    col[i * 3 + 2] = base.b * top * (1 - o * 0.54) * (1 - under * 0.18);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Body-mask attribute: body-local position (w = 1) on the body, zero elsewhere. */
function tagBody(geo: THREE.BufferGeometry, center: THREE.Vector3 | null) {
  const p = geo.attributes.position, a = new Float32Array(p.count * 4);
  if (center) for (let i = 0; i < p.count; i++) { a[i * 4] = p.getX(i) - center.x; a[i * 4 + 1] = p.getY(i) - center.y; a[i * 4 + 2] = p.getZ(i) - center.z; a[i * 4 + 3] = 1; }
  geo.setAttribute("aB", new THREE.BufferAttribute(a, 4));
  return geo;
}

/** Keeps only the attributes the clay material reads, indexed, so every part merges. */
function clean(g: THREE.BufferGeometry) {
  for (const k of Object.keys(g.attributes)) if (!["position", "normal", "color", "aB"].includes(k)) g.deleteAttribute(k);
  if (!g.index) { const m = mergeVertices(g, 1e-6); g.dispose(); g = m; }
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

/* ------------------------------------------------------------- material */

const CLAY_FRAG_HEAD = /* glsl */ `
varying vec4 vB; varying vec3 vObj;
uniform vec4 uBl0; uniform vec4 uBl1; uniform vec3 uBlC; uniform float uBlA; uniform int uPat; uniform vec3 uLite;
float h31(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

/** The shared clay look. Per pet (its uniforms carry the blush spots and pattern); one shader program for all. */
interface ClayFinish {
  blush: THREE.Vector4[];
  blushCol: string;
  blushA: number;
  pat: string;
  lite: string;
}

function clayMaterial({ blush, blushCol, blushA, pat, lite }: ClayFinish) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.82, metalness: 0,
    clearcoat: 0.025, clearcoatRoughness: 0.75, sheen: 0.22, sheenRoughness: 0.85, sheenColor: new THREE.Color("#FFF1E6"),
    envMapIntensity: 0.63,
  });
  const u = {
    uBl0: { value: new THREE.Vector4(0, 0, 0, 0) }, uBl1: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBlC: { value: lin(blushCol) }, uBlA: { value: blushA }, uPat: { value: pat === "stripes" ? 1 : pat === "spots" ? 2 : 0 },
    uLite: { value: lin(lite) },
  };
  if (blush[0]) u.uBl0.value.copy(blush[0]);
  if (blush[1]) u.uBl1.value.copy(blush[1]);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = "attribute vec4 aB; varying vec4 vB; varying vec3 vObj;\n" +
      s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvB = aB; vObj = position;");
    s.fragmentShader = CLAY_FRAG_HEAD + s.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
      if (vB.w > .5) {
        vec3 q = vB.xyz;
        float bl = (1.0 - smoothstep(0.0, max(uBl0.w, 0.0001), distance(q, uBl0.xyz))) + (1.0 - smoothstep(0.0, max(uBl1.w, 0.0001), distance(q, uBl1.xyz)));
        diffuseColor.rgb = mix(diffuseColor.rgb, uBlC, clamp(bl, 0.0, 1.0) * uBlA);
        float pm = 0.0;
        if (uPat == 1) pm = smoothstep(-.25, .25, sin(q.y * 34.0 + 1.2)) * (1.0 - smoothstep(-.12, -.04, q.y));
        if (uPat == 2) { pm += 1.0 - smoothstep(.07, .09, distance(q, vec3(-.36,-.14,.3))); pm += 1.0 - smoothstep(.045, .062, distance(q, vec3(-.22,-.28,.34)));
                         pm += 1.0 - smoothstep(.06, .08, distance(q, vec3(.38,.2,.24))); pm += 1.0 - smoothstep(.08, .1, distance(q, vec3(.42,-.16,.22))); }
        diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.3 + uLite * 0.08, vec3(1.0)), clamp(pm, 0.0, 1.0) * .75);
      }
      diffuseColor.rgb *= mix(0.93, 1.04, vnoise(vObj * 11.0 + vec3(8.7)));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {
        // clay micro-bump: soft fingertip dents plus a fine grain, faded out once a dent is smaller than a pixel or two
        vec3 o = vObj * 21.0;
        float fw = length(fwidth(vObj)) * 21.0;
        float fade = 1.0 - smoothstep(0.18, 0.6, fw);
        float hgt = (vnoise(o * .68) * 0.0026 + vnoise(o * 3.7 + 7.1) * 0.0007 * (1.0 - smoothstep(0.05, 0.16, fw))) * fade;
        vec3 sp = - vViewPosition;
        vec3 sx = dFdx(sp), sy = dFdy(sp);
        vec2 dh = vec2(dFdx(hgt), dFdy(hgt));
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1) * faceDirection;
        vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
        normal = normalize(abs(det) * normal - grad);
      }`);
  };
  m.customProgramCacheKey = () => "clay-p1";
  return m;
}

/** Eye: a dark glossy dome with one big and one small painted catchlight (and a pupil a shade darker). */
function eyeTexture(tint: string, visor: boolean) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  if (visor) {
    g.fillStyle = tint; g.fillRect(0, 0, 128, 128);
    g.fillStyle = "rgba(255,255,255,.95)";
    g.beginPath(); g.ellipse(46, 44, 15, 12, -0.4, 0, Math.PI * 2); g.fill();
  } else {
    const bg = g.createLinearGradient(0, 0, 0, 128);
    bg.addColorStop(0, "#0E0F18"); bg.addColorStop(0.7, mix("#15161F", tint, 0.07)); bg.addColorStop(1, mix("#1D1F2B", tint, 0.14));
    g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
    const pu = g.createRadialGradient(66, 72, 0, 66, 72, 40); // a soft pupil, no ring
    pu.addColorStop(0, "rgba(2,2,8,.6)"); pu.addColorStop(1, "rgba(2,2,8,0)");
    g.fillStyle = pu; g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#FFFFFF";
    g.beginPath(); g.ellipse(47, 43, 14, 12, -0.5, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.75;
    g.beginPath(); g.arc(82, 85, 5, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

/** Front-facing dome with planar UVs, so a painted eye maps flat onto it. */
function eyeDome() {
  const g = new THREE.SphereGeometry(1, 32, 22);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.5 + 0.5, p.getY(i) * 0.5 + 0.5);
  return g;
}

/* ------------------------------------------------------------ body kinds */

// half-width a, half-height above / below the centre b / bb, half-depth c, exponents and taper; sit: body bottom height
const BODIES: Record<string, Shape & Required<Pick<Shape, "bb" | "c">>> = {
  square: { a: 0.53, b: 0.45, bb: 0.43, c: 0.47, p: 2.9, q: 3 },
  round: { a: 0.55, b: 0.47, bb: 0.41, c: 0.5, p: 2, q: 2 },
  capsule: { a: 0.42, b: 0.56, bb: 0.52, c: 0.41, p: 2.85, q: 2 },
  tv: { a: 0.64, b: 0.42, bb: 0.4, c: 0.43, p: 3.4, q: 3.7 },
  egg: { a: 0.47, b: 0.58, bb: 0.46, c: 0.45, p: 2, q: 2, taper: 0.17 },
};
const SIT = 0.09; // body bottom above the ground: the feet tuck under it

/* ------------------------------------------------------------------ pet */

export interface Pet {
  t: DnaTraits;
  root: THREE.Group; hop: THREE.Group; squash: THREE.Group; turn: THREE.Group;
  eyeMeshes: THREE.Mesh[]; eyeSY: number[]; eTex: THREE.Texture; arms: THREE.Group[]; shadow: THREE.Mesh;
  yaw: number; pitch: number; look: THREE.Vector2; blinkAt: number; blink: number;
  sq: number; sqv: number; y: number; vy: number; s: number; headY: number;
  delay: number; grow: number; dropping: boolean; kicked: boolean; leaving: number; done: boolean;
}

export interface PetOptions {
  segments?: number;
  version?: number;
}

/** Builds a clay pet with a shared blink axis and independently posed arms. */
export function makePet(kit: Kit, seed: string, hint = "", { segments = 28, version = 1 }: PetOptions = {}): Pet {
  const t = dnaTraits(seed, hint, version);
  const K = petColours(t);
  const segmentsForBody = Number.isFinite(segments) ? clamp(Math.round(segments), 12, 28) : 28;
  const col = { body: clayHex(K.body), base: clayHex(K.base), ink: mix(K.ink, "#120E18", 0.5) };

  const root = new THREE.Group(), hop = new THREE.Group(), squash = new THREE.Group(), turn = new THREE.Group();
  root.add(hop); hop.add(squash); squash.add(turn);
  const shadow = kit.blob(1.15, 0.95, 0.34);
  root.add(shadow);

  // ---- body shape
  const B = BODIES[t.body] ?? BODIES.square;
  const R = superR(B);
  const w = 2 * B.a, h = B.b + B.bb, by = SIT + B.bb;
  const C = V(0, by, 0);
  const H = host(R, C);
  const top = by + B.b;
  const tv = t.body === "tv";

  // face layout
  const cyc = t.eyes === "cyclops", vis = t.eyes === "visor", sleepy = t.eyes === "sleepy";
  const sp = w * (t.body === "capsule" ? 0.228 : t.body === "tv" ? 0.2 : 0.206);
  const ey = by + h * (t.body === "egg" ? -0.02 : 0.02);
  const rx = (cyc ? 1.38 : 1) * w * (t.body === "capsule" ? 0.13 : t.body === "tv" ? 0.103 : 0.111), ry = rx * 1.12;
  const xs = cyc ? [0] : [-sp, sp];
  const eyeHits = xs.map((x) => H.front(x, ey));

  const parts: { g: THREE.BufferGeometry; hex: string; id: string; body: boolean }[] = [];
  const occ: Occluder[] = [];
  const add = (g: THREE.BufferGeometry, hex: string, id: string, body = false) => { parts.push({ g, hex, id, body }); };
  const place = (g: THREE.BufferGeometry, pos: THREE.Vector3, quat?: THREE.Quaternion, scale?: THREE.Vector3) => {
    const m = new THREE.Matrix4().compose(pos, quat ?? new THREE.Quaternion(), scale ?? V(1, 1, 1));
    return g.applyMatrix4(m);
  };
  const facing = (n: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n);
  const ball = (r: number, n = 10) => radialGeo(superR({ a: r, b: r }), n);

  // ---- body, with shallow eye sockets pressed in (vis: a band, no sockets)
  const bodyG = radialGeo(R, segmentsForBody);
  bodyG.translate(C.x, C.y, C.z);
  if (!vis && !tv) {
    const p = bodyG.attributes.position, P = V(0, 0, 0);
    const depth = rx * (sleepy ? 0.06 : 0.2), rs = rx * 1.2; // sleepy: a shallow socket, or the lid's top shows
    for (let i = 0; i < p.count; i++) {
      P.fromBufferAttribute(p, i);
      if (P.z < C.z) continue;
      let dsp = 0;
      for (const e of eyeHits) {
        const dx = (P.x - e.p.x) / rs, dy = (P.y - e.p.y) / (rs * 1.12), d = Math.hypot(dx, dy);
        dsp += -depth * Math.exp(-d * d * 1.9) + depth * 0.22 * Math.exp(-((d - 1.05) ** 2) / 0.05);
      }
      if (Math.abs(dsp) > 1e-5) { const n = H.normal(P); P.addScaledVector(n, dsp); p.setXYZ(i, P.x, P.y, P.z); }
    }
    bodyG.computeVertexNormals();
  }
  add(bodyG, col.body, "body", true);
  occ.push({ c: C, r: Math.min(B.a, B.b, B.c) * 0.92, w: 0.55, id: "body" });

  if (tv) {
    const sw = B.a * 0.8, sh = B.b * 0.78, cy = by + h * 0.0;
    const scr = radialGeo(superR({ a: sw, b: sh, c: 0.05, p: 4, q: 4 }), 18);
    const p = scr.attributes.position, P = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      P.fromBufferAttribute(p, i);
      const f = H.front(P.x, P.y + cy);
      p.setXYZ(i, P.x, P.y + cy, f.p.z - 0.018 + P.z * 0.75); // a soft raised panel; its rim stays buried
    }
    scr.computeVertexNormals();
    add(scr, mix(K.screen, "#F6EFE6", 0.3), "screen");
  }

  // ---- eyes: one merged mesh, origin on the eye line, so choreo's scale.y blink squashes both
  const eyeO = V(0, ey, eyeHits.reduce((s, e) => s + e.p.z, 0) / eyeHits.length);
  const eyeGeos: THREE.BufferGeometry[] = [];
  for (const e of eyeHits) {
    const n = e.n;
    if (vis) {
      const g = eyeDome();
      // The visor extends up to 0.05 units in front of the host surface. Keep the eye above it.
      place(g, e.p.clone().addScaledVector(n, 0.052).sub(eyeO), facing(n), V(rx * 0.62, ry * 0.5, rx * 0.1));
      eyeGeos.push(g);
    } else {
      const g = eyeDome();
      const rz = rx * 0.4;
      place(g, e.p.clone().addScaledVector(n, -rz * 0.42).sub(eyeO), facing(n), V(rx, ry, rz));
      eyeGeos.push(g);
      if (sleepy) {
        // heavy lid: a body-colour cap over the top of the eye, a little bigger so it reads as a fold of clay
        // a fold of clay: the eye's own ellipsoid, a touch bigger, top cap only, so it hugs the eye
        const lid = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.4);
        place(lid, e.p.clone().addScaledVector(n, -rz * 0.42), facing(n), V(rx * 1.05, ry * 1.05, rz * 1.12));
        add(lid, col.body, "lid");
      }
    }
  }
  const eyeG = mergeGeometries(eyeGeos);
  eyeGeos.forEach((g) => g.dispose());
  const eTex = eyeTexture(vis ? mix(K.visorEye, col.body, 0.25) : col.base, vis);
  const eyeMat = vis
    ? new THREE.MeshStandardMaterial({ map: eTex, emissiveMap: eTex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.45 })
    : new THREE.MeshStandardMaterial({ map: eTex, emissiveMap: eTex, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.54, envMapIntensity: 0.11 });
  const eyeMesh = new THREE.Mesh(eyeG, eyeMat);
  eyeMesh.position.copy(eyeO);
  eyeMesh.castShadow = false;
  eyeMesh.receiveShadow = true;
  if (vis) {
    // visor: a soft dark clay band across the face, pressed on
    const hb = H.front(0, ey);
    const band = radialGeo(superR({ a: sp + rx + 0.045, b: ry + 0.035, c: 0.05, p: 3, q: 3 }), 16);
    // bend it round the face: push each vertex onto the body surface plus its own depth
    const p = band.attributes.position, P = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      P.fromBufferAttribute(p, i);
      const f = H.front(P.x, P.y + hb.p.y);
      p.setXYZ(i, P.x, P.y + hb.p.y, f.p.z + 0.02 + P.z * 0.6);
    }
    band.computeVertexNormals();
    add(band, mix(K.visor, col.base, 0.25), "visor");
  }

  // Soft raised brows give the clear-eyed faces an expression even in the still portrait.
  if (!tv && !vis && !sleepy) {
    for (const x of xs) {
      const y = ey + ry * 1.47;
      const points = [H.front(x - rx * 0.46, y).p, H.front(x, y + ry * 0.19).p, H.front(x + rx * 0.46, y).p];
      const curve = new THREE.CatmullRomCurve3(points);
      add(new THREE.TubeGeometry(curve, 12, 0.014, 8, false), mix(col.body, col.base, 0.35), "brow");
    }
  }

  // ---- mouth: a small rolled-clay smile
  {
    const my = ey - ry - h * (cyc ? 0.08 : 0.1);
    const m = H.front(0, my);
    const g = new THREE.TorusGeometry(0.056, 0.01, 12, 32, Math.PI * 0.78);
    g.rotateZ(Math.PI + Math.PI * 0.11);
    place(g, m.p.clone().addScaledVector(m.n, -0.005), facing(m.n)); // half sunk: an engraved line, not a hook
    add(g, col.ink, "mouth");
  }

  // ---- arms: mitten hands on a shoulder pivot, filleted into the body at rest
  const arms: { pivot: THREE.Group; g: THREE.BufferGeometry; s: number }[] = [];
  const ARM = { a: 0.088, b: 0.15, c: 0.082, p: 2.1, taper: 0.22 };
  const armGeoFor = (s: number) => {
    const g = radialGeo(superR(ARM), 12);
    g.translate(0, -0.11, 0);
    const th = radialGeo(superR({ a: 0.03, b: 0.04, c: 0.03 }), 7);
    th.rotateX(0.7);
    th.translate(-s * 0.035, -0.18, 0.082);
    fuse(th, host(superR(ARM), V(0, -0.11, 0)), 0.03);
    const m = mergeGeometries([clean(g), clean(th)]);
    g.dispose(); th.dispose();
    return m;
  };
  for (const s of [-1, 1]) {
    const hs = H.side(s, by - h * 0.12, 0.04);
    const pivot = new THREE.Group();
    pivot.position.copy(hs.p).addScaledVector(hs.n, -0.035);
    pivot.rotation.z = s * 0.55;
    turn.add(pivot);
    pivot.updateMatrix();
    const g = armGeoFor(s);
    // fillet in pet space at the rest pose, then back to the pivot's space
    const inv = pivot.matrix.clone().invert();
    g.applyMatrix4(pivot.matrix);
    fuse(g, H, 0.07);
    occ.push({ c: V(0, -0.11, 0).applyMatrix4(pivot.matrix), r: 0.08, w: 0.6, id: "arm" + s });
    g.applyMatrix4(inv);
    arms.push({ pivot, g, s });
  }

  // ---- feet: round, a shade deeper, tucked under and fused
  const feet: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const g = radialGeo(superR({ a: 0.125, b: 0.084, bb: 0.07, c: 0.155, p: 2.2 }), 11);
    g.translate(s * w * 0.23, 0.07, 0.085);
    fuse(g, H, 0.05);
    feet.push(g);
    occ.push({ c: V(s * w * 0.23, 0.06, 0.085), r: 0.11, w: 0.7, id: "foot" + s });
  }

  // ---- antenna: a clay collar fused onto the head, a rolled stalk, a ball
  const A0 = H.along(V(0, 1, 0));
  const stalk = (pts: THREE.Vector3[], r = 0.021) => {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, r, 10, false);
    const cap = ball(r, 4); cap.translate(pts[pts.length - 1].x, pts[pts.length - 1].y, pts[pts.length - 1].z);
    return [g, cap];
  };
  const collar = () => {
    const g = radialGeo(superR({ a: 0.07, b: 0.035, c: 0.07 }), 9);
    g.translate(A0.x, A0.y - 0.005, A0.z);
    fuse(g, H, 0.04);
    add(g, col.body, "collar");
  };
  const bulb = (P: THREE.Vector3, r: number, hex = col.base) => { const g = ball(r, 10); g.translate(P.x, P.y, P.z); add(g, hex, "bulb"); occ.push({ c: P, r, w: 0.3, id: "bulb" }); };
  const addStalk = (pts: THREE.Vector3[], r = 0.021, hex = col.base) => {
    for (const g of stalk(pts, r)) add(g, hex, "stalk");
  };
  const at = (x: number, y: number, z = 0) => V(A0.x + x, A0.y + y, A0.z + z);
  switch (t.ant) {
    case "ball":
      collar();
      addStalk([at(0, 0), at(0, 0.11), at(0, 0.2)]);
      bulb(at(0, 0.25), 0.065);
      break;
    case "coil": {
      collar();
      const pts = [];
      for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 5; pts.push(at(Math.cos(a) * 0.04, 0.02 + (i / 40) * 0.19, Math.sin(a) * 0.04)); }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 110, 0.015, 8, false);
      add(g, col.base, "coil");
      bulb(at(0, 0.26), 0.055);
      break;
    }
    case "twin":
      for (const s of [-1, 1]) {
        const b0 = H.along(V(s * 0.28, 1, 0));
        const g = radialGeo(superR({ a: 0.055, b: 0.03, c: 0.055 }), 8);
        g.translate(b0.x, b0.y - 0.005, b0.z);
        fuse(g, H, 0.035);
        add(g, col.body, "collar");
        addStalk([b0, V(b0.x + s * 0.04, b0.y + 0.1, 0), V(b0.x + s * 0.09, b0.y + 0.18, 0)], 0.019);
        bulb(V(b0.x + s * 0.1, b0.y + 0.22, 0), 0.05);
      }
      break;
    case "sprout": {
      collar();
      addStalk([at(0, 0), at(0.01, 0.08), at(0, 0.15)], 0.02, clayHex("#3CC497"));
      for (const s of [-1, 1]) {
        const g = radialGeo(superR({ a: 0.1, b: 0.03, c: 0.06, taper: 0 }), 9);
        g.rotateZ(s * 0.45);
        g.translate(s * 0.085, 0.175 + (s > 0 ? 0.025 : 0), 0);
        g.translate(A0.x, A0.y, A0.z);
        add(g, clayHex(s < 0 ? "#6FDDB3" : "#3CC497"), "leaf");
      }
      break;
    }
    case "bolt": {
      // a rolled clay lightning bolt: three thick strokes, soft ends
      collar();
      const pts = [at(0.0, 0.02), at(0.045, 0.1), at(-0.035, 0.14), at(0.03, 0.24)];
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.05), 48, 0.026, 12, false);
      add(g, clayHex("#FFC93C", 0.05), "bolt");
      const cap = ball(0.026, 5);
      cap.translate(pts[3].x, pts[3].y, pts[3].z);
      add(cap, clayHex("#FFC93C", 0.05), "bolt");
      break;
    }
  }

  // ---- accessories (same clay)
  const sideAt = (y: number) => H.side(1, y).p.x;
  const ringAt = (y: number, out: number, r: number, hex: string, id: string) => {
    // a rolled ring that follows the body's own cross-section at height y
    const pts = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      let lo = 0, hi = 1.5;
      const P = V(0, y, 0);
      for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; P.set(dx * m, y, dz * m); if (H.dist(P) > 0) hi = m; else lo = m; }
      pts.push(V(dx * (lo + out), y, dz * (lo + out)));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, r, 12, true);
    add(g, hex, id);
    return pts;
  };
  switch (t.acc) {
    case "headphones": {
      const hp = clayHex("#3B3F66", 0.05), half = sideAt(ey);
      const arc = [];
      for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; arc.push(V(Math.cos(a) * (half + 0.035), ey + Math.sin(a) * (top - ey + 0.04), -0.02)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 72, 0.03, 12, false), hp, "hpband");
      for (const s of [-1, 1]) {
        const cup = radialGeo(superR({ a: 0.06, b: 0.125, c: 0.115, p: 2.6 }), 10);
        cup.translate(s * (half + 0.035), ey, -0.02);
        add(cup, hp, "cup");
        const pad = radialGeo(superR({ a: 0.03, b: 0.085, c: 0.08 }), 8);
        pad.translate(s * (half + 0.1), ey, -0.02);
        add(pad, col.body, "pad");
      }
      break;
    }
    case "glasses": {
      const fm = clayHex("#2C2F4A", 0.05);
      for (const e of eyeHits) {
        const g = new THREE.TorusGeometry(ry * 1.28, 0.017, 10, 48);
        place(g, e.p.clone().addScaledVector(e.n, vis ? 0.06 : rx * 0.22), facing(e.n));
        add(g, fm, "rim");
      }
      if (!cyc) {
        const g = new THREE.TorusGeometry(Math.max(0.02, sp - ry * 1.28), 0.014, 8, 20, Math.PI);
        const f = H.front(0, ey + 0.02);
        place(g, f.p.clone().addScaledVector(f.n, vis ? 0.06 : rx * 0.22), facing(f.n));
        add(g, fm, "bridge");
      }
      break;
    }
    case "bow": {
      const pk = clayHex("#F57FA8", 0.1), hb = H.along(V(w * 0.38, 1, 0.1));
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), H.normal(hb));
      const holder = new THREE.Matrix4().compose(hb.clone().addScaledVector(H.normal(hb), 0.03), q, V(1, 1, 1)).multiply(new THREE.Matrix4().makeRotationZ(-0.25));
      for (const s of [-1, 1]) {
        const g = radialGeo(superR({ a: 0.06, b: 0.1, c: 0.045, taper: 0.45 }), 10);
        g.rotateZ(s * Math.PI / 2 + s * 0.3);
        g.translate(s * 0.085, 0.01, 0);
        g.applyMatrix4(holder);
        add(g, pk, "lobe");
      }
      const knot = ball(0.042, 8);
      knot.applyMatrix4(holder);
      add(knot, clayHex("#D9557F", 0.1), "knot");
      break;
    }
    case "cap": {
      const cc = col.base;
      const dome = radialGeo(superR({ a: w * 0.44, b: 0.2, bb: 0.2, c: B.c * 0.92, p: 2.2 }), 16);
      dome.translate(0, top - 0.07, -0.01);
      add(dome, cc, "dome");
      const brim = radialGeo(superR({ a: w * 0.3, b: 0.022, c: 0.17, p: 2.4 }), 14);
      brim.translate(0, top - 0.06, B.c * 0.72);
      add(brim, mix(cc, "#2A2030", 0.12), "brim");
      const btn = ball(0.035, 6);
      btn.translate(0, top + 0.13, -0.01);
      add(btn, mix(cc, "#2A2030", 0.12), "btn");
      break;
    }
    case "scarf": {
      const sc = clayHex("#F26A9A", 0.12), sy = ey - ry - h * 0.21;
      const pts = ringAt(sy, 0.012, 0.046, sc, "scarf");
      const p0 = pts.reduce((b, p) => (p.z + p.x * 0.5 > b.z + b.x * 0.5 ? p : b), pts[0]);
      const tail = radialGeo(superR({ a: 0.055, b: Math.min(0.1, (sy - 0.04) * 0.55), c: 0.026, p: 2.6, taper: -0.15 }), 10);
      tail.rotateZ(0.22);
      tail.translate(p0.x + 0.02, sy - Math.min(0.08, (sy - 0.04) * 0.45), p0.z + 0.04);
      add(tail, clayHex("#D9557F", 0.12), "tail");
      break;
    }
    case "chain": {
      const gold = clayHex("#E7B54E", 0.05);
      for (let i = 0; i <= 14; i++) {
        const k = i / 14, x = -w * 0.3 + k * w * 0.6, y = by - h * 0.26 - Math.sin(k * Math.PI) * h * 0.1;
        const f = H.front(x, y);
        const g = ball(0.021, 5); g.translate(f.p.x + f.n.x * 0.016, f.p.y + f.n.y * 0.016, f.p.z + f.n.z * 0.016);
        add(g, gold, "bead");
      }
      const f = H.front(0, by - h * 0.36 - 0.07);
      const coin = radialGeo(superR({ a: 0.055, b: 0.055, c: 0.018 }), 10);
      place(coin, f.p.clone().addScaledVector(f.n, 0.022), facing(f.n));
      add(coin, clayHex("#F0C766", 0.05), "coin");
      break;
    }
    case "band": {
      const sy = top - 0.16;
      ringAt(sy, 0.005, 0.034, "#EEEAE4", "band");
      const f = H.front(0, sy);
      const badge = radialGeo(superR({ a: 0.072, b: 0.072, c: 0.026, p: 3.2 }), 10);
      place(badge, f.p.clone().addScaledVector(f.n, 0.03), facing(f.n));
      add(badge, "#FBF8F4", "badge");
      // A heart, never a red cross on white: that is the protected Red Cross emblem.
      for (const s of [-1, 1]) {
        const lobe = ball(0.022, 6);
        lobe.translate(s * 0.017, 0.008, 0);
        place(lobe, f.p.clone().addScaledVector(f.n, 0.054), facing(f.n));
        add(lobe, clayHex("#E0504A", 0.05), "heart");
      }
      const tip = radialGeo(superR({ a: 0.026, b: 0.03, c: 0.016, taper: -0.6 }), 6);
      tip.translate(0, -0.012, 0);
      place(tip, f.p.clone().addScaledVector(f.n, 0.054), facing(f.n));
      add(tip, clayHex("#E0504A", 0.05), "heart");
      break;
    }
    case "ears": {
      // The legacy accessory key now draws clay side sensors on the robot shell.
      for (const s of [-1, 1]) {
        const { p, n } = H.side(s, by + h * 0.15, 0.15);
        const q = facing(n);
        const g = radialGeo(superR({ a: 0.091, b: 0.115, c: 0.092, p: 2.3 }), 12);
        place(g, p.clone().addScaledVector(n, -0.027), q);
        fuse(g, H, 0.045, 0.6);
        add(g, mix(col.body, col.base, 0.42), "sensor");
        const cap = radialGeo(superR({ a: 0.057, b: 0.073, c: 0.026 }), 9);
        place(cap, p.clone().addScaledVector(n, 0.049), q);
        add(cap, mix(col.body, "#F4E4D2", 0.36), "sensorCap");
      }
      break;
    }
  }

  // ---- bake colour + AO, tag the body, build meshes
  const clay = clayMaterial({
    blush: !tv || t.pat === "blush" ? [-1, 1].map((s) => {
      const f = H.front(s * (sp + rx * 0.95), ey - ry * 1.02);
      return new THREE.Vector4(f.p.x - C.x, f.p.y - C.y, f.p.z - C.z, 0.095);
    }) : [],
    blushCol: mix(K.body, "#F77D85", 0.55), blushA: t.pat === "blush" ? 0.53 : 0.23,
    pat: t.pat, lite: mix(col.body, "#FFFFFF", 0.42),
  });
  const staticParts = parts.map(({ g, hex, id, body }) => {
    bake(g, hex, occ, id);
    return clean(tagBody(g, body ? C : null));
  });
  const bodyMesh = new THREE.Mesh(mergeGeometries(staticParts), clay);
  staticParts.forEach((g) => g.dispose());
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  turn.add(bodyMesh, eyeMesh);
  for (const a of arms) {
    bake(a.g, col.body, occ, "arm" + a.s, a.pivot.matrix);
    tagBody(a.g, null);
    const m = new THREE.Mesh(clean(a.g), clay);
    m.castShadow = true; m.receiveShadow = true;
    a.pivot.add(m);
  }
  const footParts = feet.map((g, i) => clean(tagBody(bake(g, col.base, occ, `foot${i ? 1 : -1}`), null)));
  const footMesh = new THREE.Mesh(mergeGeometries(footParts), clay);
  footParts.forEach((g) => g.dispose());
  footMesh.castShadow = true;
  footMesh.receiveShadow = true;
  squash.add(footMesh);

  return {
    t, root, hop, squash, turn, eyeMeshes: [eyeMesh], eyeSY: [1], eTex, arms: arms.map((a) => a.pivot), shadow,
    yaw: 0, pitch: 0, look: new THREE.Vector2(), blinkAt: 1 + Math.random() * 3, blink: 0,
    sq: 0, sqv: 0, y: 0, vy: 0, s: 1, headY: top + 0.3,
    delay: 0, grow: 1, dropping: false, kicked: false, leaving: 0, done: false,
  };
}

/** Frees the pet's GPU resources and leaves kit-owned geometry and textures available to the scene. */
export function disposePet(pet: Pet, kit: Kit) {
  pet.root.removeFromParent();
  disposeTree(pet.root, kit);
}
