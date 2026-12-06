"use client";
import { useSyncExternalStore } from "react";
import { useMotionOK } from "@/components/motion/useMotionOK";
import s from "./Nav.module.css";

export type Theme = "light" | "dark";
export const nextTheme = (t: Theme): Theme => (t === "dark" ? "light" : "dark");

// Same key and attribute the pre-paint script in app/layout.tsx reads.
const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
};
const read = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

/** Live theme, so the toggle and the command menu stay in step whoever flips it. */
export const useTheme = (): Theme => useSyncExternalStore(subscribe, read, () => "light");

/** Writes data-theme + localStorage. With `animate` and View Transitions support, the new theme is revealed by the stepped wipe below. */
export function setTheme(next: Theme, animate: boolean) {
  const apply = () => {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("bf-theme", next); } catch { /* storage blocked */ }
  };
  if (animate && typeof document.startViewTransition === "function") document.startViewTransition(apply);
  else apply();
}

// 16 hard steps over 620 ms, right to left (the toggle sits on the right). These pseudo-elements only exist while a transition runs.
const WIPE_CSS = `@keyframes bf-wipe{from{clip-path:inset(0 0 0 100%)}to{clip-path:inset(0 0 0 0)}}
::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}
::view-transition-new(root){animation:bf-wipe 620ms steps(16,end) both}`;

const svg = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

export function ThemeToggle() {
  const theme = useTheme();
  const ok = useMotionOK();
  return (
    <>
      <button
        type="button"
        aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        onClick={() => setTheme(nextTheme(theme), ok)}
        className={`${s.chip} ${s.round}`}
      >
        {theme === "dark" ? (
          <svg {...svg}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" /></svg>
        ) : (
          <svg {...svg}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" /></svg>
        )}
      </button>
      <style>{WIPE_CSS}</style>
    </>
  );
}
