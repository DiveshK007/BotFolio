"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { animate, motion, useMotionValue, type AnimationPlaybackControls } from "framer-motion";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { DUR, EASE_OUT } from "@/components/motion/tokens";

/** Give up after this long if the route never changes (a click on a link to the same page, a failed navigation). */
const GIVE_UP_MS = 8000;

/**
 * Top bar for same-origin link clicks. It trickles to 80 percent while the next route loads, then finishes when the
 * path or query changes. Off under reduced motion and "Pause all motion".
 */
export function RouteProgress() {
  const motionOK = useMotionOK();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const scale = useMotionValue(0);
  const opacity = useMotionValue(0);
  const okRef = useRef(motionOK);
  useEffect(() => {
    okRef.current = motionOK;
  }, [motionOK]);
  const active = useRef(false);
  const trickle = useRef<AnimationPlaybackControls | null>(null);
  const giveUp = useRef<number | undefined>(undefined);

  const finish = useCallback(() => {
    if (!active.current) return;
    active.current = false;
    window.clearTimeout(giveUp.current);
    trickle.current?.stop();
    const fade = () => animate(opacity, 0, { duration: DUR.base, ease: EASE_OUT });
    animate(scale, 1, { duration: DUR.fast, ease: EASE_OUT }).then(fade);
  }, [scale, opacity]);

  // The route changed (or the query did): the new page is on screen.
  useEffect(() => {
    finish();
  }, [pathname, query, finish]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!okRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null | undefined;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Hash-only moves and clicks on the current page do not navigate, so there is nothing to wait for.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (active.current) finish();
      active.current = true;
      scale.set(0);
      opacity.set(1);
      trickle.current = animate(scale, 0.8, { duration: 2.4, ease: EASE_OUT });
      window.clearTimeout(giveUp.current);
      giveUp.current = window.setTimeout(finish, GIVE_UP_MS);
    };
    // Capture phase: Next's Link calls preventDefault in React's bubbling handler, which runs before document bubbling.
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.clearTimeout(giveUp.current);
      trickle.current?.stop();
    };
  }, [scale, opacity, finish]);

  if (!motionOK) return null;
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 h-[2px] origin-left"
      style={{ scaleX: scale, opacity, background: "var(--accent)", zIndex: "var(--z-progress)" }}
    />
  );
}
