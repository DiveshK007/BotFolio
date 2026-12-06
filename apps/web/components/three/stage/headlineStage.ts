// An orthographic scene in CSS pixels, so the toys stay attached to the real letters as the font and viewport change.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { createKit } from "./kit";
import { addLights, makeEnvironment } from "./lighting";
import { debounceFor, MASCOT, petFor, shouldSpawn } from "./logic";
import { disposePet, makePet, type Pet } from "./pets3d";

export type LiveMode = "live" | "still";
type Options = {
  host: HTMLElement;
  title: HTMLElement;
  seesaw: HTMLElement;
  visitor: HTMLElement;
  mode: LiveMode;
  onReady: (ready: boolean) => void;
};

type Anchor = { x: number; floor: number; w: number; h: number };
type Toy = { pet: Pet; height: number; width: number; foot: number; center: number };

export function createHeadlineStage({ host, title, seesaw, visitor, mode: initialMode, onReady }: Options) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const canvas = renderer.domElement;
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  let env = makeEnvironment(renderer);
  scene.environment = env;
  const key = addLights(scene);
  key.castShadow = false;
  key.intensity = 2.1;

  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 1, 1400);
  camera.position.z = 620;
  const kit = createKit();
  const compact = host.clientWidth <= 760;
  const measures = new THREE.Box3();

  const board = new THREE.Mesh(
    new RoundedBoxGeometry(1, 0.036, 0.14, 3, 0.014),
    new THREE.MeshStandardMaterial({ color: "#D6DF78", roughness: 0.74 }),
  );
  board.rotation.x = 0.12;
  const saddle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.075, 0.115, 12),
    new THREE.MeshStandardMaterial({ color: "#665F56", roughness: 0.84 }),
  );
  scene.add(board, saddle);

  function toy(seed: string, hint: string): Toy {
    const pet = makePet(kit, seed, hint, { segments: compact ? 22 : 28 });
    pet.shadow.visible = false;
    measures.setFromObject(pet.squash);
    const { min, max } = measures;
    scene.add(pet.root);
    return { pet, height: max.y - min.y, width: max.x - min.x, foot: min.y, center: (min.x + max.x) / 2 };
  }

  const gold = toy("house-gold", "Gold Guru");
  const dip = toy("house-dip", "Dip Doctor");
  let mine = toy(MASCOT.seed, MASCOT.hint);
  let lastSeed: string = MASCOT.seed;

  let width = 0, height = 0, ratio = 0;
  let seesawAt: Anchor, visitorAt: Anchor;
  function anchor(bounds: DOMRect, el: HTMLElement): Anchor {
    const r = el.getBoundingClientRect();
    return { x: r.left - bounds.left + r.width / 2, floor: bounds.bottom - r.bottom, w: r.width, h: r.height };
  }

  let mode = initialMode, visible = true, lost = false, ready = false, started = false, disposed = false;
  let raf = 0, previous = 0, elapsed = 0, hopAt = -Infinity, previewTimer = 0, pointerX = 0;
  const ease = THREE.MathUtils.damp;

  function place(a: Toy, x: number, y: number, wide: number, tall: number, yaw: number, dt: number, hop = 0) {
    const { pet } = a;
    const scale = Math.min(wide / a.width, tall / a.height);
    pet.root.scale.setScalar(scale);
    pet.root.position.set(x - scale * a.center, y - scale * a.foot, 0);
    pet.hop.position.y = hop;
    pet.turn.rotation.y = dt ? ease(pet.turn.rotation.y, yaw, 7, dt) : yaw;
    const breath = dt ? Math.sin(elapsed * 2.4 + pet.root.id) * 0.014 : 0;
    pet.squash.scale.set(1 - breath * 0.6, 1 + breath, 1 - breath * 0.6);
    const blink = dt ? Math.max(0, 1 - Math.abs((elapsed + pet.root.id) % 5.3 - 0.1) * 10) : 0;
    pet.eyeMeshes.forEach((eye, i) => { eye.scale.y = pet.eyeSY[i] * (1 - blink * 0.85); });
  }

  function paint(dt = 0) {
    if (disposed || lost || !started || !visible || document.hidden || !height) return;
    const a = seesawAt, v = visitorAt;
    const tilt = mode === "live" ? Math.sin(elapsed * 1.65) * 0.14 : 0;
    const deck = a.floor + a.h * 0.17;
    board.scale.setScalar(a.w);
    board.position.set(a.x, deck, -2);
    board.rotation.z = tilt;
    const saddleHeight = a.h * 0.17;
    saddle.scale.set(a.w * 0.72, saddleHeight / 0.115, a.w * 0.72);
    saddle.position.set(a.x, a.floor + saddleHeight / 2, -4);
    const arms = a.w * 0.21;
    const turn = pointerX * 0.18;
    const rise = Math.sin(tilt) * arms;
    const boardTop = deck + a.w * 0.015;
    place(gold, a.x - arms, boardTop - rise, a.w * 0.37, a.h * 0.63, 0.12 + turn, dt);
    place(dip, a.x + arms, boardTop + rise, a.w * 0.37, a.h * 0.63, -0.12 + turn, dt);

    const progress = (elapsed - hopAt) / 0.56;
    const hop = mode === "live" && progress < 1 ? 0.2 * Math.sin(progress * Math.PI) : 0;
    place(mine, v.x, v.floor + v.h * 0.16, v.w * 0.82, v.h * 0.76, turn, dt, hop);
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      onReady(true);
    }
  }

  function frame(now: number) {
    raf = 0;
    if (!previous || now - previous >= 30) {
      const dt = previous ? Math.min((now - previous) / 1000, 0.075) : 1 / 60;
      previous = now;
      elapsed += dt;
      paint(dt);
    }
    kick();
  }

  function kick() {
    if (!raf && started && visible && !lost && !document.hidden && !disposed && mode === "live") {
      raf = requestAnimationFrame(frame);
    }
  }

  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    previous = 0;
  };
  const refresh = () => { paint(); kick(); };

  function layout() {
    if (disposed) return;
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    seesawAt = anchor(r, seesaw);
    visitorAt = anchor(r, visitor);
    const pr = Math.min(window.devicePixelRatio || 1, r.width <= 760 ? 1.2 : 1.4);
    if (pr !== ratio || r.width !== width || r.height !== height) {
      width = r.width;
      height = r.height;
      ratio = pr;
      renderer.setPixelRatio(pr);
      renderer.setSize(width, height, false);
      camera.right = width;
      camera.top = height;
      camera.updateProjectionMatrix();
    }
    refresh();
  }

  const dark = () => document.documentElement.dataset.theme === "dark";
  const setTheme = () => {
    saddle.material.color.set(dark() ? "#938A77" : "#665F56");
    scene.environmentIntensity = dark() ? 0.38 : 0.44;
    refresh();
  };
  const theme = new MutationObserver(setTheme);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  setTheme();

  const resize = new ResizeObserver(layout);
  resize.observe(host);
  resize.observe(title);
  resize.observe(seesaw);
  resize.observe(visitor);
  void document.fonts.ready.then(layout);

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) refresh();
    else stop();
  });
  intersection.observe(host);
  const visibility = () => {
    if (document.hidden) stop();
    else refresh();
  };
  const watchPointer = (event: PointerEvent) => {
    if (event.pointerType !== "touch") pointerX = 2 * event.clientX / window.innerWidth - 1;
  };
  const contextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    ready = false;
    stop();
    onReady(false);
  };
  const contextRestored = () => {
    env.dispose();
    env = makeEnvironment(renderer);
    scene.environment = env;
    lost = false;
    layout();
  };
  const pointerArea = host.parentElement;
  document.addEventListener("visibilitychange", visibility);
  pointerArea?.addEventListener("pointermove", watchPointer, { passive: true });
  canvas.addEventListener("webglcontextlost", contextLost);
  canvas.addEventListener("webglcontextrestored", contextRestored);

  return {
    start() { started = true; layout(); },
    setMode(next: LiveMode) {
      mode = next;
      if (next === "still") {
        pointerX = 0;
        hopAt = -Infinity;
        stop();
      }
      refresh();
    },
    setText(text: string) {
      window.clearTimeout(previewTimer);
      const { seed, hint } = petFor(text);
      if (!shouldSpawn(lastSeed, seed)) return;
      previewTimer = window.setTimeout(() => {
        const next = toy(seed, hint);
        disposePet(mine.pet, kit);
        mine = next;
        lastSeed = seed;
        if (mode === "live") hopAt = elapsed;
        refresh();
      }, debounceFor(text));
    },
    go() {
      if (mode === "live") hopAt = elapsed;
    },
    dispose() {
      disposed = true;
      stop();
      window.clearTimeout(previewTimer);
      theme.disconnect();
      resize.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      pointerArea?.removeEventListener("pointermove", watchPointer);
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", contextRestored);
      for (const actor of [gold, dip, mine]) disposePet(actor.pet, kit);
      board.geometry.dispose();
      board.material.dispose();
      saddle.geometry.dispose();
      saddle.material.dispose();
      env.dispose();
      kit.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export type HeadlineStage = ReturnType<typeof createHeadlineStage>;
