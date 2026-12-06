"use client";
/**
 * A bot drawn from its DNA (lib/dna.ts) and animated by styles/pets.css. Decorative (aria-hidden); the parent owns
 * any button role. Pass `bot` (uses its stored seed or id) or an explicit `seed`.
 * Motion is cheap by design: CSS does the animating; this file only (1) marks bots that are on screen (data-live,
 * one shared IntersectionObserver; CSS pauses everything else), (2) writes the pointer offset into --px/--py for the
 * bots on screen (one shared, rAF-throttled pointermove/scroll listener), (3) squashes a bot on pointerdown and plays
 * the hop once when the `hop` prop changes, (4) plays the born intro for `assemble`, (5) swaps only the face when
 * `mood` changes, with a hop. A bot is still unless `idle` is set (data-idle: breathing, sway, blink); hovering or focusing a
 * link/card with a bot inside also idles it (CSS): breathing, glances, double blinks. Sizes under 56px only blink. Everything is off under
 * reducedMotion() and html[data-motion=reduce].
 */
import "../../styles/pets.css";
import { useEffect, useId, useMemo, useRef, type CSSProperties } from "react";
import { botSeed, dnaHash, dnaSvg, type DnaMood } from "@/lib/dna";
import { reducedMotion } from "./fx";

const MIN = 56; // px; below this a bot only blinks. Same threshold as the @container rule in pets.css.
const mounted = new Set<HTMLElement>();
const live = new Set<HTMLElement>();
const lastOffset = new WeakMap<HTMLElement, string>();
const bornTimer = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
let io: IntersectionObserver | null = null;
let raf = 0, px = 0, py = 0, moved = false;

const clamp = (n: number) => Math.max(-1, Math.min(1, n));
/** Pointer offset in -1..1 (300px = full), written once per frame, only for bots on screen and big enough to show it. */
function frame() {
  raf = 0;
  if (!moved || reducedMotion()) return;
  live.forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width < MIN) return;
    const x = clamp((px - (r.left + r.width / 2)) / 300).toFixed(2), y = clamp((py - (r.top + r.height / 2)) / 300).toFixed(2);
    if (lastOffset.get(el) === `${x},${y}`) return;
    lastOffset.set(el, `${x},${y}`);
    el.style.setProperty("--px", x); el.style.setProperty("--py", y);
  });
}
const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
const onMove = (e: PointerEvent) => { if (e.pointerType === "touch") return; px = e.clientX; py = e.clientY; moved = true; kick(); };
/** Restart a one-shot class. hop and swap both animate the span, so they replace each other; assemble runs on the parts and can overlap them. */
function restart(el: HTMLElement, cls: "hop" | "swap" | "assemble") {
  el.classList.remove(cls); if (cls !== "assemble") el.classList.remove("hop", "swap");
  void el.offsetWidth; el.classList.add(cls);
}
const onDown = (e: PointerEvent) => {
  const el = (e.target as Element | null)?.closest?.<HTMLElement>(".bothead");
  if (el && mounted.has(el) && el.offsetWidth >= MIN && !reducedMotion()) restart(el, "hop");
};
// animationend bubbles from the parts too; only the span's own hop/swap ends matter.
const onEnd = (e: AnimationEvent) => { if (e.target === e.currentTarget) (e.currentTarget as HTMLElement).classList.remove("hop", "swap"); };

function observer() {
  return (io ??= new IntersectionObserver(entries => {
    for (const e of entries) {
      const el = e.target as HTMLElement;
      if (e.isIntersecting) live.add(el); else live.delete(el);
      el.dataset.live = e.isIntersecting ? "1" : "0";
    }
    kick();
  }, { rootMargin: "64px 0px" }));
}
/** Registers a bot with the shared listeners; the last one out removes them. */
function register(el: HTMLElement) {
  if (!mounted.size) {
    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("pointerdown", onDown, { passive: true });
    addEventListener("scroll", kick, { passive: true, capture: true });
  }
  mounted.add(el); observer().observe(el); el.addEventListener("animationend", onEnd);
  return () => {
    el.removeEventListener("animationend", onEnd); clearTimeout(bornTimer.get(el));
    io?.unobserve(el); live.delete(el); mounted.delete(el);
    if (mounted.size) return;
    removeEventListener("pointermove", onMove); removeEventListener("pointerdown", onDown); removeEventListener("scroll", kick, { capture: true });
    cancelAnimationFrame(raf); raf = 0; io?.disconnect(); io = null;
  };
}

