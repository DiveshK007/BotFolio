"use client";

import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { reducedMotion } from "@/components/site/fx";

// Layout effect on the client (runs before paint, so no flash); plain effect on the server to avoid the SSR warning.
export const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function subscribeMotion(onChange: () => void): () => void {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  // The "Pause all motion" footer switch flips data-motion on <html>.
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  return () => {
    mq.removeEventListener("change", onChange);
    mo.disconnect();
  };
}

// Server and hydration read true, so markup never depends on the OS or the footer toggle. Later mounts read the live
// value on the first render, so a reduced-motion visitor never gets a frame of motion first.
export function useMotionOK(): boolean {
  return useSyncExternalStore(subscribeMotion, () => !reducedMotion(), () => true);
}
