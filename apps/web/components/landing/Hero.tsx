"use client";

import { useRef, useState } from "react";
import { animate, cubicBezier } from "animejs";
import { RibbonHero } from "@/components/three/RibbonHero";
import type { RibbonFocus } from "@/components/three/focus";
import { SplitReveal, whenPreloaderDone } from "@/components/motion/SplitReveal";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { useIsoLayoutEffect, useMotionOK } from "@/components/motion/useMotionOK";
import { useScrollProgress } from "@/components/motion/useScrollProgress";
import { PetShell } from "@/components/site/home-v3";
import { SentenceForm } from "./SentenceForm";
import s from "./Hero.module.css";

// Server markup is `data-reveal="pending"`, so the hero starts hidden only when JS will run. The noscript rule
// shows it without JS; reduced motion shows it at once; the fallback shows it after 4 s if hydration never comes.
const HOLD_CSS =
  'html[data-preload="on"] [data-reveal="pending"]{animation:none}[data-reveal="pending"]{opacity:0;animation:bf-reveal-fallback 0s 4s forwards}@keyframes bf-reveal-fallback{to{opacity:1}}@media (prefers-reduced-motion:reduce){[data-reveal="pending"]{opacity:1;animation:none}}html[data-motion="reduce"] [data-reveal="pending"]{opacity:1}';
const NOSCRIPT_CSS = "[data-reveal]{opacity:1!important;animation:none!important}";

/**
 * The one orchestrated entrance: headline lines rise, then the lead and composer fade in 150 ms later.
 * Desktop: the hero is at least one screen minus 120 px, so the first band peeks in below it. Its height comes from the content when content is taller (short laptops).
 * Mobile: headline, lead and composer come first; the ribbon sits below them at 200 px so "Make my bot" needs no scroll on a 390x844 phone.
 * The ribbon's top 96 px clears the nav (ticker + nav bar), which overlays the hero.
 */
export function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const restRef = useRef<HTMLDivElement>(null);
  const motionOK = useMotionOK();
  const progress = useScrollProgress(sectionRef, ["start start", "end start"]);
  const [focus, setFocus] = useState<RibbonFocus | null>(null);

  useIsoLayoutEffect(() => {
    const el = restRef.current;
    if (!el) return;
    if (!motionOK) {
      el.removeAttribute("data-reveal");
      return;
    }
    // While the first-visit preloader runs, the hold stays and the entrance waits for it to start lifting.
    let anim: { revert(): void } | undefined;
    const stop = whenPreloaderDone(() => {
      // Hidden before paint (the attribute is set by SSR); the same task removes the hold so nothing paints in between.
      el.style.opacity = "0";
      el.removeAttribute("data-reveal");
      anim = animate(el, {
        opacity: [0, 1],
        translateY: [12, 0],
        duration: DUR.slow * 1000,
        delay: 150,
        ease: cubicBezier(EASE_OUT[0], EASE_OUT[1], EASE_OUT[2], EASE_OUT[3]),
      });
    });
    return () => {
      stop();
      anim?.revert();
      el.style.opacity = "";
    };
  }, [motionOK]);

  return (
    <section
      ref={sectionRef}
      className={`${s.band} band night relative -mt-16 flex flex-col overflow-hidden pb-10! lg:min-h-[calc(100svh-120px)] lg:pt-[88px]! lg:pb-6!`}
    >
      <style>{HOLD_CSS}</style>
      <noscript>
        <style>{NOSCRIPT_CSS}</style>
      </noscript>
      {/* Below lg: the ribbon sits under the composer at 200 px, dimmed. From lg: it fills the right ~60% of the band from under the nav down to the band's bottom edge, bleeds off the right, and fades out under the text column. */}
      <div className={`${s.ribbon} relative order-last h-[200px] opacity-60 lg:order-none lg:h-auto lg:opacity-100 lg:absolute lg:top-[72px] lg:right-0 lg:bottom-0 lg:left-[50%] xl:left-[44%] lg:[mask-image:linear-gradient(to_right,transparent,#000_32%)]`}>
        <RibbonHero variant="hero" progress={progress} focus={focus} className="h-full!" />
      </div>

      <div className={`${s.wrap} wrap relative z-10 mt-6 flex w-full flex-col lg:mt-0 lg:flex-1 lg:justify-center`}>
        <div className={`${s.column} flex flex-col gap-5 lg:max-w-[520px] xl:max-w-[640px]`}>
          <SplitReveal as="h1" hold className={`${s.title} display-xxl max-w-[12ch] md:!text-[clamp(44px,6.4vw,80px)]`}>
            Raise an AI trader in one sentence.
          </SplitReveal>
          <div ref={restRef} data-reveal="pending" className={`${s.column} flex flex-col gap-5`}>
            <p className={`${s.lede} lede muted max-w-[52ch]`}>
              $100,000 of play money, zero real money at risk, and every trade settled against QIE&apos;s official mainnet oracle and recorded on QIE.
            </p>
            <section aria-label="Make your bot" id="make-bot">
              <PetShell onAsset={setFocus}>
                <SentenceForm />
              </PetShell>
            </section>
            <p className="font-mono text-[13px] tabular-nums text-muted-night">4 calls a day: 09:00, 13:00, 17:00 and 21:00 IST</p>
          </div>
        </div>
      </div>
    </section>
  );
}
