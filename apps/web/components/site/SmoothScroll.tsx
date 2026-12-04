"use client";

import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useMotionOK } from "@/components/motion/useMotionOK";
import css from "./SmoothScroll.module.css";
import {
  ANCHOR_DURATION,
  anchorEase,
  headerOffset,
  isPlainLeftClick,
  isViewportLocked,
  LENIS_OPTIONS,
  NATIVE_SCROLL_SELECTOR,
  samePageHash,
  TOUCH_ONLY_QUERY,
} from "./smooth-scroll-logic";

/**
 * Lenis wheel smoothing for the whole page. Renders nothing. Off (instance destroyed, no listeners, no rAF) when motion
 * is reduced (OS setting or the footer switch) or on pure touch devices; follows useMotionOK() live.
 * Mount once, inside <body> of app/layout.tsx. Do not import lenis/dist/lenis.css.
 */
export function SmoothScroll(): null {
  const ok = useMotionOK();
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);
  const lastPath = useRef(pathname);
  const traversing = useRef(false);

  useEffect(() => {
    if (!ok || window.matchMedia(TOUCH_ONLY_QUERY).matches) return;
    const root = document.documentElement;
    const lenis = new Lenis({
      ...LENIS_OPTIONS,
      prevent: (node) => node.matches(NATIVE_SCROLL_SELECTOR),
    });
    lenisRef.current = lenis;
    root.classList.add(css.on);
    if (process.env.NODE_ENV !== "production") (window as Window & { __lenis?: Lenis }).__lenis = lenis;

    // One rAF loop that we own. It runs only while Lenis animates (woken by a wheel gesture or our own scrollTo) and
    // stops when the tab is hidden, so an idle page costs zero frames.
    let raf = 0;
    let fresh = true;
    const frame = (t: number) => {
      if (fresh) { lenis.time = t - 1000 / 60; fresh = false; } // a stale clock would make the first step jump to the end
      lenis.raf(t);
      raf = lenis.isScrolling === "smooth" ? requestAnimationFrame(frame) : 0;
    };
    const wake = () => {
      if (raf || document.hidden) return;
      fresh = true;
      raf = requestAnimationFrame(frame);
    };
    const offVirtual = lenis.on("virtual-scroll", wake);
    const onVisibility = () => {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else if (lenis.isScrolling === "smooth") wake();
    };
    document.addEventListener("visibilitychange", onVisibility);

    // Pause while the page is scroll-locked (preloader, mobile drawer, judges attract overlay all set overflow hidden).
    const syncLock = () => {
      const locked = isViewportLocked(
        getComputedStyle(root).overflowY,
        getComputedStyle(document.body).overflowY,
        root.dataset.preload === "on",
      );
      if (locked) lenis.stop(); else lenis.start();
    };
    syncLock();
    const lockObserver = new MutationObserver(syncLock);
    // Not html "class": Lenis toggles its own lenis-* classes there on every scroll.
    lockObserver.observe(root, { attributes: true, attributeFilter: ["style", "data-preload"] });
    lockObserver.observe(document.body, { attributes: true, attributeFilter: ["style", "class"] });

    // Capture phase: next/link calls preventDefault and router.push in its bubble handler, so we must get there first.
    const onClick = (e: MouseEvent) => {
      if (!isPlainLeftClick(e) || lenis.isStopped) return; // locked page (open drawer): let the browser jump
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const role = a.getAttribute("role");
      if (role && role !== "link") return; // an anchor playing button or tab: its own handler owns the click
      const id = samePageHash(a.getAttribute("href"), location.pathname);
      const el = id ? document.getElementById(id) : null;
      if (!el) return; // other page or unknown id: leave it to the browser and the router
      e.preventDefault();
      const top = el.getBoundingClientRect().top + window.scrollY - headerOffset(getComputedStyle(root).getPropertyValue("--header-h"));
      lenis.scrollTo(Math.max(0, top), { duration: ANCHOR_DURATION, easing: anchorEase });
      wake();
      if (a.href !== location.href) history.pushState(null, "", a.href);
      // A plain jump would move focus to the target; keep that for keyboard users (the skip link).
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: true });
    };
    document.addEventListener("click", onClick, true);
    // Back/forward: the browser restores scroll itself. Flag it so the route effect below does not scroll to top.
    const onPop = () => {
      lenis.reset(); // drop any glide in flight
      if (location.pathname !== lastPath.current) traversing.current = true;
    };
    window.addEventListener("popstate", onPop);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
      lockObserver.disconnect();
      offVirtual();
      lenis.destroy();
      root.classList.remove(css.on);
      lenisRef.current = null;
      if (process.env.NODE_ENV !== "production") delete (window as Window & { __lenis?: Lenis }).__lenis;
    };
  }, [ok]);

  // Route change: back to the top at once, unless the URL has a hash (Next scrolls to it, Lenis only syncs).
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    const back = traversing.current;
    traversing.current = false;
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (back || location.hash) lenis.reset();
    else lenis.scrollTo(0, { immediate: true, force: true });
  }, [pathname]);

  return null;
}

export default SmoothScroll;
