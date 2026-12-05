// Shared building blocks of the hero stage: toy materials, the soft contact shadow, the eye dome, mesh merging.
// One kit per stage instance (never module-level), so a StrictMode remount gets fresh GPU objects and disposes its own.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mix } from "@/lib/dna";

type PhysOpts = THREE.MeshPhysicalMaterialParameters;

/** Material factories that hand back the same instance for the same recipe, so meshes can be merged per material. */
export function materials() {
  const memo = new Map<string, THREE.Material>();
  const get = <M extends THREE.Material>(key: string, make: () => M): M => {
    let m = memo.get(key) as M | undefined;
    if (!m) memo.set(key, (m = make()));
    return m;
  };
  return {
    /** Glossy vinyl: the toy pets. `fresh` skips the memo (a material that gets a shader patch must not be shared). */
    vinyl: (color: string, o: PhysOpts = {}, fresh = false) => {
      const make = () =>
        new THREE.MeshPhysicalMaterial({ color, roughness: 0.36, clearcoat: 0.75, clearcoatRoughness: 0.16, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(mix(color, "#FFFFFF", 0.5)), ...o });
      return fresh ? make() : get(`v${color}${JSON.stringify(o)}`, make);
    },
    /** Soft matte plastic: the props and the plinth. */
    matte: (color: string, o: PhysOpts = {}, fresh = false) => {
      const make = () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.4, ...o });
      return fresh ? make() : get(`m${color}${JSON.stringify(o)}`, make);
    },
    metal: (color: string) => get(`x${color}`, () => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.22 })),
    std: (color: string) => get(`s${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.4 })),
  };
}
export type Mats = ReturnType<typeof materials>;

export const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
};

function canvasTexture(size: number, paint: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  paint(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Textures and geometries every pet shares. Disposed once, with the stage. */
export function createKit() {
  // Soft contact shadow: a radial alpha disc under every object (an AO feel without a depth pass).
  const blobTex = canvasTexture(128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(0,0,0,1)");
    gr.addColorStop(0.35, "rgba(0,0,0,.55)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  });
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const cheekTex = canvasTexture(
    64,
    (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.55, "rgba(255,255,255,.55)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    },
    false,
  );
  // Front-facing dome with planar UVs, so a painted eye maps flat onto it.
  const eyeGeo = new THREE.SphereGeometry(1, 40, 28);
  {
    const p = eyeGeo.attributes.position, uv = eyeGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.5 + 0.5, p.getY(i) * 0.5 + 0.5);
  }
  const shared = new Set<object>([blobTex, blobGeo, cheekTex, eyeGeo]);

  /** A contact shadow: its own material, since each fades on its own as a pet lifts off. */
  function blob(w: number, d: number, opacity = 0.32) {
    const m = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, color: 0x3a2a1c, transparent: true, opacity, depthWrite: false }));
    m.scale.set(w, 1, d);
    m.position.y = 0.004;
    m.renderOrder = 1;
    m.userData.base = opacity;
    return m;
  }

  /** A painted glossy eye: dark eyeball, iris ring, lid shadow and two catchlights. Its offset moves the iris. */
  function eyeTexture(c: string, c2: string) {
    const t = canvasTexture(256, (g) => {
      const bg = g.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, "#0B0C1C");
      bg.addColorStop(0.6, mix("#101226", c2, 0.25));
      bg.addColorStop(1, mix("#101226", c, 0.55));
      g.fillStyle = bg;
      g.fillRect(0, 0, 256, 256);
      const ir = g.createRadialGradient(128, 142, 0, 128, 142, 92);
      ir.addColorStop(0.5, "#05060F");
      ir.addColorStop(0.62, mix(c, "#FFFFFF", 0.25));
      ir.addColorStop(0.86, mix(c2, "#101226", 0.3));
      ir.addColorStop(1, "rgba(16,18,38,0)");
      g.fillStyle = ir;
      g.beginPath();
      g.arc(128, 142, 92, 0, Math.PI * 2);
      g.fill();
      const lid = g.createLinearGradient(0, 0, 0, 120);
      lid.addColorStop(0, "rgba(3,4,12,.75)");
      lid.addColorStop(1, "rgba(3,4,12,0)");
      g.fillStyle = lid;
      g.fillRect(0, 0, 256, 120);
      g.fillStyle = "#FFFFFF";
      g.beginPath();
      g.ellipse(90, 88, 34, 28, -0.3, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 0.9;
      g.beginPath();
      g.arc(170, 168, 13, 0, Math.PI * 2);
      g.fill();
    });
    t.anisotropy = 4;
    return t;
  }

  return {
    blobTex, blobGeo, cheekTex, eyeGeo, blob, eyeTexture,
    isShared: (o: object) => shared.has(o),
    dispose: () => shared.forEach((o) => (o as { dispose(): void }).dispose()),
  };
}
export type Kit = ReturnType<typeof createKit>;

/** Disposes every geometry, material and texture under `root` except the kit's shared ones. */
export function disposeTree(root: THREE.Object3D, kit: Kit) {
  const seen = new Set<object>();
  const drop = (o: { dispose(): void } | null | undefined) => {
    if (!o || seen.has(o) || kit.isShared(o)) return;
    seen.add(o);
    o.dispose();
  };
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    drop(m.geometry);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const tm = mat as THREE.MeshStandardMaterial;
      drop(tm.map);
      drop(tm.emissiveMap);
      drop(mat);
    }
  });
}

const ATTRS = ["position", "normal", "uv"];
/**
 * Draw-call budget: bakes every mesh under `container` (not descending into `keep` nodes) into one mesh per
 * (material, shadow flags), in container space. Only for parts that never move relative to `container`.
 */
export function mergeStatic(container: THREE.Object3D, keep: Set<THREE.Object3D>, kit: Kit) {
  container.updateWorldMatrix(true, true);
  const inv = container.matrixWorld.clone().invert();
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; order: number; geos: THREE.BufferGeometry[] }>();
  const victims: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    for (const c of o.children) {
      if (keep.has(c)) continue;
      const m = c as THREE.Mesh;
      if (m.isMesh && !Array.isArray(m.material) && !kit.isShared(m.geometry)) {
        let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
        for (const name of Object.keys(g.attributes)) if (!ATTRS.includes(name)) g.deleteAttribute(name);
        if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        if (!g.attributes.normal) g = (g.computeVertexNormals(), g);
        g.clearGroups();
        const key = `${m.material.uuid}|${m.castShadow}|${m.renderOrder}`;
        let b = buckets.get(key);
        if (!b) buckets.set(key, (b = { mat: m.material, cast: m.castShadow, order: m.renderOrder, geos: [] }));
        b.geos.push(g);
        victims.push(m);
      }
      walk(c);
    }
  };
  walk(container);
  for (const v of victims) {
    v.removeFromParent();
    v.geometry.dispose();
  }
  for (const b of buckets.values()) {
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (b.geos.length > 1) b.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const m = mesh(merged, b.mat, b.cast);
    m.renderOrder = b.order;
    container.add(m);
  }
}
