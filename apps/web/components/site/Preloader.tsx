"use client";

import { useEffect, useRef } from "react";
import { animate, cubicBezier } from "animejs";
import { EASE_OUT, EASE_OUT_CSS } from "@/components/motion/tokens";
import { sceneAvailable } from "@/components/three/webgl";
import {
  canLift,
  displayTarget,
  type GateElement,
  type Milestone,
  PRELOAD_DONE_EVENT,
  PRELOAD_INTRO_KEY,
  SCENE_TIMEOUT_MS,
} from "./preloader-logic";
import s from "./Preloader.module.css";

const LIFT_MS = 900;
const HOLD_AT_FULL_MS = 180;
const TICK_MS = 50;

/**
 * First-visit loader on "/" (the head script decides; see preloader-logic.ts). The markup is server-rendered and hidden
 * until data-preload="on". Progress is real: the rail and the counter read the same animated value, fed by milestones.
 */
export function Preloader() {
  const rootRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const wordRef = useRef<HTMLSpanElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const rail = railRef.current;
    const count = countRef.current;
    const word = wordRef.current;
    const status = statusRef.current;
    if (document.documentElement.dataset.preload !== "on" || !root || !rail || !count || !word || !status) return;

    let alive = true;
    let lifting = false;
    const done = new Set<Milestone>();
    const state = { p: 0 };
    let goal = 0;
    let tween: { pause(): void } | undefined;
    const timers: number[] = [];
    const ease = cubicBezier(EASE_OUT[0], EASE_OUT[1], EASE_OUT[2], EASE_OUT[3]);

    const paint = () => {
      rail.style.transform = `scaleX(${state.p})`;
      count.textContent = String(Math.round(state.p * 100));
    };
    const moveTo = (target: number) => {
      tween?.pause();
      tween = animate(state, { p: target, duration: target >= 1 ? 300 : 600, ease, onUpdate: paint });
    };

    const mark = (m: Milestone) => {
      if (!alive || done.has(m)) return;
      done.add(m);
    };

    // Runs when the lift animation ends. The done event already fired at lift start.
    const finish = () => {
      if (!alive) return;
      alive = false;
      window.clearInterval(tick);
      root.setAttribute("aria-busy", "false");
      document.documentElement.removeAttribute("data-preload");
      document.documentElement.removeAttribute("data-preload-lift");
      try {
        sessionStorage.setItem(PRELOAD_INTRO_KEY, "1");
      } catch {
        // Storage full or blocked: the overlay still ends, the next visit may show it once more.
      }
    };

    const lift = () => {
      if (!alive) return;
      lifting = true;
      window.clearInterval(tick);
      window.clearTimeout((document.documentElement as GateElement).__bfPreT);
      document.documentElement.dataset.preloadLift = "1";
      tween?.pause();
      state.p = 1;
      paint();
      // The hero starts on this event, so its entrance and the overlay's lift are one motion.
      window.dispatchEvent(new Event(PRELOAD_DONE_EVENT));
      // A cross-fade, not a wipe: the overlay is the same paper as the hero, so a lifting edge would read as a glitch.
      const lifted = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LIFT_MS, easing: EASE_OUT_CSS, fill: "forwards" });
      word.animate(
        [
          { transform: "translateY(0)", opacity: 1 },
          { transform: "translateY(-12px)", opacity: 0 },
        ],
        { duration: LIFT_MS, easing: EASE_OUT_CSS, fill: "forwards" },
      );
      lifted.onfinish = finish;
    };

    // performance.now() counts from navigation start, so the cap and the minimum are wall-clock, not from mount.
    let liftQueued = false;
    const tick = window.setInterval(() => {
      if (!alive || lifting) return;
      // The head fallback (6 s) already released the page: nothing left to animate.
      if (document.documentElement.dataset.preload !== "on") {
        alive = false;
        window.clearInterval(tick);
        return;
      }
      const elapsed = performance.now();
      const target = displayTarget(done, elapsed);
      if (target > goal) {
        goal = target;
        moveTo(target);
      }
      if (!liftQueued && canLift(goal, elapsed) && state.p >= 0.999) {
        liftQueued = true;
        timers.push(window.setTimeout(lift, HOLD_AT_FULL_MS));
      }
    }, TICK_MS);

    // The live region only announces text that changes after it is in the DOM, so it is filled here, not in the markup.
    status.textContent = "Loading BotFolio";

    // Milestones. Each failure counts as done: a broken chunk must never hold the page.
    mark("hydrate");
    void document.fonts.ready.then(() => mark("fonts"));
    // Same module as the hero's next/dynamic import, so the chunk is cached before the hero mounts. Devices without a
    // scene never mount it, so they do not download it.
    if (sceneAvailable()) {
      const sceneTimeout = new Promise<void>((resolve) => timers.push(window.setTimeout(resolve, SCENE_TIMEOUT_MS)));
      void Promise.race([import("@/components/three/HeroStage").then(() => undefined, () => undefined), sceneTimeout]).then(() => mark("scene"));
    } else {
      mark("scene");
    }

    return () => {
      // StrictMode and unmounts: stop everything this run started.
      alive = false;
      window.clearInterval(tick);
      timers.forEach((t) => window.clearTimeout(t));
      tween?.pause();
    };
  }, []);

  return (
    <div ref={rootRef} className={`${s.overlay} bf-preload`} aria-busy="true">
      <span ref={statusRef} role="status" className="sr-only" />
      <span ref={wordRef} className={s.word} aria-hidden="true">
        BotFolio
      </span>
      <div aria-hidden="true" className={s.rail}>
        <div ref={railRef} className={s.fill} />
      </div>
      <span ref={countRef} aria-hidden="true" className={s.count}>
        0
      </span>
    </div>
  );
}
