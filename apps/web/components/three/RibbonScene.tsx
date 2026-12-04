"use client";

import { useEffect, useRef } from "react";
import type { MotionValue } from "framer-motion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { useMotionOK } from "../motion/useMotionOK";
import type { RibbonFocus } from "./focus";

export type RibbonSceneProps = {
  variant?: "hero" | "compact";
  className?: string;
  /** 0 at the top of the hero, 1 once it has scrolled away: twists and drifts the ribbon */
  progress?: MotionValue<number>;
  onReady?: () => void;
  /** Strand to brighten (the others dim slightly). null or omitted: all strands at rest. */
  focus?: RibbonFocus | null;
};

// DESIGN.md fixes these three stops. Interpolated in linear RGB (three's working space), so the midpoints stay clear of grey.
const STOPS = ["#FFC93C", "#FF5C7A", "#4C5BFF"].map((c) => new THREE.Color(c));
const FEEDS = 5; // BTC, ETH, SOL, XRP, Gold: one strand each
const FEED_INDEX: Record<RibbonFocus, number> = { BTC: 0, ETH: 1, SOL: 2, XRP: 3, GOLD: 4 };
const FOCUS_MS = 130; // time constant: the strands settle in about 400 ms
const SPAN = 12; // length of the braid along x, scene units
const WAVE = 1.0; // spine swing: the braid rises and falls across the band
const BRAID_R = 0.95; // helix radius; wide enough that five strands read as five
const TURNS = 2.2; // about one full twist in the visible part of the band
const TUBE_R = 0.085;
const SPINE_MID = Math.sin(Math.PI * 0.6); // spine height at u = 0.5
const INTRO_MS = 1600;
const CAM_Z = 15;
const FOV = 28;
const DPR_CAP = 1.5;

function strandPoint(i: number, u: number, out: THREE.Vector3): THREE.Vector3 {
  const a = (Math.PI * 2 * i) / FEEDS + u * TURNS * Math.PI * 2;
  // Flattened helix around a gently waving spine: strands wind round each other instead of sitting in a tube.
  // The spine is centred on u = 0.5 so the middle of the visible band sits on the box centre.
  return out.set((u - 0.5) * SPAN, WAVE * (Math.sin(u * Math.PI * 1.2) - SPINE_MID) + BRAID_R * Math.cos(a), BRAID_R * 0.55 * Math.sin(a));
}

function gradientAt(t: number, out: THREE.Color): THREE.Color {
  const x = Math.min(Math.max(t, 0), 1) * (STOPS.length - 1);
  const i = Math.min(Math.floor(x), STOPS.length - 2);
  return out.copy(STOPS[i]).lerp(STOPS[i + 1], x - i);
}

