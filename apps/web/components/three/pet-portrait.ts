import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createKit } from "./stage/kit";
import { addLights } from "./stage/lighting";
import { stageTheme } from "./stage/logic";
import { disposePet, makePet } from "./stage/pets3d";

export interface PortraitRequest {
  seed: string;
  hint: string;
  version: number;
  px: number;
  proud?: boolean;
}

/** Renders a succession of portraits through one context. The pixel data outlives each disposable rig. */
export function createPetPortraitRenderer({ shadows = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = stageTheme(false).env;
  const light = addLights(scene);
  const kit = createKit();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 80);
  const box = new THREE.Box3();
  const center = new THREE.Vector3(), size = new THREE.Vector3();
  const elevation = THREE.MathUtils.degToRad(15), tanFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

  return {
    render({ seed, hint, version, px, proud }: PortraitRequest) {
      if (renderer.getContext().isContextLost()) throw new Error("Clay portrait context lost");
      renderer.setSize(px, px, false);
      const pet = makePet(kit, seed, hint, { segments: px <= 128 ? 22 : 28, version });
      pet.turn.rotation.set(proud ? -0.1 : 0, -0.32, 0);
      if (proud) { pet.arms[0].rotation.z -= 0.4; pet.arms[1].rotation.z += 0.4; }
      scene.add(pet.root);
      try {
        pet.root.updateMatrixWorld(true);
        box.setFromObject(pet.squash).getCenter(center);
        box.getSize(size);
        const radius = Math.max(size.x, size.y) * 0.66 / tanFov;
        camera.position.set(center.x, center.y + Math.sin(elevation) * radius, center.z + Math.cos(elevation) * radius);
        camera.lookAt(center.x, center.y - size.y * 0.06, center.z);
        renderer.render(scene, camera);
        const url = renderer.domElement.toDataURL("image/webp", 0.92);
        if (!url.startsWith("data:image/")) throw new Error("Clay portrait export failed");
        return url;
      } finally {
        disposePet(pet, kit);
      }
    },
    dispose() {
      light.shadow.dispose();
      kit.dispose();
      environment.dispose();
      renderer.dispose();
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    },
  };
}
