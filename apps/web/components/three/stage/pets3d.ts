// The vinyl-toy version of the DNA chibi: same traits as the SVG pet (lib/dna.ts), built from primitives.
// Face parts are placed by raycasting onto the body surface. Static parts are merged per material afterwards.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { dnaTraits, mix, type DnaTraits } from "@/lib/dna";
import { disposeTree, materials, mergeStatic, mesh, type Kit } from "./kit";
import { petColours } from "./logic";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const Z = V(0, 0, 1);
type Hit = { p: THREE.Vector3; n: THREE.Vector3 };

const ray = new THREE.Raycaster();
function hitOn(m: THREE.Mesh, o: THREE.Vector3, d: THREE.Vector3): Hit {
  ray.set(o.clone().add(V(0.0013, 0, 0.0011)), d.clone().normalize()); // nudge off lathe/sphere poles, where a ray can slip between degenerate triangles
  const h = ray.intersectObject(m, false)[0];
  if (!h || !h.face) return { p: o.clone(), n: d.clone().negate() };
  return { p: h.point, n: h.face.normal.clone().transformDirection(m.matrixWorld) };
}
const stick = <T extends THREE.Object3D>(obj: T, h: Hit, out = 0): T => {
  obj.position.copy(h.p).addScaledVector(h.n, out);
  obj.quaternion.setFromUnitVectors(Z, h.n);
  return obj;
};

