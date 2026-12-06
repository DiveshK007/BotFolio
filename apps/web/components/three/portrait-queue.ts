import { dnaTraits } from "@/lib/dna";
import type { createPetPortraitRenderer, PortraitRequest } from "./pet-portrait";
import { sceneAvailable } from "./webgl";

type PortraitInput = Omit<PortraitRequest, "px">;
type Listener = (url: string) => void;
type Job = { request: PortraitRequest; listeners: Set<Listener> };

const CACHE_LIMIT = 64;
const KEEP_CONTEXT_MS = 8000;
const cache = new Map<string, string>();
const pending = new Map<string, Job>();
const watching = new Map<Element, (visible: boolean) => void>();
let intersection: IntersectionObserver | undefined;
let renderer: ReturnType<typeof createPetPortraitRenderer> | undefined;
let shutdown: ReturnType<typeof setTimeout> | undefined;
let busy = false;
let failed = false;

function schedule() {
  if (!pending.size) {
    document.removeEventListener("visibilitychange", schedule);
    if (renderer && !busy && shutdown === undefined) {
      shutdown = setTimeout(() => { renderer?.dispose(); renderer = undefined; shutdown = undefined; }, KEEP_CONTEXT_MS);
    }
    return;
  }
  clearTimeout(shutdown);
  shutdown = undefined;
  if (busy || failed) return;
  if (document.hidden) {
    document.addEventListener("visibilitychange", schedule, { once: true });
    return;
  }
  busy = true;
  if (typeof requestIdleCallback === "function") requestIdleCallback(() => void renderNext(), { timeout: 800 });
  else requestAnimationFrame(() => void renderNext());
}

async function renderNext() {
  try {
    if (!pending.size || document.hidden) return;
    if (!renderer) {
      const { createPetPortraitRenderer: createRenderer } = await import("./pet-portrait");
      if (!pending.size || document.hidden) return;
      renderer = createRenderer();
    }
    const job = pending.entries().next().value;
    if (!job) return;
    const [key, { request, listeners }] = job;
    pending.delete(key);
    const url = renderer.render(request);
    cache.set(key, url);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    for (const receive of listeners) receive(url);
  } catch {
    // This browser can still display the SVG fallback after a blocked import or a lost context.
    renderer?.dispose();
    renderer = undefined;
    failed = true;
    pending.clear();
  } finally {
    busy = false;
    schedule();
  }
}

function requestPortrait(input: PortraitInput, displaySize: number, receive: Listener): () => void {
  const density = displaySize * Math.min(2, window.devicePixelRatio || 1);
  const px = [64, 128, 256, 480].find((width) => width >= density) ?? 480;
  const key = JSON.stringify([dnaTraits(input.seed, input.hint, input.version), !!input.proud, px]);
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    receive(hit);
    return () => {};
  }
  if (failed || !sceneAvailable()) return () => {};

  let job = pending.get(key);
  if (!job) {
    job = { request: { ...input, px }, listeners: new Set() };
    pending.set(key, job);
  }
  job.listeners.add(receive);
  schedule();
  return () => {
    job.listeners.delete(receive);
    if (!job.listeners.size && pending.get(key) === job) pending.delete(key);
    schedule();
  };
}

/** Request work when the portrait enters view. Leaving or unmounting releases a queued request. */
export function watchPortrait(node: HTMLElement, input: PortraitInput, displaySize: number, receive: Listener): () => void {
  if (typeof IntersectionObserver === "undefined") return requestPortrait(input, displaySize, receive);

  let off: (() => void) | undefined;
  const stop = () => {
    off?.();
    off = undefined;
    intersection?.unobserve(node);
    watching.delete(node);
    if (!watching.size) { intersection?.disconnect(); intersection = undefined; }
  };
  intersection ??= new IntersectionObserver((entries) => {
    for (const entry of entries) watching.get(entry.target)?.(entry.isIntersecting);
  }, { rootMargin: "64px 0px" });
  watching.set(node, (visible) => {
    if (visible) {
      off ??= requestPortrait(input, displaySize, (url) => { stop(); receive(url); });
    } else {
      off?.();
      off = undefined;
    }
  });
  intersection.observe(node);
  return stop;
}
