"use client";

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import { useMotionOK } from "@/components/motion/useMotionOK";

// The paper layer: a faint pencil rub of square cells under the pointer trail (see paper-gl.ts). It sits above page
// content but below the header, dialogs, cursor and preloader, and difference-blends white cells so the dots read dark
// on paper bands and light on navy bands. Fine pointers only, off under reduced motion, renderer loads after first paint.

const FINE = "(hover: hover) and (pointer: fine)";

function subscribeFine(onChange: () => void): () => void {
  const mq = window.matchMedia(FINE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

const STYLE: CSSProperties = {
  position: "fixed",
  inset: 0,
  width: "100%",
  height: "100%",
  zIndex: "var(--z-paper, 20)",
  pointerEvents: "none",
  mixBlendMode: "difference",
  visibility: "hidden", // the renderer shows it only while a trail or ring is live
};

export function Paper() {
  const ref = useRef<HTMLCanvasElement>(null);
  const motionOK = useMotionOK();
  // Server and hydration read false: nothing in the markup depends on it, the effect just waits.
  const fine = useSyncExternalStore(subscribeFine, () => window.matchMedia(FINE).matches, () => false);
  const on = motionOK && fine;

  useEffect(() => {
    const canvas = ref.current;
    if (!on || !canvas) return;
    let stop = () => {};
    let cancelled = false;
    const start = () => {
      import("./paper-gl").then(
        ({ initPaper }) => {
          if (!cancelled) stop = initPaper(canvas);
        },
        () => {},
      );
    };
    const idle = typeof window.requestIdleCallback === "function";
    const id = idle ? window.requestIdleCallback(start, { timeout: 2500 }) : window.setTimeout(start, 1200);
    return () => {
      cancelled = true;
      if (idle) window.cancelIdleCallback(id);
      else window.clearTimeout(id);
      stop();
    };
  }, [on]);

  return <canvas ref={ref} aria-hidden="true" style={STYLE} />;
}
