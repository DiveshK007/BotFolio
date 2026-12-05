// Who does what on the stage, frame by frame. Positions are functions of the stage clock `t`; `dt` drives the springs.
import * as THREE from "three";
import type { Pet } from "./pets3d";
import type { Props3d } from "./props3d";
import { BALL_R } from "./props3d";
import { shouldHop } from "./logic";

const { clamp, damp } = THREE.MathUtils;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const FRONT = V(0.5, 0, 1.75);

export interface Cast { see1: Pet; see2: Pet; baller: Pet; slider: Pet }
export interface Ctx {
  camera: THREE.Camera;
  props: Props3d;
  house: Cast;
  mine: () => Pet | null;
  leaving: Pet[];
  /** Pointer in clip space, smoothed by step(); `active` once a mouse has moved. Touch never steers the pets. */
  ptr: { x: number; y: number; active: boolean };
  /** ms since the last keystroke (huge when nobody typed). */
  sinceTyping: () => number;
  /** Still mode: no blinks, no hops, no raised hand; the frame must look calm. */
  still: () => boolean;
  onLeft: (p: Pet) => void;
}

const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
const arms = (p: Pet, a: number, b = a) => { p.arms[0].rotation.z = -0.55 - a; p.arms[1].rotation.z = 0.55 + b; };
const SLIDE_WALK = new THREE.CatmullRomCurve3([V(2.15, 0, 0), V(1.9, 0, 0.8), V(0.6, 0, 0.95), V(-0.8, 0, 0.8), V(-1.0, 0, 0)]);
const ballPath = (a: number) => V(-1.6 + Math.cos(a) * 0.8, 0, 0.72 + Math.sin(a) * 0.45 + Math.sin(a * 2) * 0.08);

