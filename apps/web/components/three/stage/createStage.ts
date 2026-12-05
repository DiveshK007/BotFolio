// The hero stage engine: renderer, camera framing, the cast, the loop and every listener, with one dispose() that
// undoes all of it (StrictMode mounts twice). Plain three.js; HeroStage.tsx is only the React wrapper.
import * as THREE from "three";
import { createChoreo, FRONT, type Cast } from "./choreo";
import { createKit, disposeTree } from "./kit";
import { addLights, makeEnvironment } from "./lighting";
import { debounceFor, fitBox, fitCamera, MASCOT, petFor, shouldSpawn, stageTheme } from "./logic";
import { disposePet, makePet, type Pet } from "./pets3d";
import { buildProps } from "./props3d";
import { isPhone } from "../webgl";

export type LiveMode = "live" | "still";
export interface StageOptions {
  /** Covers the whole hero; the canvas fills it, so the plinth can bleed past the slot. */
  host: HTMLElement;
  /** The box the stage is framed into (camera distance plus lens shift). */
  slot: HTMLElement;
  /** Positioned over your pet's head every frame (a transform in its offsetParent's box, plus --tail). */
  bubble?: HTMLElement | null;
  dark: boolean;
  mode: LiveMode;
  /** House pets wait off stage until enter() (the first-visit preloader is still up). */
  entrance: boolean;
  /** true after a frame is on the canvas, false when the GL context is lost (the poster comes back). */
  onReady?: (ready: boolean) => void;
}

const DPR_CAP = 1.5;
const DPR_CAP_PHONE = 1.25; // phones run live, at a lower pixel ratio and a smaller shadow map
const ELEV = THREE.MathUtils.degToRad(15);
const FOV = 26;
// The live clock starts where the poster was rendered, so the canvas fades in over the same pose.
export const POSTER_T = 0.5;