/** Born intro: parts assemble in sequence, then the class drops so idle breathing takes over. */
function born(el: HTMLElement) {
  if (reducedMotion()) return;
  restart(el, "assemble");
  clearTimeout(bornTimer.get(el));
  bornTimer.set(el, setTimeout(() => el.classList.remove("assemble"), 1900));
}

/** A mood only changes the face, the thought dots and the zzz (see dna.test.ts), so patch those in place:
 *  the shell keeps breathing, nothing remounts, and the new face fades in. */
function patchMood(el: HTMLElement, svgHtml: string) {
  const cur = el.firstElementChild;
  const tpl = document.createElement("template"); tpl.innerHTML = svgHtml; // our own dnaSvg output, never user text
  const next = tpl.content.firstElementChild;
  if (!cur || !next) return;
  cur.setAttribute("data-mood", next.getAttribute("data-mood") ?? "smile");
  for (const part of ["face", "dots", "zzz"]) {
    const a = cur.querySelector(`[data-part="${part}"]`), b = next.querySelector(`[data-part="${part}"]`);
    if (b) { b.classList.add("mood-in"); if (a) a.replaceWith(b); else cur.appendChild(b); } else a?.remove();
  }
}

type BotLike = { id: number | string; name?: string; personaText?: string; dnaSeed?: string | null };
export type DnaBotProps = { bot?: BotLike; configHash?: string; seed?: string; hint?: string; version?: number; mood?: DnaMood; size?: number; className?: string; assemble?: boolean; idle?: boolean; hop?: number };

export function dnaBotIdentity(bot?: BotLike, seed?: string, hint?: string) {
  if (bot) return { seed: bot.dnaSeed || (typeof bot.id === "string" && !/^\d+$/.test(bot.id) ? bot.id : botSeed(bot.id)), hint: `${bot.name ?? ""} ${bot.personaText ?? ""}` };
  return { seed: seed ?? "botfolio", hint: hint ?? "botfolio mascot" };
}

export function DnaBot({ bot, configHash, seed, hint, version = 1, mood = "smile", size = 40, className, assemble, idle = false, hop }: DnaBotProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const d = dnaBotIdentity(bot, seed, hint);
  void configHash;
  const uid = useId().replace(/[^a-zA-Z0-9_]/g, "");
  // `mood` is left out of the deps on purpose: a mood-only change is patched into the existing svg by the effect below.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => dnaSvg({ seed: d.seed, hint: d.hint, version, mood, uid }), [d.seed, d.hint, version, uid]);
  // React re-sets innerHTML whenever the __html object is new, even for the same string (which would wipe the in-place mood patch and restart every animation), so keep one object per html.
  const inner = useMemo(() => ({ __html: html }), [html]);
  // Per-bot blink period (4 to 7 s) so a row of bots does not blink in step.
  const ph = `${(4 + (dnaHash(d.seed) % 3000) / 1000).toFixed(2)}s`;

  useEffect(() => { const el = ref.current; return el ? register(el) : undefined; }, []);
  useEffect(() => { const el = ref.current; if (el && assemble) born(el); }, [assemble]);
  useEffect(() => {
    const el = ref.current, svg = el?.firstElementChild;
    if (!el || !svg || svg.getAttribute("data-mood") === mood) return;
    patchMood(el, dnaSvg({ seed: d.seed, hint: d.hint, version, mood, uid }));
    // A little hop sells the new mood (skipped on small bots, under reduced motion and while born plays).
    if (!reducedMotion() && el.offsetWidth >= MIN && !el.classList.contains("assemble")) restart(el, "hop");
  }, [mood, d.seed, d.hint, version, uid]);
  // A new look after mount (the visitor kept typing): a short pop so the change reads as a morph. Skipped while born plays.
  const shown = useRef(html);
  useEffect(() => {
    const el = ref.current;
    if (el && shown.current !== html && !reducedMotion() && el.offsetWidth >= MIN && !el.classList.contains("assemble")) restart(el, "swap");
    shown.current = html;
  }, [html]);

  // Parent-driven click feedback: a changed `hop` value plays the hop once (no remount, no loop).
  const lastHop = useRef(hop);
  useEffect(() => {
    const el = ref.current;
    if (el && hop !== lastHop.current && !reducedMotion() && el.offsetWidth >= MIN) restart(el, "hop");
    lastHop.current = hop;
  }, [hop]);

  return <span ref={ref} className={`bothead ${className ?? ""}`} data-idle={idle ? "1" : undefined} style={{ width: size, height: Math.round(size * 1.033), "--ph": ph } as CSSProperties} aria-hidden="true" dangerouslySetInnerHTML={inner} />;
}
