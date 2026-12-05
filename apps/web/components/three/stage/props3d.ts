// The playground: one rounded plinth on an endless paper floor, a seesaw, a ladder slide, three soft blocks and a ball.
// Five pastel neutrals only, so the pets stay the stars.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { materials, mergeStatic, mesh, type Kit } from "./kit";
import { stageTheme } from "./logic";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const COL = { sage: "#B9C8B0", sand: "#E7D6BF", mist: "#BFCDDD", blush: "#EDB9AA", cream: "#F4EFE7", oak: "#E4D2B6", lilac: "#CFC5E3" } as const;
export const PLINTH_R = 3.5;
export const BALL_R = 0.3;

export function buildProps(scene: THREE.Scene, kit: Kit) {
  const M = materials();
  const light = stageTheme(false);
  const R = PLINTH_R;

  // Plinth: radial rings (long sliver triangles streak in the shadow pass), a rounded lip, a flat underside.
  const plinthMat = M.matte(light.plinth, { roughness: 0.7, clearcoat: 0.15 }, true);
  const pts: THREE.Vector2[] = [];
  for (let r = 0; r < R - 0.22; r += 0.25) pts.push(new THREE.Vector2(r, 0));
  pts.push(new THREE.Vector2(R - 0.22, 0));
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(R - 0.22 + Math.sin(a) * 0.22, -0.22 + Math.cos(a) * 0.22)); }
  pts.push(new THREE.Vector2(R, -0.5), new THREE.Vector2(R - 0.06, -0.56), new THREE.Vector2(0, -0.56));
  scene.add(mesh(new THREE.LatheGeometry(pts, 160), plinthMat, false)); // receives only: self-shadowing a flat top only adds acne
  const grooveMat = M.matte(light.groove, {}, true);
  const groove = new THREE.Mesh(new THREE.TorusGeometry(R - 0.38, 0.012, 8, 200).rotateX(Math.PI / 2), grooveMat);
  groove.position.y = -0.004;
  groove.receiveShadow = true;
  scene.add(groove);
  const floorShadow = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x3a2a1c, opacity: light.floorShadow }));
  floorShadow.position.y = -0.56;
  floorShadow.receiveShadow = true;
  scene.add(floorShadow);
  const floorBlob = kit.blob(R * 2.7, R * 2.3, light.floorBlob);
  floorBlob.position.y = -0.555;
  scene.add(floorBlob);

  // Seesaw
  const seesaw = new THREE.Group();
  seesaw.position.set(-1.4, 0, -0.85);
  seesaw.rotation.y = 0.18;
  seesaw.scale.setScalar(0.85);
  scene.add(seesaw);
  const plank = new THREE.Group();
  plank.position.y = 0.5;
  seesaw.add(plank);
  const base = mesh(new RoundedBoxGeometry(0.42, 0.5, 0.42, 4, 0.12), M.matte(COL.sage));
  base.scale.set(1, 1, 0.9);
  base.position.y = 0.25;
  seesaw.add(base);
  const hub = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.52, 24).rotateX(Math.PI / 2), M.matte(COL.cream));
  hub.position.y = 0.5;
  seesaw.add(hub);
  plank.add(mesh(new RoundedBoxGeometry(3.1, 0.1, 0.48, 4, 0.045), M.matte(COL.oak)));
  for (const s of [-1, 1]) {
    const handle = mesh(new THREE.TorusGeometry(0.12, 0.028, 10, 24, Math.PI), M.matte(COL.blush));
    handle.position.set(s * 0.95, 0.05, 0);
    handle.rotation.y = Math.PI / 2;
    plank.add(handle);
  }
  seesaw.add(kit.blob(3.6, 1.2, 0.14));

  // Slide: a ladder, a small deck and a curved chute, one toy piece.
  const slide = new THREE.Group();
  slide.position.set(1.5, 0, -1.25);
  slide.rotation.y = -0.62;
  slide.scale.setScalar(0.85);
  scene.add(slide);
  const chute = new THREE.CubicBezierCurve(new THREE.Vector2(0, 1.3), new THREE.Vector2(0.75, 1.26), new THREE.Vector2(0.95, 0.1), new THREE.Vector2(1.85, 0.08));
  {
    const top = chute.getPoints(48), shp = new THREE.Shape();
    shp.moveTo(top[0].x, top[0].y);
    top.forEach((p) => shp.lineTo(p.x, p.y));
    shp.lineTo(1.85, 0);
    shp.lineTo(1.1, 0);
    const under = new THREE.CubicBezierCurve(new THREE.Vector2(1.1, 0), new THREE.Vector2(0.7, 0.05), new THREE.Vector2(0.55, 1.0), new THREE.Vector2(0, 1.16));
    under.getPoints(24).forEach((p) => shp.lineTo(p.x, p.y));
    const geo = new THREE.ExtrudeGeometry(shp, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 4, curveSegments: 4 });
    geo.translate(0, 0, -0.3);
    slide.add(mesh(geo, M.matte(COL.mist)));
    for (const s of [-1, 1]) {
      const rail = new THREE.CatmullRomCurve3(chute.getPoints(20).map((p) => V(p.x, p.y + 0.1, s * 0.34)));
      slide.add(mesh(new THREE.TubeGeometry(rail, 48, 0.035, 10, false), M.matte(COL.cream)));
    }
    const deck = mesh(new RoundedBoxGeometry(0.66, 0.1, 0.74, 4, 0.04), M.matte(COL.cream));
    deck.position.set(-0.3, 1.26, 0);
    slide.add(deck);
    for (const s of [-1, 1]) {
      const post = mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.75, 16), M.matte(COL.cream));
      post.position.set(-0.62, 0.87, s * 0.32);
      slide.add(post);
      const post2 = mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.3, 16), M.matte(COL.cream));
      post2.position.set(0.02, 0.65, s * 0.32);
      slide.add(post2);
      const knob = mesh(new THREE.SphereGeometry(0.07, 16, 12), M.matte(COL.blush));
      knob.position.set(-0.62, 1.76, s * 0.32);
      slide.add(knob);
    }
    for (let i = 0; i < 4; i++) {
      const rung = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.64, 12).rotateX(Math.PI / 2), M.matte(COL.sand));
      rung.position.set(-0.62, 0.28 + i * 0.3, 0);
      slide.add(rung);
    }
    const sb = kit.blob(3.2, 1.6, 0.16);
    sb.position.x = 0.6;
    slide.add(sb);
  }

  // Blocks: three plain soft cubes.
  const blocks = new THREE.Group();
  blocks.position.set(2.25, 0, 0.95);
  blocks.rotation.y = -0.35;
  scene.add(blocks);
  const block = (c: string, s: number, x: number, y: number, z: number, ry: number) => {
    const m = mesh(new RoundedBoxGeometry(s, s, s, 4, s * 0.18), M.matte(c));
    m.position.set(x, y + s / 2, z);
    m.rotation.y = ry;
    blocks.add(m);
  };
  block(COL.sage, 0.56, 0, 0, 0, 0.1);
  block(COL.lilac, 0.48, 0.58, 0, 0.12, -0.25);
  block(COL.sand, 0.44, 0.22, 0.56, 0.04, 0.4);
  blocks.add(kit.blob(1.7, 1.2, 0.2));

  // Ball: one pastel ball with a cream band, so you can see it roll.
  const ball = new THREE.Group();
  scene.add(ball);
  const ballSpin = new THREE.Group();
  ballSpin.position.y = BALL_R;
  ball.add(ballSpin);
  const ballMat = M.matte(COL.blush, { roughness: 0.45, clearcoat: 0.6 }, true);
  ballMat.onBeforeCompile = (s) => {
    s.vertexShader = "varying vec3 vP;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    s.fragmentShader = "varying vec3 vP;\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\nfloat bd = 1.0 - smoothstep(.055, .07, abs(vP.y));\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95,.93,.89), bd);");
  };
  ballMat.customProgramCacheKey = () => "ball-band";
  ballSpin.add(mesh(new THREE.SphereGeometry(BALL_R, 48, 32), ballMat));
  ball.add(kit.blob(0.85, 0.85, 0.34));

  // Static pieces collapse to one draw call per material; the plank keeps rocking as one piece.
  mergeStatic(seesaw, new Set<THREE.Object3D>([plank]), kit);
  mergeStatic(plank, new Set(), kit);
  mergeStatic(slide, new Set(), kit);
  mergeStatic(blocks, new Set(), kit);

  /** Theme: the plinth, its groove and the floor shadows follow the page; the props keep their pastels. */
  function setTheme(dark: boolean) {
    const t = stageTheme(dark);
    plinthMat.color.set(t.plinth);
    grooveMat.color.set(t.groove);
    floorShadow.material.opacity = t.floorShadow;
    (floorBlob.material as THREE.MeshBasicMaterial).opacity = t.floorBlob;
    return t;
  }

  return { seesaw, plank, slide, chute, ball, ballSpin, setTheme };
}
export type Props3d = ReturnType<typeof buildProps>;
