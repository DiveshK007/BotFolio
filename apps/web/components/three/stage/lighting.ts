// Studio light: a soft room environment, one warm key with soft shadows, a cool hemisphere fill and a warm low kicker.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export function addLights(scene: THREE.Scene) {
  const key = new THREE.DirectionalLight(0xfff6ea, 2.7);
  key.position.set(-5.5, 10, 6.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 2, far: 30 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.radius = 3;
  key.shadow.blurSamples = 12;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  const kick = new THREE.DirectionalLight(0xffe2c8, 0.6);
  kick.position.set(7, 3, -4);
  scene.add(key, new THREE.HemisphereLight(0xf4f1ff, 0xe9dccb, 0.42), kick);
  return key;
}

/** Image-based light from three's RoomEnvironment. Called again after a lost WebGL context is restored. */
export function makeEnvironment(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const tex = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  return tex;
}
