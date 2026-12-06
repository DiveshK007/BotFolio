"use client";

import { useRef, type RefObject } from "react";
import { animate, cubicBezier, splitText, stagger } from "animejs";
import { DUR, EASE_OUT } from "./tokens";
import { useIsoLayoutEffect, useMotionOK } from "./useMotionOK";
import { PRELOAD_DONE_EVENT } from "@/components/site/preloader-logic";

/** Runs `run` now, or when the first-visit preloader starts lifting. Returns a cleanup that stops the wait. */
export function whenPreloaderDone(run: () => void): () => void {
  // data-preload-lift is set when the overlay starts lifting: the entrance then starts at once, in step with it.
  const html = document.documentElement;
  if (html.dataset.preload !== "on" || html.dataset.preloadLift) {
    run();
    return () => {};
  }
  const onDone = () => {
    window.removeEventListener(PRELOAD_DONE_EVENT, onDone);
    run();
  };
  window.addEventListener(PRELOAD_DONE_EVENT, onDone);
  return () => window.removeEventListener(PRELOAD_DONE_EVENT, onDone);
}

type Props = {
  as?: "h1" | "h2" | "h3" | "p";
  children: string;
  className?: string;
  /** ms between each line or word */
  stagger?: number;
  /** ms before the first line */
  delay?: number;
  by?: "line" | "word";
  on?: "mount" | "view";
  /**
   * SSR marks the text `data-reveal="pending"` so it stays hidden until the split is set up. The page owns the
   * CSS for that attribute and a noscript fallback, so text is never visible and then hidden again.
   */
  hold?: boolean;
};

// Split and hide in a layout effect (before paint); SSR keeps plain visible text unless `hold`. Reduced motion reverts the split.
export function SplitReveal({ as = "h2", children, className, stagger: step = 70, delay = 0, by = "line", on = "mount", hold = false }: Props) {
  const ref = useRef<HTMLElement>(null);
  const motionOK = useMotionOK();

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!motionOK) {
      el.removeAttribute("data-reveal");
      return;
    }

    let cancelled = false;
    let anim: { revert(): void } | undefined;
    let io: IntersectionObserver | undefined;

    // Line splits wait on document.fonts.ready inside anime, and the targets only exist after that. Registering on the same promise after splitText runs once the split is done; the microtask still lands before the first paint.
    const split = splitText(el, by === "word" ? { words: { wrap: "clip" }, accessible: true } : { lines: { wrap: "clip" }, accessible: true });
    const start = () => {
      if (cancelled) return;
      const targets = (by === "word" ? split.words : split.lines) as HTMLElement[];
      for (const t of targets) t.style.transform = "translateY(110%)";
      // Same task as the split: the text goes from hidden to pre-hidden lines with no paint in between.
      el.removeAttribute("data-reveal");
      const play = () => {
        anim = animate(targets, {
          translateY: ["110%", "0%"],
          duration: DUR.hero * 1000,
          ease: cubicBezier(EASE_OUT[0], EASE_OUT[1], EASE_OUT[2], EASE_OUT[3]),
          delay: stagger(step, { start: delay }),
        });
      };
      if (on === "view") {
        io = new IntersectionObserver(
          ([entry]) => {
            if (!entry?.isIntersecting) return;
            io?.disconnect();
            play();
          },
          { threshold: 0.2 },
        );
        io.observe(el);
      } else {
        play();
      }
    };
    let stopWait: (() => void) | undefined;
    void (by === "line" ? document.fonts.ready : Promise.resolve()).then(() => {
      if (!cancelled) stopWait = whenPreloaderDone(start);
    });

    return () => {
      cancelled = true;
      stopWait?.();
      io?.disconnect();
      anim?.revert();
      split.revert();
    };
  }, [motionOK, on, by, step, delay, children]);

  const Tag = as;
  return (
    <Tag key={children} ref={ref as RefObject<HTMLHeadingElement>} className={className} aria-label={children} data-reveal={hold ? "pending" : undefined}>
      {children}
    </Tag>
  );
}
