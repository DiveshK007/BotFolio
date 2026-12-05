// Browser half of scripts/pets/render.mjs: one clay pet from the hero stage's own code (pets3d, kit, lighting), framed
// as a 3/4 portrait on a transparent background. Bundled by render.mjs; never shipped.
import * as THREE from "three";
import { createKit } from "../../components/three/stage/kit";
import { addLights, makeEnvironment } from "../../components/three/stage/lighting";
import { stageTheme } from "../../components/three/stage/logic";
import { makePet } from "../../components/three/stage/pets3d";

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping; // as the stage: keeps the DNA colours true
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const kit = createKit();

/** Renders one pet to a WebP data URL, `px` square. */
(window as unknown as { renderPet: unknown }).renderPet = (seed: string, hint: string, px: number) => {
  renderer.setSize(px, px, false);
  const scene = new THREE.Scene();
  const env = makeEnvironment(renderer);
  scene.environment = env;
  scene.environmentIntensity = stageTheme(false).env;
  addLights(scene);
  const pet = makePet(kit, seed, hint);
  pet.turn.rotation.y = -0.32; // a three-quarter turn, as the house pets stand on the stage
  scene.add(pet.root);
  // Frame the pet (antenna to contact shadow) with a little air, from the stage's 15 degree elevation.
  pet.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(pet.squash);
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 80);
  const el = THREE.MathUtils.degToRad(15), r = (Math.max(size.x, size.y) * 0.66) / Math.tan(THREE.MathUtils.degToRad(13));
  cam.position.set(c.x, c.y + Math.sin(el) * r, c.z + Math.cos(el) * r);
  cam.lookAt(c.x, c.y - size.y * 0.06, c.z);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL("image/webp", 0.92);
  scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); });
  env.dispose();
  return url;
};
