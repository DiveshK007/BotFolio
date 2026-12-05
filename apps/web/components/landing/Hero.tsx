"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { preload } from "react-dom";
import { animate, cubicBezier, stagger } from "animejs";
import { SplitReveal, whenPreloaderDone } from "@/components/motion/SplitReveal";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { useIsoLayoutEffect, useMotionOK } from "@/components/motion/useMotionOK";
import { track } from "@/components/site/fx";
import { speechFor, stageMode } from "@/components/three/stage/logic";
import { sceneAvailable } from "@/components/three/webgl";
import { SentenceForm } from "./SentenceForm";
import s from "./Hero.module.css";

// three.js loads only when this device runs the stage; the poster covers every other case.
const HeroStage = dynamic(() => import("@/components/three/HeroStage").then((m) => m.HeroStage), { ssr: false, loading: () => null });

// Server markup is `data-reveal="pending"`, so the hero copy starts hidden only when JS will run. The noscript rule
// shows it without JS; reduced motion shows it at once; the fallback shows it after 4 s if hydration never comes.
const HOLD_CSS =
  'html[data-preload="on"] [data-reveal="pending"]{animation:none}[data-reveal="pending"]{opacity:0;animation:bf-reveal-fallback 0s 4s forwards}@keyframes bf-reveal-fallback{to{opacity:1}}@media (prefers-reduced-motion:reduce){[data-reveal="pending"]{opacity:1;animation:none}}html[data-motion="reduce"] [data-reveal="pending"]{opacity:1}';
const NOSCRIPT_CSS = "[data-reveal]{opacity:1!important;animation:none!important}";

const NOTES = ["No seed phrase, no gas. You never pay.", "4 calls a day: 09:00, 13:00, 17:00 and 21:00 IST"] as const;
const bucket = (v: string) => (/gold|careful|safe/i.test(v) ? "gold" : /btc|bitcoin|yolo|maxi/i.test(v) ? "btc" : /dip|sol|xrp/i.test(v) ? "dip" : /eth/i.test(v) ? "eth" : "other");
const noopSubscribe = () => () => {};

/**
 * S1 hero, "clay toys on a light stage": huge type and the pill composer on the left, the pet playground on the right.
 * Phones: type on top, the stage in the middle, the composer at thumb reach. The canvas covers the whole hero and frames
 * itself into the slot; the slot reserves the space in CSS, so nothing shifts when it mounts. Before the canvas (and on
 * devices without it) a pre-rendered poster of the same scene sits in the slot.
 */
export function Hero() {
  // The poster is a CSS background (found late) and the likely LCP element: fetch it early. Dark theme fetches its own.
  preload("/hero/stage-poster.webp", { as: "image", fetchPriority: "high" });
  const slotRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLParagraphElement>(null);
  const ledeRef = useRef<HTMLParagraphElement>(null);
  const formRef = useRef<HTMLElement>(null);
  const metaRef = useRef<HTMLDivElement>(null);
  const motionOK = useMotionOK();
  // Server snapshot is false, so SSR and hydration both render the poster only; the client re-reads the device after hydration.
  const scene = useSyncExternalStore(noopSubscribe, sceneAvailable, () => false);
  const [ready, setReady] = useState(false);
  const [text, setText] = useState("");
  const [goTick, setGoTick] = useState(0);
  const sent = useRef(false);
  const previewTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const onText = useCallback((v: string, byUser: boolean) => {
    setText(v);
    setGoTick(0);
    if (!byUser || sent.current) return;
    // Once per visit, when a typed sentence has had time to become a pet (the stage swaps pets after 420 ms).
    clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(() => {
      const t = v.trim();
      if (sent.current || t.length <= 8) return;
      sent.current = true;
      track("persona_preview", { kind: bucket(t), len: Math.min(120, t.length) });
    }, 420);
  }, []);
  useEffect(() => () => clearTimeout(previewTimer.current), []);
  const onGo = useCallback(() => setGoTick((n) => n + 1), []);

  useIsoLayoutEffect(() => {
    const els = [ledeRef.current, formRef.current, metaRef.current].filter((e): e is HTMLElement => !!e);
    if (!motionOK) {
      els.forEach((el) => el.removeAttribute("data-reveal"));
      return;
    }
    // While the first-visit preloader runs, the hold stays and the entrance waits for it to start lifting.
    let anim: { revert(): void } | undefined;
    const stop = whenPreloaderDone(() => {
      // Hidden before paint (the attribute is set by SSR); the same task removes the hold so nothing paints in between.
      els.forEach((el) => {
        el.style.opacity = "0";
        el.removeAttribute("data-reveal");
      });
      anim = animate(els, {
        opacity: [0, 1],
        translateY: [12, 0],
        duration: DUR.slow * 1000,
        delay: stagger(90, { start: 450 }),
        ease: cubicBezier(EASE_OUT[0], EASE_OUT[1], EASE_OUT[2], EASE_OUT[3]),
      });
    });
    return () => {
      stop();
      anim?.revert();
      els.forEach((el) => (el.style.opacity = ""));
    };
  }, [motionOK]);

  const line = speechFor(text, goTick > 0);
  const mode = stageMode({ scene, motionOK });

  return (
    <section className={s.hero} data-nav-hero>
      <style>{HOLD_CSS}</style>
      <noscript>
        <style>{NOSCRIPT_CSS}</style>
      </noscript>
      {mode !== "poster" && <HeroStage slotRef={slotRef} bubbleRef={bubbleRef} text={text} goTick={goTick} mode={mode} onReady={setReady} className={s.stage} />}
      {mode === "poster" && <div className={s.stage} aria-hidden="true" />}

      <div className={s.layout}>
        <div className={s.copy}>
          <SplitReveal as="h1" hold by="word" stagger={60} className={s.title}>
            Raise an AI trader in one sentence.
          </SplitReveal>
          <p ref={ledeRef} data-reveal="pending" className={s.lede}>
            $100,000 of play money, zero real money at risk, and every trade settled against QIE&apos;s official mainnet oracle and recorded on QIE.
          </p>
        </div>

        <div ref={slotRef} className={s.slot}>
          <div className={s.box}>
            <div className={s.frame}>
              <div className={s.poster} data-off={ready ? "true" : undefined} aria-hidden="true" />
              {/* The pet's line: shown in the bubble over its head and announced politely. */}
              <p ref={bubbleRef} className={s.bubble} role="status" aria-live="polite">
                <span key={line} className={s.say}>
                  {line}
                </span>
              </p>
            </div>
          </div>
        </div>

        <section ref={formRef} data-reveal="pending" className={s.composer} aria-label="Make your bot" id="make-bot">
          <SentenceForm onTextChange={onText} onGo={onGo} notes={NOTES} />
        </section>
      </div>

      <div ref={metaRef} data-reveal="pending" className={s.meta}>
        <p>
          <span>
            <span className="badge example">Example</span> pets playing on the stage.<span className={s.oracle}> Yours drops in as you type.</span>
          </span>
          <span className={s.oracle}>4 calls a day · settled against QIE&apos;s official mainnet oracle</span>
        </p>
      </div>
    </section>
  );
}
