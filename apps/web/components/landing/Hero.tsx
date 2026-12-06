"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { animate, cubicBezier, stagger } from "animejs";
import { useInView } from "framer-motion";
import { whenPreloaderDone } from "@/components/motion/SplitReveal";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { useIsoLayoutEffect, useMotionOK } from "@/components/motion/useMotionOK";
import { track } from "@/components/site/fx";
import { speechFor, stageMode } from "@/components/three/stage/logic";
import { sceneAvailable } from "@/components/three/webgl";
import { SentenceForm } from "./SentenceForm";
import s from "./Hero.module.css";

// The typographic playground has a server-rendered still. The live clay scene loads only on capable devices.
const HeroStage = dynamic(() => import("@/components/three/HeroStage").then((m) => m.HeroStage), { ssr: false, loading: () => null });

const PENDING = '[data-nav-hero] [data-reveal="pending"]';
const HOLD_CSS = `html[data-preload="on"] ${PENDING}{animation:none}${PENDING}{opacity:0;animation:bf-hero-reveal 0s 4s forwards}@keyframes bf-hero-reveal{to{opacity:1}}@media (prefers-reduced-motion:reduce){${PENDING}{opacity:1;animation:none}}html[data-motion="reduce"] ${PENDING}{opacity:1}`;
const NOSCRIPT_CSS = `${PENDING}{opacity:1!important;animation:none!important}`;

const NOTES = ["No seed phrase, no gas. You never pay.", "4 calls a day: 09:00, 13:00, 17:00 and 21:00 IST"] as const;
const bucket = (v: string) => (/gold|careful|safe/i.test(v) ? "gold" : /btc|bitcoin|yolo|maxi/i.test(v) ? "btc" : /dip|sol|xrp/i.test(v) ? "dip" : /eth/i.test(v) ? "eth" : "other");
const noopSubscribe = () => () => {};

export function Hero() {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const seesawRef = useRef<HTMLSpanElement>(null);
  const visitorRef = useRef<HTMLSpanElement>(null);
  const underRef = useRef<HTMLDivElement>(null);
  const parkRef = useRef<HTMLDivElement>(null);
  const parkVisible = useInView(parkRef, { amount: 0.3 });
  const motionOK = useMotionOK();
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
    const title = titleRef.current, under = underRef.current;
    if (!title || !under) return;
    const els = [title, under];
    if (!motionOK) {
      els.forEach((el) => el.removeAttribute("data-reveal"));
      return;
    }
    // The headline fades in place so the live scene and its letter anchors never separate.
    let anim: { revert(): void } | undefined;
    const stop = whenPreloaderDone(() => {
      els.forEach((el) => {
        el.style.opacity = "0";
        el.removeAttribute("data-reveal");
      });
      anim = animate(els, {
        opacity: [0, 1],
        duration: DUR.slow * 1000,
        delay: stagger(140),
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
    <section className={s.hero} data-nav-hero data-hero-live={ready ? "true" : undefined}>
      <style>{HOLD_CSS}</style>
      <noscript>
        <style>{NOSCRIPT_CSS}</style>
      </noscript>
      {mode !== "poster" && <HeroStage titleRef={titleRef} seesawRef={seesawRef} visitorRef={visitorRef} text={text} goTick={goTick} mode={mode} onReady={setReady} className={s.stage} />}

      <div className={s.layout}>
        <div className={s.playground}>
          <h1 ref={titleRef} className={s.title} data-reveal="pending" aria-label="Raise an AI trader in one sentence.">
            <span className={s.line}>
              Raise an{" "}
              <span className={s.balance}>
                AI
                <span ref={seesawRef} className={s.seesawDock} aria-hidden="true">
                  <span className={s.stillSeesaw}>
                    <span className={s.gold} />
                    <span className={s.dip} />
                  </span>
                </span>
              </span>
              {" trader"}
            </span>{" "}
            <span className={s.line}>
              in{" "}
              <span className={s.ending}>
                <span className={s.pixel}>one sentence.</span>
                <span className={s.preview} aria-hidden="true">
                  <span ref={visitorRef} className={s.visitorDock}>
                    <span className={s.stillVisitor} />
                  </span>
                  <span className={s.bubble}>{line}</span>
                </span>
              </span>
            </span>
          </h1>
          <p className="sr-only" role="status" aria-live="polite">{line}</p>
        </div>

        <div ref={underRef} className={s.under} data-reveal="pending">
          <p className={s.lede}>
            <strong>$100,000 of play money</strong>, zero real money at risk, and every trade settled against QIE&apos;s official mainnet oracle and recorded on QIE.
          </p>
          <section className={s.composer} aria-label="Make your bot" id="make-bot">
            <SentenceForm onTextChange={onText} onGo={onGo} notes={NOTES} />
          </section>
        </div>
      </div>

      <div ref={parkRef} className={s.park} data-pixel-park data-playing={parkVisible && motionOK || undefined} aria-hidden="true">
        {/* The original H3 sprite art shares one pixel grid across the pets, props and ground. */}
        <div className={s.parkScene}>
          <div className={s.ballCourt}>
            <span className={`${s.parkPet} ${s.runner}`} />
            <span className={s.parkBall} />
            <span className={`${s.parkPet} ${s.keeper}`} />
          </div>
          <span className={s.parkBlocks} />
          <div className={s.slideCourt}>
            <span className={s.parkSlide} />
            <span className={`${s.parkPet} ${s.slider}`} />
          </div>
        </div>
      </div>
      <div className={s.meta}>
        <p><span className="badge example">Example</span> House bots at play</p>
      </div>
    </section>
  );
}
