// The How it works drum, drawn with three.js on ONE canvas scoped to the deck column (not a fixed full-page layer).
// Adapted from the owner's portfolio (src/gl/plates.js): each plate is a sheet printed as a 1-bit ordered dither of
// its image, which dissolves cell by cell into the picture itself when the plate comes into focus. Before its
// texture arrives a sheet is blank paper ruled in thirds, and the print lands on it cell by cell.
// HowDrum owns the scroll, the spring and the rAF loop; this module only poses, reveals and renders.
// Loaded with a dynamic import from HowDrum, so three never lands in another route's bundle.
import {
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  Mesh,
  NoColorSpace,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { BAYER8, damp, type DrumPose } from "../site/how-drum-logic";

const VERT = /* glsl */ `
uniform float uBow;
varying vec2 vUv;
varying float vShade;

// A sheet thrown through the deck bows along its height.
float depthAt(vec2 uv) { return uBow * sin(uv.y * 3.14159265); }

void main() {
  vUv = uv;
  vec3 p = position;
  p.z += depthAt(uv);
  float e = 0.012;
  float dy = (depthAt(uv + vec2(0.0, e)) - depthAt(uv - vec2(0.0, e))) / (2.0 * e);
  vec3 n = normalize(normalMatrix * vec3(0.0, -dy, 1.0));
  // Raking light from the upper left: a sheet turned toward it prints a touch lighter. Flat reads as 1.
  vec3 L = normalize(vec3(-0.35, 0.5, 1.0));
  vShade = clamp(dot(n, L) / L.z, 0.62, 1.12);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uPlane;
uniform vec2 uImage;
uniform float uReveal;
uniform float uCell;
uniform vec2 uLevels;
uniform vec3 uLo;
uniform vec3 uHi;
uniform vec3 uEdge;
uniform float uReady;
uniform float uAlpha;
uniform float uDpr;
uniform float uSeed;
uniform float uBayer[64];
varying vec2 vUv;
varying float vShade;

float hash(vec2 p) { return fract(sin(dot(p + uSeed, vec2(127.1, 311.7))) * 43758.5453); }

vec2 cover(vec2 uv) {
  vec2 s = uPlane / uImage;
  float k = max(s.x, s.y);
  vec2 size = uImage * k;
  return (uv * uPlane - (uPlane - size) * 0.5) / size;
}

const vec3 LUMA = vec3(0.299, 0.587, 0.114);

void main() {
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uPlane;
  vec2 cell = floor(px / uCell);
  vec3 tex = texture2D(uTex, cover(vUv)).rgb;
  // Tilted sheets threshold against a screen-aligned matrix, so the print never shimmers as they turn.
  vec2 bc = mod(floor(gl_FragCoord.xy / (uCell * uDpr)), 8.0);
  float threshold = uBayer[int(bc.y) * 8 + int(bc.x)];
  float l = clamp((dot(tex, LUMA) - uLevels.x) / (uLevels.y - uLevels.x), 0.0, 1.0);
  // Light shades the sheet as tone, not as dots: a sheet turned away stays clean paper, only a little greyer.
  vec3 dither = mix(uLo, uHi, step(threshold + 0.002, l)) * mix(1.0, vShade, 0.3);

  vec3 full = tex * mix(1.0, vShade, 0.55);
  float d = distance(vUv * uPlane, 0.5 * uPlane) / length(uPlane);
  float edge = uReveal * 1.75 - d * 0.95 - hash(cell) * 0.8;
  float m = uReveal < 0.002 ? 0.0 : (uReveal > 0.998 ? 1.0 : step(0.0, edge));
  vec3 col = mix(dither, full, m);

  // Before it prints, a plate is a blank sheet ruled in thirds; the print then lands on it cell by cell.
  vec2 g = abs(fract(px / uPlane * 3.0 + 0.5) - 0.5) * uPlane / 3.0;
  float rule = 1.0 - step(0.6, min(g.x, g.y));
  vec3 sheet = mix(uHi, uLo, rule * 0.2);
  col = mix(sheet, col, step(hash(cell + 7.0) * 0.92 + 0.04, uReady));

  // A 1 CSS px hairline round the sheet, so a pale plate reads on a pale band, and 20 px corners (DESIGN.md surfaces).
  // No shadow. e is the distance inside the rounded edge, in CSS px.
  float r = min(20.0, 0.5 * min(uPlane.x, uPlane.y));
  vec2 q = abs(px - 0.5 * uPlane) - 0.5 * uPlane + r;
  float e = r - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
  float w = fwidth(e);
  col = mix(col, uEdge, 1.0 - smoothstep(w * (uDpr - 0.5), w * (uDpr + 0.5), e));
  gl_FragColor = vec4(col, uAlpha * smoothstep(0.0, w, e));
}`;

const FOV = 30;
const DPR_CAP = 1.5;
const PRINT_S = 0.85; // seconds for a sheet to print once its texture is in
// Plates are diagrams: keep their linework solid (the portfolio's diagram levels and 3 px cell).
const CELL = 3;
const LEVELS = [0.3, 0.88] as const;
// The sheets are paper in both themes: ink on the plates' own ground (scripts/plates/PLATES.md, --paper-hi #F7F5F1).
const LO = "#111216";
const HI = "#F7F5F1";
const EDGE = "#BDBBB7"; // --line-2-solid (light)

/** Authored sRGB hex straight into a vec3: no colour management, the shader writes what it reads. */
function rgb(hex: string): Vector3 {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0xbdbbb7;
  return new Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export type PlateSource = { img: HTMLImageElement; seed: number };

export type PlateDeck = {
  /** Pose every plate (px around the deck box centre), reveal the active one, render. Returns true while a reveal,
   *  a print or a texture upload still needs frames. */
  draw(poses: readonly DrumPose[], active: number, dt: number): boolean;
  dispose(): void;
};

type Sheet = { mesh: Mesh; mat: ShaderMaterial; img: HTMLImageElement; tex: Texture | null; reveal: number; ready: number; onLoad?: () => void };

/**
 * host: the box the canvas fills (the deck column). box: the reserved plate box inside it, whose size is the plate
 * size. printed: the sheets have printed before (skip the print on a re-mount). onChange: something needs a frame
 * (a texture arrived, the box resized). onLost: the GL context is gone; the caller falls back to the DOM deck.
 * Returns null when WebGL cannot start.
 */
export function createPlateDeck(
  host: HTMLElement,
  box: HTMLElement,
  sources: readonly PlateSource[],
  opts: { printed: boolean; onChange: () => void; onLost: () => void },
): PlateDeck | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    return null;
  }
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  host.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1, 10);
  // Dense enough for a sheet to bow smoothly.
  const geometry = new PlaneGeometry(1, 1, 1, 32);
  const lo = rgb(LO);
  const hi = rgb(HI);
  // The solid twin: --line-2 is rgba(), which rgb() cannot read.
  const edge = rgb(getComputedStyle(host).getPropertyValue("--line-2-solid").trim() || EDGE);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  let W = 1;
  let H = 1;
  let offX = 0;
  let offY = 0;
  let pw = 1;
  let ph = 1;

  const upload = (s: Sheet) => {
    if (!s.img.naturalWidth || s.tex) return;
    const tex = new Texture(s.img);
    tex.colorSpace = NoColorSpace;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.magFilter = LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    s.mat.uniforms.uTex.value = tex;
    s.mat.uniforms.uImage.value.set(s.img.naturalWidth, s.img.naturalHeight);
    s.tex = tex;
  };

  const sheets: Sheet[] = sources.map(({ img, seed }) => {
    const mat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTex: { value: null },
        uPlane: { value: new Vector2(1, 1) },
        uImage: { value: new Vector2(1, 1) },
        uReveal: { value: 0 },
        uCell: { value: CELL },
        uLevels: { value: new Vector2(LEVELS[0], LEVELS[1]) },
        uLo: { value: lo },
        uHi: { value: hi },
        uEdge: { value: edge },
        uReady: { value: 0 },
        uAlpha: { value: 1 },
        uBow: { value: 0 },
        uDpr: { value: 1 },
        uSeed: { value: (seed % 997) / 7 },
        uBayer: { value: BAYER8 },
      },
    });
    const mesh = new Mesh(geometry, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const s: Sheet = { mesh, mat, img, tex: null, reveal: 0, ready: opts.printed ? 1 : 0 };
    if (img.complete && img.naturalWidth) upload(s);
    else {
      s.onLoad = () => {
        upload(s);
        opts.onChange();
      };
      img.addEventListener("load", s.onLoad, { once: true });
    }
    return s;
  });

  // The camera is a long lens set so that z = 0 lands on CSS pixels exactly, centred on the canvas.
  const fit = () => {
    W = Math.max(1, host.clientWidth);
    H = Math.max(1, host.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    const dist = H / 2 / Math.tan(MathUtils.degToRad(FOV / 2));
    camera.aspect = W / H;
    camera.near = Math.max(1, dist * 0.05);
    camera.far = dist * 4;
    camera.position.set(0, 0, dist);
    camera.updateProjectionMatrix();
    const hr = host.getBoundingClientRect();
    const br = box.getBoundingClientRect();
    offX = br.left + br.width / 2 - (hr.left + hr.width / 2);
    offY = br.top + br.height / 2 - (hr.top + hr.height / 2);
    pw = box.offsetWidth;
    ph = box.offsetHeight;
    for (const s of sheets) s.mat.uniforms.uDpr.value = dpr;
  };
  fit();
  const ro = new ResizeObserver(() => {
    fit();
    opts.onChange();
  });
  ro.observe(host);
  ro.observe(box);

  let lost = false;
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    opts.onLost();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    draw(poses, active, dt) {
      if (lost) return false;
      let busy = false;
      sheets.forEach((s, i) => {
        const p = poses[i];
        const u = s.mat.uniforms;
        // A missing texture needs no frames: its load handler calls onChange.
        if (s.tex) {
          s.ready = Math.min(1, s.ready + dt / PRINT_S);
          if (s.ready < 1) busy = true;
        }
        const target = i === active ? 1 : 0;
        s.reveal += (target - s.reveal) * damp(target > s.reveal ? 4.2 : 6, dt);
        if (Math.abs(target - s.reveal) < 0.002) s.reveal = target;
        else busy = true;
        s.mesh.visible = p.alpha > 0.001;
        s.mesh.position.set(offX + p.x, -(offY + p.y), p.z);
        s.mesh.rotation.set(p.rx, p.ry, 0);
        s.mesh.scale.set(pw, ph, 1);
        s.mesh.renderOrder = 1000 + p.z * 0.01;
        u.uPlane.value.set(pw, ph);
        u.uBow.value = p.bow;
        u.uReveal.value = s.reveal;
        u.uAlpha.value = p.alpha;
        u.uReady.value = 1 - Math.pow(1 - s.ready, 3);
      });
      renderer.render(scene, camera);
      return busy;
    },
    dispose() {
      ro.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      for (const s of sheets) {
        if (s.onLoad) s.img.removeEventListener("load", s.onLoad);
        s.mat.dispose();
        s.tex?.dispose();
      }
      geometry.dispose();
      renderer.dispose();
      if (!lost) renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