// Stripes and spots: a small patch on the body material, in object space.
function patterned(mat: THREE.MeshPhysicalMaterial, kind: string, lite: string) {
  if (kind !== "stripes" && kind !== "spots") return mat;
  const f =
    kind === "stripes"
      ? "float pm = smoothstep(-.2, .2, sin((vP.y + .5) * 42.0)) * (1.0 - smoothstep(-.17, -.12, vP.y));"
      : "float pm = 0.0; pm += 1.0 - smoothstep(.085, .1, distance(vP, vec3(-.34,-.18,.32))); pm += 1.0 - smoothstep(.05, .065, distance(vP, vec3(-.2,-.3,.34))); pm += 1.0 - smoothstep(.07, .085, distance(vP, vec3(.36,.22,.24))); pm += 1.0 - smoothstep(.09, .105, distance(vP, vec3(.4,-.16,.26)));";
  mat.onBeforeCompile = (s) => {
    s.uniforms.uLite = { value: new THREE.Color(lite) };
    s.vertexShader = "varying vec3 vP;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    s.fragmentShader =
      "uniform vec3 uLite; varying vec3 vP;\n" +
      s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${f}\ndiffuseColor.rgb = mix(diffuseColor.rgb, uLite, clamp(pm, 0.0, 1.0) * .5);`);
  };
  mat.customProgramCacheKey = () => "pat-" + kind;
  return mat;
}

function bodyGeo(kind: string): { g: THREE.BufferGeometry; w: number; h: number } {
  switch (kind) {
    case "round": return { g: new THREE.SphereGeometry(0.5, 56, 40).scale(1.04, 0.9, 0.92), w: 1.04, h: 0.9 };
    case "capsule": return { g: new THREE.CapsuleGeometry(0.4, 0.26, 16, 40).scale(1, 1, 0.92), w: 0.8, h: 1.06 };
    case "tv": return { g: new RoundedBoxGeometry(1.18, 0.82, 0.78, 7, 0.27), w: 1.18, h: 0.82 };
    case "egg": {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 40; i++) {
        const a = -Math.PI / 2 + (i / 40) * Math.PI;
        pts.push(new THREE.Vector2(Math.max(0.0001, 0.45 * Math.cos(a) * (1 - 0.14 * Math.sin(a))), 0.52 * Math.sin(a)));
      }
      return { g: new THREE.LatheGeometry(pts, 56), w: 0.9, h: 1.04 };
    }
    default: return { g: new RoundedBoxGeometry(1.02, 0.88, 0.84, 7, 0.35), w: 1.02, h: 0.88 };
  }
}

export interface Pet {
  t: DnaTraits;
  root: THREE.Group; hop: THREE.Group; squash: THREE.Group; turn: THREE.Group;
  eyeMeshes: THREE.Mesh[]; eyeSY: number[]; eTex: THREE.Texture; arms: THREE.Group[]; shadow: THREE.Mesh;
  yaw: number; pitch: number; look: THREE.Vector2; blinkAt: number; blink: number;
  sq: number; sqv: number; y: number; vy: number; s: number; headY: number;
  delay: number; grow: number; dropping: boolean; kicked: boolean; leaving: number; done: boolean;
}

export function makePet(kit: Kit, seed: string, hint = ""): Pet {
  const t = dnaTraits(seed, hint, 1);
  const K = petColours(t);
  const { body: c, base: c2 } = K;
  const M = materials();
  const root = new THREE.Group(), hop = new THREE.Group(), squash = new THREE.Group(), turn = new THREE.Group();
  root.add(hop); hop.add(squash); squash.add(turn);
  const shadow = kit.blob(1.3, 1.0, 0.42);
  root.add(shadow);

  const { g, w, h } = bodyGeo(t.body);
  const by = 0.19 + h / 2;
  const body = mesh(g, patterned(M.vinyl(c, {}, true), t.pat, K.lite));
  body.position.y = by;
  turn.add(body);
  body.updateMatrixWorld(true);

  const face = new THREE.Group();
  turn.add(face);
  const tv = t.body === "tv";
  if (tv) { // pale screen inset: the face lives on it
    const scr = mesh(new RoundedBoxGeometry(0.92, 0.6, 0.1, 5, 0.16), M.vinyl(K.screen, { roughness: 0.25, clearcoat: 1 }), false);
    stick(scr, hitOn(body, V(0, by, 3), V(0, 0, -1)), -0.025);
    face.add(scr);
  }
  const front = (x: number, y: number) => {
    const hh = hitOn(body, V(x, y, 3), V(0, 0, -1));
    if (tv) { hh.p.z += 0.03; hh.n.set(0, 0, 1); }
    return hh;
  };

  // eyes
  const cyc = t.eyes === "cyclops", vis = t.eyes === "visor";
  const sp = w * (t.body === "capsule" ? 0.23 : 0.215), ey = by - h * 0.01;
  const rx = (cyc ? 1.4 : 1) * w * (t.body === "capsule" ? 0.135 : 0.118), ry = rx * 1.16;
  const eyes = new THREE.Group();
  face.add(eyes);
  const eTex = kit.eyeTexture(c, c2);
  eTex.wrapS = eTex.wrapT = THREE.ClampToEdgeWrapping;
  const xs = cyc ? [0] : [-sp, sp];
  const eyeMeshes: THREE.Mesh[] = [];
  if (vis) {
    const hb = front(0, ey);
    const band = mesh(new RoundedBoxGeometry(2 * (sp + rx + 0.07), 2 * ry + 0.09, 0.16, 5, ry * 0.7), new THREE.MeshPhysicalMaterial({ color: K.visor, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 }), false);
    stick(band, hb, -0.035);
    eyes.add(band);
    const vMat = new THREE.MeshBasicMaterial({ color: K.visorEye });
    for (const x of xs) {
      const e = new THREE.Mesh(kit.eyeGeo, vMat);
      e.scale.set(rx * 0.78, ry * 0.8, 0.02);
      e.position.set(x + hb.p.x, ey, hb.p.z + 0.05);
      eyes.add(e);
      eyeMeshes.push(e);
    }
  } else {
    const eMat = new THREE.MeshPhysicalMaterial({ map: eTex, emissiveMap: eTex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 });
    for (const x of xs) {
      const he = front(x, ey);
      const e = new THREE.Mesh(kit.eyeGeo, eMat);
      e.scale.set(rx, ry, rx * 0.42);
      stick(e, he, -rx * 0.12);
      eyes.add(e);
      eyeMeshes.push(e);
      if (t.eyes === "sleepy") { // heavy lid: a cap of body colour over the top of the eye
        const l = mesh(new THREE.SphereGeometry(1.08, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.36), M.vinyl(c), false);
        l.scale.set(rx, ry, rx * 0.5);
        l.rotation.x = Math.PI / 2;
        const holder = stick(new THREE.Group(), he, -rx * 0.1);
        holder.add(l);
        eyes.add(holder);
      }
    }
  }
  // mouth: a small smile
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 24, Math.PI), M.std(K.ink));
  stick(mouth, front(0, ey - ry - h * 0.1), 0.002);
  mouth.rotateZ(Math.PI);
  face.add(mouth);
  // cheeks
  if (t.pat === "blush" || !tv) {
    const ckMat = new THREE.MeshBasicMaterial({ map: kit.cheekTex, color: K.cheek, transparent: true, opacity: K.cheekOpacity, depthWrite: false });
    for (const s of [-1, 1]) {
      const ck = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.12), ckMat);
      stick(ck, front(s * (sp + rx * 0.95), ey - ry * 1.05), 0.006);
      face.add(ck);
    }
  }

  // arms: little mittens on a shoulder pivot
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const hs = hitOn(body, V(s * 3, by - h * 0.14, 0.06), V(-s, 0, 0));
    const pivot = new THREE.Group();
    pivot.position.copy(hs.p).add(V(-s * 0.03, 0, 0));
    const arm = mesh(new THREE.CapsuleGeometry(0.075, 0.1, 6, 16), M.vinyl(K.arm), false); // its shadow hides under the body: one shadow-pass call saved per arm
    arm.position.set(s * 0.02, -0.09, 0);
    pivot.add(arm);
    pivot.rotation.z = s * 0.55;
    turn.add(pivot);
    arms.push(pivot);
  }
  // feet
  for (const s of [-1, 1]) {
    const f = mesh(new THREE.SphereGeometry(0.14, 24, 16), M.vinyl(K.foot, { roughness: 0.5 }));
    f.scale.set(1, 0.6, 1.25);
    f.position.set(s * w * 0.22, 0.085, 0.06);
    squash.add(f);
  }

  // antenna
  const top = hitOn(body, V(0, 3, 0), V(0, -1, 0)).p.y;
  const antenna = new THREE.Group();
  antenna.position.y = top - 0.02;
  turn.add(antenna);
  const bulb = (x: number, y: number, r: number) => { const b = mesh(new THREE.SphereGeometry(r, 24, 16), M.vinyl(c2, { roughness: 0.22, clearcoat: 1 })); b.position.set(x, y, 0); return b; };
  const stalk = (x0: number, x1: number, h1: number) => mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(x0, 0, 0), V((x0 + x1) / 2, h1 * 0.6, 0), V(x1, h1, 0)), 12, 0.022, 8, false), M.vinyl(c2));
  const collar = () => { const m = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.05, 24), M.metal("#D8D9E0")); m.position.y = 0.01; return m; };
  switch (t.ant) {
    case "ball": antenna.add(stalk(0, 0, 0.22), bulb(0, 0.27, 0.07), collar()); break;
    case "coil": {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 6; pts.push(V(Math.cos(a) * 0.045, (i / 60) * 0.22, Math.sin(a) * 0.045)); }
      antenna.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.014, 6, false), M.vinyl(c2)), bulb(0, 0.27, 0.06), collar());
      break;
    }
    case "twin": antenna.add(stalk(-0.14, -0.24, 0.2), stalk(0.14, 0.24, 0.2), bulb(-0.24, 0.24, 0.055), bulb(0.24, 0.24, 0.055)); break;
    case "sprout": {
      antenna.add(stalk(0, 0, 0.14), collar());
      for (const s of [-1, 1]) {
        const leaf = mesh(new THREE.SphereGeometry(0.1, 20, 12), M.vinyl(s < 0 ? "#6FDDB3" : "#3CC497"));
        leaf.scale.set(1.25, 0.38, 0.7);
        leaf.position.set(s * 0.1, 0.19 + (s > 0 ? 0.03 : 0), 0);
        leaf.rotation.z = s * 0.5;
        antenna.add(leaf);
      }
      break;
    }
    case "bolt": {
      const s = new THREE.Shape();
      ([[0.035, 0.3], [-0.06, 0.13], [0.0, 0.13], [-0.04, -0.02], [0.085, 0.17], [0.022, 0.17], [0.07, 0.3]] as const).forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
      const bg = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3 });
      bg.translate(-0.01, 0, -0.02);
      antenna.add(mesh(bg, M.vinyl("#FFC93C", { roughness: 0.25 })));
      break;
    }
  }

  // accessories
  const acc = new THREE.Group();
  turn.add(acc);
  const side = hitOn(body, V(3, ey, 0), V(-1, 0, 0)).p.x;
  switch (t.acc) {
    case "headphones": {
      const hp = M.vinyl("#2C3156", { roughness: 0.4 });
      const band = mesh(new THREE.TorusGeometry(side + 0.03, 0.035, 12, 48, Math.PI), hp);
      band.position.y = ey;
      acc.add(band);
      for (const s of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 28).rotateZ(Math.PI / 2), hp);
        cup.position.set(s * (side + 0.03), ey, 0);
        acc.add(cup);
        const pad = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 24).rotateZ(Math.PI / 2), M.vinyl(c));
        pad.position.set(s * (side + 0.09), ey, 0);
        acc.add(pad);
      }
      break;
    }
    case "glasses": {
      const fm = M.vinyl("#262A48", { roughness: 0.3 });
      for (const x of xs) acc.add(stick(mesh(new THREE.TorusGeometry(ry * 1.32, 0.016, 10, 40), fm, false), front(x, ey), 0.03));
      if (!cyc) acc.add(stick(mesh(new THREE.TorusGeometry(sp - ry * 1.32, 0.013, 8, 20, Math.PI), fm, false), front(0, ey + 0.02), 0.03));
      break;
    }
    case "bow": {
      const holder = stick(new THREE.Group(), hitOn(body, V(w * 0.3, 3, 0.1), V(0, -1, 0)), 0.02);
      holder.rotateZ(-0.3);
      acc.add(holder);
      for (const s of [-1, 1]) {
        const lobe = mesh(new THREE.SphereGeometry(0.1, 20, 14), M.vinyl("#F57FA8"));
        lobe.scale.set(1.2, 0.7, 0.5);
        lobe.position.set(s * 0.1, 0, 0);
        lobe.rotation.z = s * 0.35;
        holder.add(lobe);
      }
      holder.add(mesh(new THREE.SphereGeometry(0.05, 16, 12), M.vinyl("#D9557F")));
      break;
    }
    case "cap": {
      const dome = mesh(new THREE.SphereGeometry(w * 0.38, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), M.vinyl(c2, { roughness: 0.5 }));
      dome.scale.set(1, 0.62, 0.95);
      dome.position.y = top - 0.1;
      acc.add(dome);
      const brim = mesh(new THREE.CylinderGeometry(w * 0.24, w * 0.26, 0.03, 32, 1, false, -Math.PI / 2, Math.PI), M.vinyl(mix(c2, "#000000", 0.18)));
      brim.position.set(0, top - 0.09, w * 0.3);
      brim.scale.set(1.1, 1, 1.25);
      acc.add(brim);
      break;
    }
    case "scarf": {
      const sy = 0.19 + h * 0.2, half = hitOn(body, V(3, sy, 0), V(-1, 0, 0)).p.x;
      const ring = mesh(new THREE.TorusGeometry(half + 0.02, 0.07, 14, 48), M.vinyl("#F26A9A", { roughness: 0.7, clearcoat: 0.1 }));
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(1, 0.92, 1);
      ring.position.y = sy;
      acc.add(ring);
      const tail = mesh(new RoundedBoxGeometry(0.12, 0.26, 0.05, 3, 0.02), M.vinyl("#D9557F", { roughness: 0.7, clearcoat: 0.1 }));
      tail.position.set(half * 0.5, sy - 0.14, half * 0.8);
      tail.rotation.z = 0.25;
      acc.add(tail);
      break;
    }
    case "chain": {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const x = -w * 0.32 + (i / 16) * w * 0.64, y = by - h * 0.3 - Math.sin((i / 16) * Math.PI) * h * 0.1;
        const hh = front(x, y);
        pts.push(hh.p.clone().addScaledVector(hh.n, 0.02));
      }
      acc.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.016, 8, false), M.metal("#E2B04A")));
      const pend = mesh(new THREE.OctahedronGeometry(0.06, 0), M.metal("#F0C766"));
      pend.scale.set(1, 1.2, 0.5);
      pend.position.copy(pts[8]).add(V(0, -0.06, 0.02));
      acc.add(pend);
      break;
    }
    case "band": {
      const sy = top - 0.2, half = hitOn(body, V(3, sy, 0), V(-1, 0, 0)).p.x, hz = hitOn(body, V(0, sy, 3), V(0, 0, -1)).p.z;
      const ring = mesh(new THREE.TorusGeometry(half - 0.005, 0.04, 12, 48), M.vinyl("#EEF1F8", { roughness: 0.5 }));
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(1, (hz - 0.005) / (half - 0.005), 1);
      ring.position.y = sy;
      acc.add(ring);
      const badge = stick(new THREE.Group(), front(0, sy), 0.04);
      acc.add(badge);
      badge.add(mesh(new RoundedBoxGeometry(0.15, 0.15, 0.04, 3, 0.03), M.vinyl("#FFFFFF"), false));
      // A heart, never a red cross on white: that is the protected Red Cross emblem.
      const h = new THREE.Shape();
      h.moveTo(0, -0.042);
      h.bezierCurveTo(-0.058, -0.006, -0.046, 0.044, -0.02, 0.041);
      h.bezierCurveTo(-0.008, 0.04, 0, 0.03, 0, 0.022);
      h.bezierCurveTo(0, 0.03, 0.008, 0.04, 0.02, 0.041);
      h.bezierCurveTo(0.046, 0.044, 0.058, -0.006, 0, -0.042);
      const heart = mesh(new THREE.ExtrudeGeometry(h, { depth: 0.02, bevelEnabled: false, curveSegments: 8 }), M.vinyl("#E0504A"), false);
      heart.position.z = 0.012;
      badge.add(heart);
      break;
    }
    case "ears": {
      for (const s of [-1, 1]) {
        const ear = mesh(new THREE.ConeGeometry(0.15, 0.3, 20), M.vinyl(c2));
        ear.scale.set(1, 1, 0.55);
        ear.position.set(s * w * 0.3, top + 0.06, 0);
        ear.rotation.z = -s * 0.35;
        acc.add(ear);
        const inner = mesh(new THREE.ConeGeometry(0.08, 0.17, 16), M.vinyl("#F2A7BE"), false);
        inner.scale.set(1, 1, 0.3);
        inner.position.set(s * w * 0.3 + s * 0.004, top + 0.04, 0.07);
        inner.rotation.z = -s * 0.35;
        acc.add(inner);
      }
      break;
    }
  }

  // Everything that never moves on its own collapses to one draw call per material: the body (its shader patch
  // reads object space), the eyes (they blink) and the arms (they wave) stay separate.
  mergeStatic(turn, new Set<THREE.Object3D>([body, ...eyeMeshes, ...arms]), kit);
  mergeStatic(squash, new Set<THREE.Object3D>([turn]), kit);

  return {
    t, root, hop, squash, turn, eyeMeshes, eyeSY: eyeMeshes.map((e) => e.scale.y), eTex, arms, shadow,
    yaw: 0, pitch: 0, look: new THREE.Vector2(), blinkAt: 1 + Math.random() * 3, blink: 0,
    sq: 0, sqv: 0, y: 0, vy: 0, s: 1, headY: top + 0.3,
    delay: 0, grow: 1, dropping: false, kicked: false, leaving: 0, done: false,
  };
}

/** Frees a pet's GPU objects (its painted eye texture too: a visor pet never puts it on a mesh). */
export function disposePet(p: Pet, kit: Kit) {
  p.root.removeFromParent();
  disposeTree(p.root, kit);
  p.eTex.dispose();
}
