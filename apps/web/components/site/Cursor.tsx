"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMotionOK } from "@/components/motion/useMotionOK";
import css from "./Cursor.module.css";
import { classifyTarget, type CursorTarget, FINE_POINTER_QUERY, followFactor, lerpStep, pillOverflows } from "./cursor-logic";

/**
 * Label pill that trails the pointer. The pointer itself is the system-drawn hand cursor set in app/globals.css (so it never
 * lags); this only adds the glass label. Fine pointers only, top-level window only, and only while motion is allowed
 * (live: it unmounts when reduced motion turns on). Mount once, inside <body> of app/layout.tsx.
 * data-cursor contract: `data-cursor="Open bot"` on an element or any ancestor shows that label as a pill;
 * `data-cursor=""` marks it as clickable (no visual change); `data-cursor="hide"` hides the pill. Links, buttons,
 * [role=button], summary and label count as clickable by themselves; text inputs, textareas, selects and
 * [contenteditable] hide the pill.
 * One rAF loop, running only while the pill is catching up with the pointer (or re-checking what is under a still
 * pointer after a scroll). Everything else is plain DOM writes, no React state.
 */
export function Cursor() {
  const ok = useMotionOK();
  const [fine, setFine] = useState(false); // state, so the server render and hydration stay empty
  const rootRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (window.self !== window.top) return; // inside an iframe: no follower
    const mq = window.matchMedia(FINE_POINTER_QUERY);
    const sync = () => setFine(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const active = ok && fine;

  useEffect(() => {
    const el = rootRef.current;
    const pill = pillRef.current;
    if (!active || !el || !pill) return;

    let tx = 0, ty = 0; // pointer
    let cx = 0, cy = 0; // follower
    let seen = false; // pointer inside the window and moved at least once
    let dirty = false; // page scrolled under a still pointer: re-check the target
    let raf = 0;
    let last = 0;
    let target: EventTarget | null = null;
    let state: CursorTarget["state"] = "default";
    let pillW = 0, pillH = 0;
    let flipX = false, flipY = false;

    const place = () => { el.style.transform = `translate3d(${cx}px,${cy}px,0)`; };
    const apply = (t: CursorTarget) => {
      if (t.state !== state) { state = t.state; el.dataset.state = state; }
      if (state !== "label") return;
      if (pill.textContent !== t.label) pill.textContent = t.label;
      pillW = pill.offsetWidth;
      pillH = pill.offsetHeight;
    };
    const flip = () => {
      const fx = pillOverflows(cx, pillW, window.innerWidth);
      const fy = pillOverflows(cy, pillH, window.innerHeight);
      if (fx !== flipX) { flipX = fx; el.toggleAttribute("data-fx", fx); }
      if (fy !== flipY) { flipY = fy; el.toggleAttribute("data-fy", fy); }
    };
    const frame = (now: number) => {
      raf = 0;
      const k = followFactor(last ? now - last : 1000 / 60);
      last = now;
      cx = lerpStep(cx, tx, k);
      cy = lerpStep(cy, ty, k);
      place();
      if (dirty) {
        dirty = false;
        target = document.elementFromPoint(tx, ty);
        apply(classifyTarget(target as Element | null));
      }
      if (state === "label") flip();
      if (cx !== tx || cy !== ty) raf = requestAnimationFrame(frame);
      else last = 0; // asleep: the next wake starts from a clean clock
    };
    const wake = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      tx = e.clientX;
      ty = e.clientY;
      if (!seen) { seen = true; cx = tx; cy = ty; place(); } // first sighting or re-entry: no fly-in from the old spot
      el.removeAttribute("data-away");
      if (e.target !== target) { target = e.target; apply(classifyTarget(target as Element | null)); }
      wake();
    };
    const onOut = (e: PointerEvent) => {
      if (e.relatedTarget || e.pointerType === "touch") return; // still inside the document
      seen = false;
      target = null;
      el.setAttribute("data-away", "");
    };
    const press = () => el.setAttribute("data-pressed", "");
    const release = () => el.removeAttribute("data-pressed");
    const onScroll = () => { if (seen) { dirty = true; wake(); } };
    const onVisibility = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; last = 0; } };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerout", onOut);
    document.addEventListener("pointerdown", press);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("blur", release);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("pointerdown", press);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", release);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active]);

  if (!active) return null;
  // Portal to <body>: position: fixed must not depend on whatever wrapper the layout puts this inside.
  return createPortal(
    <div ref={rootRef} className={css.root} aria-hidden="true" data-state="default" data-away="">
      <span ref={pillRef} className={css.pill} />
    </div>,
    document.body,
  );
}
