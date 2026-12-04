"use client";

import { useRef } from "react";
import { animate, cubicBezier } from "animejs";
import { DUR, EASE_OUT } from "./tokens";
import { useIsoLayoutEffect, useMotionOK } from "./useMotionOK";

type FormatOpts = { decimals?: number; prefix?: string; suffix?: string };

// Fixed en-US so server and client print the same digits (no hydration mismatch).
export function formatCountValue(value: number, { decimals = 0, prefix = "", suffix = "" }: FormatOpts = {}): string {
  const n = value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${prefix}${n}${suffix}`;
}

type Props = FormatOpts & {
  to: number;
  from?: number;
  /** ms */
  duration?: number;
  className?: string;
};

// SSR and pre-hydration show the final value. The count runs from `from` only when motion is on and the element is in view.
export function CountUp({ to, from = 0, duration = DUR.hero * 1000, className, decimals, prefix, suffix }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const motionOK = useMotionOK();
  const fmt = (v: number) => formatCountValue(v, { decimals, prefix, suffix });

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!motionOK) {
      el.textContent = fmt(to);
      return;
    }
    const state = { v: from };
    el.textContent = fmt(from);
    let anim: { pause(): void } | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        anim = animate(state, {
          v: to,
          duration,
          ease: cubicBezier(EASE_OUT[0], EASE_OUT[1], EASE_OUT[2], EASE_OUT[3]),
          onUpdate: () => {
            el.textContent = fmt(state.v);
          },
        });
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    // Stop a running count and show the target, so a stale count cannot keep writing numbers after a reconfigure.
    return () => {
      io.disconnect();
      anim?.pause();
      el.textContent = fmt(to);
    };
  }, [motionOK, to, from, duration, decimals, prefix, suffix]);

  // The animated span is hidden from assistive tech, which reads the final value; find-in-page still matches it.
  // key remounts the span when the target changes, so React never reconciles a text node the effect replaced.
  return (
    <span key={to} className={`tabular-nums ${className ?? ""}`.trim()}>
      <span className="sr-only">{fmt(to)}</span>
      <span ref={ref} aria-hidden="true">
        {fmt(to)}
      </span>
    </span>
  );
}
