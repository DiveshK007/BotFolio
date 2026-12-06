"use client";

import { useRef, type ReactNode } from "react";
import { animate, scrambleText } from "animejs";
import { useMotionOK } from "./useMotionOK";

type Props = {
  /** The real label. Screen readers always get this text, never the scrambled frames. */
  children: string;
  className?: string;
};

// Hover or focus scrambles a short mono label into place (420 ms). The visible scramble is aria-hidden; the label stays in a visually hidden node so the accessible name never changes.
export function Scramble({ children, className }: Props): ReactNode {
  const ref = useRef<HTMLSpanElement>(null);
  const motionOK = useMotionOK();

  const run = () => {
    const el = ref.current;
    if (!el || !motionOK) return;
    animate(el, { innerHTML: scrambleText({ text: children }), duration: 420, ease: "linear" });
  };

  return (
    <span className={className} onPointerEnter={run} onFocus={run}>
      <span ref={ref} aria-hidden="true">
        {children}
      </span>
      <span className="sr-only">{children}</span>
    </span>
  );
}