export function createChoreo(ctx: Ctx) {
  const ptrS = new THREE.Vector2(-0.4, -0.6);
  let lastHop = 0;
  const { camera, props, house } = ctx;

  const ndc = (obj: THREE.Object3D, y: number) => { obj.getWorldPosition(tmp); tmp.y += y; return tmp.project(camera); };

  function lookAtPointer(p: Pet, dt: number, k = 1) {
    const n = ndc(p.root, 0.7 * p.s);
    const gx = ptrS.x - n.x, gy = ptrS.y - n.y;
    p.yaw = damp(p.yaw, clamp(gx * 1.1, -0.65, 0.65) * k, 5, dt);
    p.pitch = damp(p.pitch, clamp(-gy * 0.55, -0.3, 0.25) * k, 5, dt);
    p.turn.rotation.y = p.yaw;
    p.turn.rotation.x = p.pitch;
    p.look.set(clamp(gx * 0.4, -1, 1), clamp(gy * 0.4, -1, 1));
  }

  // Drop and hop physics shared by every pet: gravity, a squash on each landing, two small bounces; blinks; breathing.
  function common(p: Pet, t: number, dt: number) {
    if (p.delay > 0) { p.delay -= dt; if (p.delay <= 0) p.root.visible = true; return; }
    if (p.grow < 1) { p.grow = Math.min(1, p.grow + dt * 3.2); const k = p.grow - 1; p.root.scale.setScalar(p.s * (1 + 2.2 * k * k * k + 1.2 * k * k)); } // ease-out-back pop
    else if (p.dropping) {
      p.vy -= 22 * dt; p.y += p.vy * dt;
      if (p.y <= 0) { p.y = 0; if (Math.abs(p.vy) > 1.6) { p.sqv += Math.abs(p.vy) * 0.55; p.vy = -p.vy * 0.32; } else { p.vy = 0; p.dropping = false; } }
    }
    p.hop.position.y += p.y;
    if (ctx.still()) { p.blink = 0; p.blinkAt = 3; }
    p.blinkAt -= dt;
    if (p.blinkAt < 0) { p.blink = 0.14; p.blinkAt = 2.2 + Math.random() * 3.5; }
    p.blink = Math.max(0, p.blink - dt);
    const b = p.blink > 0 ? 1 - Math.sin((p.blink / 0.14) * Math.PI) * 0.9 : 1;
    p.eyeMeshes.forEach((e, i) => (e.scale.y = p.eyeSY[i] * b));
    p.eTex.offset.set(-p.look.x * 0.07, -p.look.y * 0.06); // irises follow what the pet looks at
    p.sqv += (-180 * p.sq - 11 * p.sqv) * dt; p.sq += p.sqv * dt;
    const breathe = Math.sin(t * 2.1 + p.root.id) * 0.012;
    const s = clamp(p.sq, -0.35, 0.35);
    p.squash.scale.set(1 + s * 0.5 - breathe * 0.5, 1 - s + breathe, 1 + s * 0.5 - breathe * 0.5);
    // the contact shadow tightens and darkens as the pet nears the ground
    const f = 1 / (1 + Math.max(0, p.hop.position.y) * 1.4);
    p.shadow.scale.set(1.3 * (0.6 + 0.4 * f), 1, 1.0 * (0.6 + 0.4 * f));
    (p.shadow.material as THREE.MeshBasicMaterial).opacity = (p.shadow.userData.base as number) * f;
  }

  function step(t: number, dt: number) {
    ptrS.x = damp(ptrS.x, ctx.ptr.active ? ctx.ptr.x : -0.45 + Math.sin(t * 0.4) * 0.1, 4, dt);
    ptrS.y = damp(ptrS.y, ctx.ptr.active ? ctx.ptr.y : -0.55, 4, dt);

    // seesaw: a slow rock; each rider bounces off the ground on the down beat
    const th = Math.sin(t * 1.25) * 0.2;
    props.plank.rotation.z = th;
    ([[house.see1, -1.32], [house.see2, 1.32]] as const).forEach(([p, x], i) => {
      tmp2.set(x, 0.05, 0);
      props.plank.localToWorld(tmp2);
      p.root.position.copy(tmp2);
      p.root.rotation.y = props.seesaw.rotation.y + (i ? -0.35 : 0.35);
      p.squash.rotation.z = th;
      const up = (i ? -1 : 1) * Math.cos(t * 1.25);
      p.hop.position.y = Math.max(0, (i ? th : -th) > 0.17 ? (Math.abs(th) - 0.17) * 1.2 : 0);
      arms(p, 0.4 + up * 0.45);
      lookAtPointer(p, dt, 0.5);
      if (Math.abs(th) > 0.199 && (i ? th : -th) < -0.199) { if (!p.kicked) { p.sqv += 4; p.kicked = true; } } else p.kicked = false;
    });

    // ball game: the doctor nudges the ball round an easy loop
    const bl = house.baller, ph = t * 0.42;
    const pp = ballPath(ph), pn = ballPath(ph + 0.02);
    bl.root.position.copy(pp);
    bl.root.rotation.y = Math.atan2(pn.x - pp.x, pn.z - pp.z);
    const stepPh = t * 9;
    bl.hop.position.y = Math.abs(Math.sin(stepPh)) * 0.05;
    bl.squash.rotation.z = Math.sin(stepPh) * 0.07;
    arms(bl, 0.9 + Math.sin(stepPh) * 0.1, 0.9 - Math.sin(stepPh) * 0.1);
    bl.turn.rotation.y = damp(bl.turn.rotation.y, 0, 4, dt);
    bl.turn.rotation.x = 0.12;
    bl.look.set(0, -0.5);
    const prev = props.ball.position.clone();
    props.ball.position.copy(ballPath(ph + 0.42));
    const mv = props.ball.position.clone().sub(prev), dist = mv.length();
    if (dist > 0 && dist < 0.5) props.ballSpin.rotateOnWorldAxis(V(mv.z, 0, -mv.x).normalize(), dist / BALL_R);

    // slide loop: sit on the deck, slide, hop off, walk round, climb
    const sl = house.slider, u = t % 8.4;
    const loc = V(0, 0, 0);
    let yaw = Math.PI / 2, lean = 0, armUp = 0.3, hopY = 0, look = false;
    if (u < 1.4) { loc.set(-0.3, 1.31, 0); look = true; armUp = 0.25 + Math.sin(u * 6) * 0.05; }
    else if (u < 2.35) {
      const e = Math.pow((u - 1.4) / 0.95, 1.7), pt = props.chute.getPoint(e), tg = props.chute.getTangent(e);
      loc.set(pt.x, pt.y, 0); lean = Math.atan2(tg.y, tg.x); armUp = 1.5;
    } else if (u < 2.85) { const k = (u - 2.35) / 0.5, e = 1 - Math.pow(1 - k, 3); loc.set(1.85 + e * 0.3, 0, 0); armUp = 1.5 - k; hopY = Math.sin(k * Math.PI) * 0.12; }
    else if (u < 6.3) {
      const k = (u - 2.85) / 3.45, e = k * k * (3 - 2 * k), q = SLIDE_WALK.getPointAt(e), q2 = SLIDE_WALK.getPointAt(Math.min(1, e + 0.01));
      loc.copy(q); yaw = Math.atan2(q2.x - q.x, q2.z - q.z); hopY = Math.abs(Math.sin(u * 8.5)) * 0.05; armUp = 0.35;
      sl.squash.rotation.z = Math.sin(u * 8.5) * 0.07;
    } else if (u < 7.7) { const k = (u - 6.3) / 1.4; loc.set(-1.0 + k * 0.35, k * 1.31, 0); armUp = 1.2 + Math.sin(k * 20) * 0.3; }
    else { const k = (u - 7.7) / 0.7, e = k * k * (3 - 2 * k); loc.set(-0.65 + e * 0.35, 1.31 + Math.sin(k * Math.PI) * 0.12, 0); }
    if (u < 2.85 || u >= 6.3) sl.squash.rotation.z = lean;
    props.slide.localToWorld(loc);
    sl.root.position.copy(loc);
    sl.root.rotation.y = props.slide.rotation.y + yaw;
    sl.hop.position.y = hopY;
    arms(sl, armUp);
    if (look) lookAtPointer(sl, dt, 0.8);
    else { sl.turn.rotation.y = damp(sl.turn.rotation.y, 0, 6, dt); sl.turn.rotation.x = damp(sl.turn.rotation.x, 0, 6, dt); sl.look.set(0, 0); }

    // yours: drops in with a squash-bounce, then idles, hops now and then, watches the pointer
    const p = ctx.mine();
    if (p) {
      const still = ctx.still();
      if (!still && shouldHop(t, lastHop, ctx.sinceTyping(), p.dropping)) { lastHop = t; p.vy = 3.4; p.dropping = true; p.sqv -= 2; }
      p.hop.position.y = 0; // common() adds the drop/hop height
      const thinking = !still && ctx.sinceTyping() < 900;
      const idle = (o: number) => 0.15 + Math.sin(t * 2.1 + o) * 0.06;
      arms(p, p.dropping ? 0.9 : idle(0), p.dropping ? 0.9 : thinking ? 1.6 : idle(1));
      lookAtPointer(p, dt, 1);
      if (thinking) { p.look.set(0.4, 0.8); p.turn.rotation.z = damp(p.turn.rotation.z, 0.12, 6, dt); }
      else p.turn.rotation.z = damp(p.turn.rotation.z, 0, 6, dt);
    }
    for (const q of ctx.leaving) {
      q.leaving += dt;
      const k = Math.min(1, q.leaving / 0.32);
      q.root.scale.setScalar(q.s * (1 - k) * (1 + Math.sin(k * Math.PI) * 0.2));
      q.root.position.x = FRONT.x - k * 0.3;
      q.hop.position.y = Math.sin(k * Math.PI) * 0.4;
      if (k >= 1) ctx.onLeft(q);
    }
    for (const q of [house.see1, house.see2, house.baller, house.slider, p]) if (q) common(q, t, dt);
  }

  /** Where the bubble's tail points: just above your pet's head, in clip space. */
  function headNdc() {
    const p = ctx.mine();
    if (!p) return null;
    p.root.getWorldPosition(tmp);
    tmp.y += (p.headY + 0.32) * p.s + p.hop.position.y;
    return tmp.project(camera);
  }

  return { step, headNdc };
}
