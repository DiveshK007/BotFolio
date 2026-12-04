"use client";

import { useRef, type SVGProps } from "react";
import { animate, cubicBezier, svg } from "animejs";
import { reducedMotion } from "@/components/site/fx";
import { DUR, EASE_IN_OUT } from "./tokens";
import { useIsoLayoutEffect, useMotionOK } from "./useMotionOK";

type Props = SVGProps<SVGSVGElement> & {
  /** ms */
  duration?: number;
  /** ms */
  delay?: number;
};

// Wraps an inline SVG. Every stroked geometry inside draws from 0 to full once it scrolls into view.
// SSR markup is the complete drawing; the hidden start state is set before paint, only when motion is on.
export function DrawPath({ children, duration = DUR.hero * 1000, delay = 0, ...rest }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const motionOK = useMotionOK();

  useIsoLayoutEffect(() => {
    const el = ref.current;
    // Check the live preference too: the first render says motion is on, and hiding strokes then would never be undone.
    if (!el || !motionOK || reducedMotion()) return;
    const geoms = svg.createDrawable(el.querySelectorAll("path, line, polyline, polygon, circle"));
    for (const g of geoms) g.setAttribute("draw", "0 0");
    let anim: { revert(): void } | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        anim = animate(geoms, {
          draw: ["0 0", "0 1"],
          duration,
          delay,
          ease: cubicBezier(EASE_IN_OUT[0], EASE_IN_OUT[1], EASE_IN_OUT[2], EASE_IN_OUT[3]),
        });
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      anim?.revert();
      // Put back what anime wrote, so a strokes left hidden (motion switched off mid-wait) cannot stay invisible.
      for (const g of geoms) {
        g.removeAttribute("draw");
        g.removeAttribute("stroke-dasharray");
        g.removeAttribute("stroke-dashoffset");
        g.removeAttribute("pathLength");
        (g as unknown as SVGElement).style.strokeLinecap = "";
      }
    };
  }, [motionOK, duration, delay]);

  return (
    <svg ref={ref} {...rest}>
      {children}
    </svg>
  );
}
