import * as THREE from "three";
import { createKit } from "@/components/three/stage/kit";
import { makeEnvironment } from "@/components/three/stage/lighting";
import { disposePet, makePet, type Pet } from "@/components/three/stage/pets3d";
import { arenaIdentity, FLAT, yPct } from "./playground-logic";
import { easeOut } from "./runner-chart-logic";
import type { PlaygroundRow } from "./Playground";

export interface ArenaScene {
  update(rows: PlaygroundRow[], example: boolean, motionOK: boolean): void;
  setVisible(visible: boolean): void;
  poke(id: string): void;
  dispose(): void;
}

type Entrant = {
  row: PlaygroundRow;
  seed: string;
  hint: string;
  pet: Pet;
  width: number;
  height: number;
  stem: THREE.Mesh;
  cap: THREE.Mesh;
  from: number;
  changedAt: number;
  reaction: number;
  pokedAt: number;
};

const TILT = 0.2;
const HEIGHT_EASE_MS = 650;

function heightAt(entry: Entrant, now: number) {
  const eased = easeOut((now - entry.changedAt) / HEIGHT_EASE_MS);
  return THREE.MathUtils.lerp(entry.from, entry.row.ret, eased);
}

/** Front-on orthographic chart, tilted only enough to expose the pedestal tops. */
export function mountArena(
  host: HTMLDivElement, plot: HTMLDivElement, target: HTMLDivElement,
  initial: PlaygroundRow[], example: boolean, motionOK: boolean,
): ArenaScene {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const canvas = renderer.domElement;
  canvas.style.cssText = "width:100%;height:100%;display:block";
  target.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 2400);
  camera.position.set(0, Math.sin(TILT) * 1100, Math.cos(TILT) * 1100);
  camera.rotation.x = -TILT;
  const viewY = (px: number) => px / Math.cos(TILT);

  const key = new THREE.DirectionalLight("#fff4e8", 2.35);
  key.position.set(-300, 520, 460);
  const rim = new THREE.DirectionalLight("#e1eaff", 0.55);
  rim.position.set(240, 300, -160);
  scene.add(key, rim, new THREE.HemisphereLight("#f5f0ff", "#ccbba5", 0.92));
  const env = makeEnvironment(renderer);
  scene.environment = env;

  const kit = createKit();
  const stemGeo = new THREE.CylinderGeometry(0.77, 0.92, 1, 36);
  const capGeo = new THREE.LatheGeometry(
    [[0, -0.5], [0.8, -0.5], [0.91, -0.4], [0.98, -0.2], [1, 0.11], [0.98, 0.29], [0.92, 0.43], [0.81, 0.5], [0, 0.5]].map(p => new THREE.Vector2(p[0], p[1])),
    36,
  );
  const stemMat = new THREE.MeshStandardMaterial({ roughness: 0.89 });
  const capMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const entries = new Map<string, Entrant>();
  let order: Entrant[] = [], frame = 0;
  let visible = false, lost = false, rendered = false, canMove = motionOK, sim = example;
  let width = 0, height = 0, plotX = 0, plotY = 0, plotWidth = 0, plotHeight = 0, petSpace = 0;

  function remove(entry: Entrant) {
    entry.pet.root.removeFromParent();
    disposePet(entry.pet, kit);
    entry.stem.removeFromParent();
    entry.cap.removeFromParent();
  }

  function update(rows: PlaygroundRow[], nextExample: boolean, nextMotion: boolean) {
    const now = performance.now();
    const nextIds = new Set(rows.map(row => row.id));
    for (const [id, entry] of entries) {
      if (nextIds.has(id)) continue;
      remove(entry);
      entries.delete(id);
    }
    order = rows.map(row => {
      const { seed, hint } = arenaIdentity(row);
      let entry = entries.get(row.id);
      if (entry && (entry.seed !== seed || entry.hint !== hint)) {
        remove(entry);
        entry = undefined;
      }
      if (!entry) {
        const pet = makePet(kit, seed, hint, { segments: 22 });
        const size = new THREE.Box3().setFromObject(pet.squash).getSize(new THREE.Vector3());
        const stem = new THREE.Mesh(stemGeo, stemMat);
        const cap = new THREE.Mesh(capGeo, capMat);
        scene.add(stem, cap, pet.root);
        entry = { row, seed, hint, pet, width: size.x, height: size.y, stem, cap, from: row.ret, changedAt: -Infinity, reaction: 0, pokedAt: -Infinity };
        entries.set(row.id, entry);
      } else {
        if (nextExample && nextMotion && (row.ret !== entry.row.ret || (row.move !== null && entry.row.thinking))) {
          entry.from = heightAt(entry, now);
          entry.changedAt = now;
          entry.reaction = row.move ?? 0;
        } else if (!nextExample || !nextMotion) {
          entry.changedAt = -Infinity;
          entry.reaction = 0;
          entry.pokedAt = -Infinity;
        }
        entry.row = row;
      }
      return entry;
    });
    canMove = nextMotion;
    sim = nextExample;
    layout();
  }

  function layout() {
    const w = host.clientWidth, h = host.clientHeight;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      camera.right = w;
      camera.top = h;
      camera.updateProjectionMatrix();
    }
    plotX = plot.offsetLeft;
    plotY = plot.offsetTop;
    plotWidth = plot.clientWidth;
    plotHeight = plot.clientHeight;
    petSpace = plot.querySelector<HTMLElement>("[data-pet-slot]")?.offsetWidth ?? 0;
    queue();
  }

  function draw(now: number) {
    frame = 0;
    if (!visible || lost || !width || !height || !order.length) return;
    const col = plotWidth / order.length;
    const radius = Math.min(39, col * 0.32);
    const floor = height - plotY - plotHeight - 15;
    for (let index = 0; index < order.length; index++) {
      const entry = order[index], { pet, row } = entry;
      const returnAt = sim && canMove ? heightAt(entry, now) : row.ret;
      const x = plotX + col * (index + 0.5);
      const top = height - plotY - (yPct(returnAt) / 100) * plotHeight;
      const gauge = Math.max(10, top - floor);
      const lip = Math.max(5, Math.min(10, radius * 0.25));
      const scale = Math.min(petSpace * 0.9 / entry.height, petSpace * 0.89 / entry.width);

      entry.stem.position.set(x, viewY(floor + (gauge - lip * 0.55) * 0.5), 0);
      entry.stem.scale.set(radius, viewY(gauge - lip * 0.55), radius);
      entry.cap.position.set(x, viewY(top - lip * 0.5), 0);
      entry.cap.scale.set(radius, viewY(lip), radius);
      pet.root.position.set(x, viewY(top), 0);
      pet.root.scale.setScalar(scale);
      pet.root.rotation.y = index % 2 ? -0.13 : 0.12;

      const since = now - entry.changedAt;
      const response = canMove && sim && since >= 160 && since < 780 ? Math.sin(Math.PI * (since - 160) / 620) : 0;
      const sincePoke = now - entry.pokedAt;
      const poke = canMove && sincePoke < 580 ? Math.sin(Math.PI * sincePoke / 580) : 0;
      const hop = entry.reaction > FLAT ? response : 0;
      const sigh = entry.reaction < -FLAT ? response : 0;
      const breath = canMove ? Math.sin(now * 0.0021 + index * 2.1) * 0.012 : 0;
      const think = sim && row.thinking ? 1 : 0;
      pet.hop.position.y = Math.max(hop * 0.3, poke * 0.22);
      pet.squash.scale.set(1 + sigh * 0.08 - breath * 0.3, 1 - sigh * 0.15 + breath, 1 + sigh * 0.08);
      pet.turn.rotation.set(0.22 * sigh - think * 0.13, 0, -think * 0.14 + sigh * 0.07);
      pet.arms[0].rotation.z = -0.55 - hop * 0.68;
      pet.arms[1].rotation.z = 0.55 + hop * 0.68 + think * 0.42;
      const eyelid = 1 - sigh * 0.6;
      for (let eye = 0; eye < pet.eyeMeshes.length; eye++) pet.eyeMeshes[eye].scale.y = pet.eyeSY[eye] * eyelid;
      pet.shadow.scale.set(1.23 - pet.hop.position.y, 1, 0.94 - pet.hop.position.y);
      (pet.shadow.material as THREE.MeshBasicMaterial).opacity = 0.26 - pet.hop.position.y * 0.33;
    }

    renderer.render(scene, camera);
    if (!rendered) {
      rendered = true;
      host.setAttribute("data-rendered", "");
    }
    if (canMove) queue();
  }

  function queue() {
    if (visible && !lost && !frame) frame = requestAnimationFrame(draw);
  }

  function setVisible(active: boolean) {
    visible = active;
    if (visible) queue();
    else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function setTheme() {
    const dark = document.documentElement.dataset.theme === "dark";
    stemMat.color.set(dark ? "#454b60" : "#c4c2d2");
    capMat.color.set(dark ? "#646f87" : "#e2e0ec");
    scene.environmentIntensity = dark ? 0.28 : 0.38;
    queue();
  }
  function onLoss(event: Event) {
    event.preventDefault();
    lost = true;
    setVisible(false);
    host.removeAttribute("data-rendered");
    canvas.hidden = true;
  }

  const resize = new ResizeObserver(layout);
  resize.observe(host);
  const theme = new MutationObserver(setTheme);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  canvas.addEventListener("webglcontextlost", onLoss);
  setTheme();
  update(initial, example, motionOK);

  return {
    update,
    setVisible,
    poke(id) {
      const entry = entries.get(id);
      if (entry && canMove) entry.pokedAt = performance.now();
    },
    dispose() {
      setVisible(false);
      resize.disconnect();
      theme.disconnect();
      canvas.removeEventListener("webglcontextlost", onLoss);
      host.removeAttribute("data-rendered");
      for (const entry of entries.values()) remove(entry);
      kit.dispose();
      stemGeo.dispose();
      capGeo.dispose();
      stemMat.dispose();
      capMat.dispose();
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