export function createStage(o: StageOptions) {
  const { host, slot, bubble } = o;
  let mode = o.mode;
  const phone = isPhone();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? DPR_CAP_PHONE : DPR_CAP));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps the DNA colours true
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:pan-y";
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  let env = makeEnvironment(renderer);
  scene.environment = env;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);
  const target = new THREE.Vector3(0.2, 0.85, 0.3);
  const key = addLights(scene);
  if (phone) key.shadow.mapSize.set(1024, 1024);
  const kit = createKit();
  const props = buildProps(scene, kit);

  const house: Cast = {
    see1: makePet(kit, "house-momentum", "Momentum Max"),
    see2: makePet(kit, "house-gold", "Gold Guru"),
    baller: makePet(kit, "house-dip", "Dip Doctor"),
    slider: makePet(kit, "house-steady", "Steady Sam"),
  };
  const cast = Object.values(house);
  cast.forEach((p) => { scene.add(p.root); p.root.visible = !o.entrance || mode === "still"; });
  let mine: Pet | null = null;
  const leaving: Pet[] = [];
  let lastSeed: string = MASCOT.seed;
  function placeMine(p: Pet, drop: boolean) {
    if (mine) { mine.leaving = 0; leaving.push(mine); }
    p.s = 1.4;
    p.root.scale.setScalar(1.4);
    p.root.position.copy(FRONT);
    p.root.rotation.y = -0.12;
    if (drop && mode === "live") { p.y = 2.4; p.dropping = true; p.grow = 0.3; }
    scene.add(p.root);
    mine = p;
  }
  placeMine(makePet(kit, MASCOT.seed, MASCOT.hint), false);
  let pending: Pet | null = null;
  /** A new pet can need shader variants nothing on stage uses yet (a visor, say): compile them off the main thread, then drop it in. */
  function spawnMine(seed: string, hint: string) {
    if (pending) disposePet(pending, kit);
    const p = (pending = makePet(kit, seed, hint));
    void renderer.compileAsync(p.root, camera, scene).then(() => {
      if (disposed || pending !== p) return;
      pending = null;
      placeMine(p, true);
      refresh();
    });
  }

  const ptr = { x: -0.4, y: -0.6, active: false };
  let typingAt = -Infinity;
  const choreo = createChoreo({
    camera, props, house, leaving, ptr,
    mine: () => mine,
    sinceTyping: () => performance.now() - typingAt,
    still: () => mode === "still",
    onLeft: (p) => { p.done = true; disposePet(p, kit); },
  });

  /* ---------- framing: fit the plinth into the slot, lens-shifted, on a canvas that covers the host ---------- */
  let W = 1, H = 1, fit = { dist: 20, sx: 0, sy: 0 }, bx = 0, by = 0, slotTop = 0;
  function layout() {
    const r = host.getBoundingClientRect(), s = slot.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    const slotX = s.left - r.left, slotY = s.top - r.top;
    slotTop = slotY;
    target.x = 0.2 + fitBox(W < 720).dx; // phones: centre the cast, not the plinth, so no pet is cut at the screen edge
    const b = (bubble?.offsetParent as HTMLElement | null)?.getBoundingClientRect() ?? s;
    bx = b.left - r.left; by = b.top - r.top;
    // setSize resets the canvas (clearing it) even at the same size, so only call it on a real change.
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(W * pr) || canvas.height !== Math.floor(H * pr)) renderer.setSize(W, H, false);
    camera.aspect = W / H;
    fit = fitCamera({ w: W, h: H }, { x: slotX, y: slotY, w: s.width, h: s.height }, FOV);
    host.style.setProperty("--sx", `${((slotX + s.width / 2) / W) * 100}%`);
    host.style.setProperty("--sy", `${((slotY + s.height * 0.62) / H) * 100}%`);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -fit.sx;
    camera.projectionMatrix.elements[9] = -fit.sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  function placeCamera(t: number) {
    const az = (mode === "live" ? Math.sin(t * 0.11) * 0.05 : 0) + (ptr.active ? ptr.x * 0.07 : 0);
    const el = ELEV + (ptr.active ? ptr.y * 0.025 : 0);
    camera.position.set(target.x + Math.sin(az) * Math.cos(el) * fit.dist, target.y + Math.sin(el) * fit.dist, target.z + Math.cos(az) * Math.cos(el) * fit.dist);
    camera.lookAt(target);
  }
  // The bubble's size changes only with its line, so it is measured on resize, never read inside the frame (no forced reflow).
  let bubbleW = 240, bubbleH = 40, bubbleTf = "", bubbleTail = "";
  const measureBubble = () => { if (bubble) { bubbleW = bubble.offsetWidth || bubbleW; bubbleH = bubble.offsetHeight || bubbleH; } };
  measureBubble();
  function placeBubble() {
    const n = bubble && choreo.headNdc();
    if (!bubble || !n) return;
    const hx = ((n.x + 1) / 2) * W, hy = ((1 - n.y) / 2) * H;
    const left = THREE.MathUtils.clamp(hx - 26, 10, W - bubbleW - 10); // keep it on screen; the tail still points at the head
    // The bubble hangs 6 px above its anchor: keep its top 16 px inside the slot, never over the copy. Moved by transform only.
    const top = Math.max(hy, slotTop + 16 + bubbleH + 6) - bubbleH - 6;
    const tf = `translate3d(${(left - bx).toFixed(1)}px,${(top - by).toFixed(1)}px,0)`;
    if (!bubbleTf) { bubble.style.left = "0px"; bubble.style.top = "0px"; } // from the CSS default (the poster's spot) to transform placement
    if (tf !== bubbleTf) bubble.style.transform = bubbleTf = tf;
    const tail = `${Math.round(THREE.MathUtils.clamp(hx - left, 18, bubbleW - 18))}px`;
    if (tail !== bubbleTail) bubble.style.setProperty("--tail", (bubbleTail = tail));
  }

  /* ---------- loop ---------- */
  // warming: shaders are still compiling in parallel (compileAsync); nothing draws until they are ready.
  let simT = POSTER_T, raf = 0, last = 0, visible = true, lost = false, disposed = false, ready = false, warming = true, entered = false;
  function draw() {
    if (disposed || lost || warming) return;
    placeCamera(simT);
    renderer.render(scene, camera);
    placeBubble();
    if (!ready) { ready = true; o.onReady?.(true); }
  }
  function frame(now: number) {
    raf = 0;
    const dt = Math.min(Math.max((now - (last || now)) / 1000, 0), 1 / 12); // a slow frame advances the play rather than freezing it
    last = now;
    simT += dt;
    choreo.step(simT, dt);
    sweep();
    draw();
    kick();
  }
  function kick() {
    if (disposed || lost || warming || raf || mode !== "live" || !visible || document.hidden) return;
    raf = requestAnimationFrame(frame);
  }
  const sweep = () => { for (let i = leaving.length - 1; i >= 0; i--) if (leaving[i].done) leaving.splice(i, 1); };
  /** Reduced motion: settle every spring off-screen in time, then draw one calm frame. */
  function drawStill() {
    if (disposed || lost || warming) return;
    for (const p of leaving) disposePet(p, kit);
    leaving.length = 0;
    for (const p of [...cast, mine]) {
      if (!p) continue;
      Object.assign(p, { delay: 0, grow: 1, y: 0, vy: 0, dropping: false, sq: 0, sqv: 0 });
      p.root.visible = true;
      p.root.scale.setScalar(p.s);
    }
    settle();
    draw();
  }
  /** Springs (gaze, squash) converge at a fixed clock, so the pose matches the poster. */
  const settle = () => { for (let i = 0; i < 40; i++) choreo.step(simT, 1 / 30); };
  const refresh = () => (mode === "live" ? kick() : drawStill());

  /* ---------- listeners ---------- */
  // Redraw in the same callback, before paint, so a resize never shows an empty canvas for a frame.
  const ro = new ResizeObserver(() => { layout(); if (mode === "live") { draw(); kick(); } else drawStill(); });
  ro.observe(host);
  ro.observe(slot);
  const bro = new ResizeObserver(() => { measureBubble(); if (mode === "still") placeBubble(); });
  if (bubble) bro.observe(bubble);
  const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; if (visible) kick(); else { cancelAnimationFrame(raf); raf = 0; last = 0; } });
  io.observe(host);
  const onVis = () => { last = 0; kick(); };
  document.addEventListener("visibilitychange", onVis);
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch" || mode !== "live") return;
    ptr.x = (e.clientX / window.innerWidth) * 2 - 1;
    ptr.y = -(e.clientY / window.innerHeight) * 2 + 1;
    ptr.active = true;
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0;
    // The canvas is blank now: bring the poster back until a restored context draws again (draw() reports ready).
    if (ready) { ready = false; o.onReady?.(false); }
  };
  const onRestored = () => {
    lost = false;
    env.dispose();
    env = makeEnvironment(renderer); // render targets do not survive a lost context; meshes and canvas textures re-upload on their own
    scene.environment = env;
    refresh();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  let debounce: ReturnType<typeof setTimeout> | undefined;
  const api = {
    /** The sentence changed: after a pause, your pet is rebuilt from its seed (same seed: nothing happens). */
    setText(text: string) {
      typingAt = performance.now();
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        const { seed, hint } = petFor(text);
        if (!shouldSpawn(lastSeed, seed)) return;
        lastSeed = seed;
        spawnMine(seed, hint);
      }, debounceFor(text));
      kick();
    },
    /** A valid submit: your pet jumps for joy on its way to QIE. */
    go() {
      if (mine && mode === "live") { mine.vy = 4.2; mine.dropping = true; }
      kick();
    },
    setTheme(dark: boolean) {
      scene.environmentIntensity = props.setTheme(dark).env;
      refresh();
    },
    setMode(next: LiveMode) {
      if (next === mode) return;
      mode = next;
      if (mode === "still") { cancelAnimationFrame(raf); raf = 0; ptr.active = false; }
      last = 0;
      refresh();
    },
    /** House pets pop onto the stage one by one. */
    enter() {
      if (mode !== "live") return;
      entered = true;
      // Phones stack the type right above the stage, so the drop stays short and the pets never fall through the lede.
      const y = W < 720 ? 0.5 : 1.4;
      cast.forEach((p, i) => Object.assign(p, { delay: 0.35 + i * 0.22, y, dropping: true, grow: 0 }));
      kick();
    },
    /** Draw calls in the last frame (main pass plus shadow pass). */
    calls: () => renderer.info.render.calls,
    dispose() {
      disposed = true;
      clearTimeout(debounce);
      cancelAnimationFrame(raf);
      ro.disconnect();
      bro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      for (const p of [...leaving, ...cast, mine, pending]) if (p) disposePet(p, kit);
      disposeTree(scene, kit);
      kit.dispose();
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      if (bubble) for (const k of ["left", "top", "transform", "--tail"]) bubble.style.removeProperty(k);
    },
  };

  scene.environmentIntensity = stageTheme(o.dark).env;
  props.setTheme(o.dark);
  layout();
  placeCamera(simT);
  // Pre-warm every shader without blocking the main thread (KHR_parallel_shader_compile); the poster stays up meanwhile.
  void renderer.compileAsync(scene, camera).then(() => {
    if (disposed) return;
    warming = false;
    if (mode === "still") drawStill();
    else {
      if (!entered) settle(); // the entrance has already begun: do not fast-forward it
      draw();
      kick();
    }
  });
  return api;
}
export type Stage = ReturnType<typeof createStage>;