export function RibbonScene({ variant = "hero", className, progress, onReady, focus = null }: RibbonSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const motionOK = useMotionOK();
  // Read inside the rAF loop and the listeners, which outlive renders.
  const motionRef = useRef(motionOK);
  const kickRef = useRef<() => void>(() => {});
  const onReadyRef = useRef(onReady);
  const focusRef = useRef(focus);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    focusRef.current = focus;
    kickRef.current();
  }, [focus]);

  useEffect(() => {
    motionRef.current = motionOK;
    kickRef.current();
  }, [motionOK]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    // Neutral keeps hue: ACES pulled the blue stop toward lilac and washed the highlights out.
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;pointer-events:none";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTex = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    scene.environment = envTex;
    scene.environmentIntensity = 0.3;

    const key = new THREE.DirectionalLight(0xffffff, 1.3);
    key.position.set(4, 6, 7);
    // Lower key and environment: at full strength the blue stop clips and the tone map pushes it to lilac.
    const rim = new THREE.DirectionalLight(0x8fa2ff, 1.6); // cool rim from behind
    rim.position.set(-7, -3, -6);
    scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.08));

    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
    camera.position.z = CAM_Z;

    // Satin without a white sheen: a low-roughness base and a light clearcoat, so the stops keep their hue.
    const group = new THREE.Group();
    scene.add(group);
    const strands: { mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial; indexCount: number; level: number }[] = [];
    const col = new THREE.Color();
    for (let i = 0; i < FEEDS; i++) {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 160; s++) pts.push(strandPoint(i, s / 160, new THREE.Vector3()));
      const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
      const geo = new THREE.TubeGeometry(curve, 320, TUBE_R, 14, false);
      // uv.x runs 0..1 along the tube: the full stop run from sun to blue along the length. Each strand starts a little further on, so at any x the five strands still differ.
      const uv = geo.attributes.uv;
      const colors = new Float32Array(uv.count * 3);
      for (let v = 0; v < uv.count; v++) {
        // The camera shows the middle of the braid (u about 0.2 to 0.8): the stops span that run, so blue reaches the right edge.
        // Strand offsets of 0.06 keep the five tints apart, so the focused strand reads as one strand.
        gradientAt(THREE.MathUtils.clamp((uv.getX(v) - 0.2) / 0.6, 0, 1) * 0.76 + i * 0.06, col);
        colors.set([col.r, col.g, col.b], v * 3);
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      // One material per strand so each can be lit or dimmed on its own (the focus feature).
      const mat = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.4,
        metalness: 0,
        clearcoat: 0.25,
        clearcoatRoughness: 0.3,
        envMapIntensity: 0.6,
        emissive: 0xffffff,
        emissiveIntensity: 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);
      strands.push({ mesh, mat, indexCount: geo.index?.count ?? 0, level: 0.5 });
    }

    let raf = 0;
    let visible = true;
    let disposed = false;
    let ready = false;
    let curX = 0;
    let curY = 0;
    let tgtX = 0;
    let tgtY = 0;
    const t0 = performance.now();
    let baseScale = 1;

    const fit = () => {
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // Braid height fills about 86% of the box; the width bleeds off the band, so the visible part is the middle of the braid.
      const halfH = CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      // Only part of the braid is in view at once, so the fill target is over 100% of the nominal amplitude.
      baseScale = THREE.MathUtils.clamp((halfH * 1.1) / (WAVE + BRAID_R + TUBE_R), 0.5, 2.2) * (variant === "compact" ? 0.8 : 1);
    };

    let lastT = performance.now();
    const render = (now: number) => {
      const animated = motionRef.current;
      const elapsed = now - t0;
      const draw = animated ? easeOutCubic(Math.min(elapsed / INTRO_MS, 1)) : 1;
      for (const s of strands) s.mesh.geometry.setDrawRange(0, Math.floor(s.indexCount * draw));

      // Levels: 1 = lit, 0.5 = rest (no focus), 0 = dimmed. Reduced motion jumps straight to the target.
      const dt = Math.min(Math.max(now - lastT, 0), 64);
      lastT = now;
      const k = animated ? 1 - Math.exp(-dt / FOCUS_MS) : 1;
      const fi = focusRef.current ? FEED_INDEX[focusRef.current] : -1;
      strands.forEach((s, i) => {
        const target = fi < 0 ? 0.5 : i === fi ? 1 : 0;
        s.level += (target - s.level) * k;
        s.mat.color.setScalar(0.6 + 0.7 * s.level);
        // Lit strand also glows white, so focus reads as light, not as a fourth hue.
        s.mat.emissiveIntensity = Math.max(0, s.level - 0.5) * 0.5;
      });

      curX += (tgtX - curX) * 0.06;
      curY += (tgtY - curY) * 0.06;
      const p = progress?.get() ?? 0;
      const flow = animated ? (now / 1000) * 0.08 : 0; // slow twist along the ribbon axis
      group.rotation.set(flow + p * 1.4 + curY * 0.05, curX * 0.16, -curX * 0.04);
      group.position.y = -p * 1.6;
      group.scale.setScalar(baseScale * (1 - p * 0.2));

      renderer.render(scene, camera);
      if (!ready) {
        ready = true;
        onReadyRef.current?.();
      }
    };

    // One loop, started only when visible and motion is on. Reduced motion renders a single frame per change.
    const frame = (now: number) => {
      raf = 0;
      render(now);
      if (motionRef.current && visible && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (disposed || raf) return;
      if (!visible || document.hidden) return;
      raf = requestAnimationFrame(frame);
    };
    kickRef.current = kick;

    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      if (visible) kick();
    });
    io.observe(host);

    const onVis = () => kick();
    document.addEventListener("visibilitychange", onVis);

    const onMove = (e: PointerEvent) => {
      if (!motionRef.current) return;
      tgtX = (e.clientX / window.innerWidth) * 2 - 1;
      tgtY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const ro = new ResizeObserver(() => {
      fit();
      kick();
    });
    ro.observe(host);
    fit();

    const unsubProgress = progress?.on("change", kick);
    if (!motionRef.current) render(performance.now()); else kick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      unsubProgress?.();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      kickRef.current = () => {};
      for (const s of strands) {
        s.mesh.geometry.dispose();
        s.mat.dispose();
      }
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [variant, progress]);

  return <div ref={hostRef} className={className} aria-hidden="true" />;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
