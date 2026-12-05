// Pure parts of the first-visit preloader: the head gate (as a string, it runs before React) and the progress weighting.

export const PRELOAD_DONE_EVENT = "bf:preloader-done";
export const PRELOAD_INTRO_KEY = "bf-intro";

/** The <html> element after the head gate has run: it carries the id of the 6 s fallback timer. */
export type GateElement = HTMLElement & { __bfPreT?: number };

/** Inline <head> script: sets data-preload="on" only on a first visit to "/" in a navigation, with motion allowed and JS running. */
export const preloadGateScript = `(function(){try{var d=document.documentElement,s=sessionStorage;var nav=performance.getEntriesByType('navigation')[0];if(location.pathname!=='/'||s.getItem('${PRELOAD_INTRO_KEY}')==='1'||(nav&&nav.type!=='navigate')||d.dataset.motion==='reduce'||localStorage.getItem('bf-motion')==='1'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;d.dataset.preload='on';d.__bfPreT=setTimeout(function(){d.removeAttribute('data-preload');document.querySelectorAll('[data-reveal="pending"]').forEach(function(e){e.removeAttribute('data-reveal')});dispatchEvent(new Event('${PRELOAD_DONE_EVENT}'));try{s.setItem('${PRELOAD_INTRO_KEY}','1')}catch(e){}},6000)}catch(e){}})();`;

/** Critical CSS for the overlay, inline in <head> so the first paint is already the paper screen (the module CSS is not needed for this). */
export const preloadCriticalCss = `.bf-preload{display:none;position:fixed;inset:0;z-index:var(--z-preload,100);flex-direction:column;align-items:center;justify-content:center;background:var(--paper,#EEEBE5)}html[data-preload="on"] .bf-preload{display:flex}html[data-preload="on"]{overflow:hidden}/* Behind the overlay nothing is focusable or announced; visible again when the lift starts so the hero can enter. */html[data-preload="on"]:not([data-preload-lift]) body>:not(.bf-preload){visibility:hidden}`;

export type Milestone = "fonts" | "hydrate" | "scene";

/** Integer weights: fonts, the hydrated page and the hero 3D chunk. The oracle is not waited on: DailyCall reads it anyway. */
export const MILESTONE_WEIGHTS: Record<Milestone, number> = { fonts: 3, hydrate: 1, scene: 3 };
/** Minimum time on screen, so the overlay never flashes. The hero's LCP waits for the lift, so the cap stays short. */
export const MIN_VISIBLE_MS = 800;
export const CAP_MS = 2000;
export const SCENE_TIMEOUT_MS = 1200;

const TOTAL_WEIGHT = Object.values(MILESTONE_WEIGHTS).reduce((a, b) => a + b, 0);

/** Share of the load finished, 0..1, from the milestones done so far. */
export function milestoneProgress(done: ReadonlySet<Milestone>): number {
  let sum = 0;
  for (const m of done) sum += MILESTONE_WEIGHTS[m];
  return Math.min(1, sum / TOTAL_WEIGHT);
}

/** The target the rail eases toward: real progress, or complete once the hard cap has passed. */
export function displayTarget(done: ReadonlySet<Milestone>, elapsedMs: number): number {
  return elapsedMs >= CAP_MS ? 1 : milestoneProgress(done);
}

/** The loader lifts only when fully loaded and it has been visible for the minimum time (no flash). */
export function canLift(progress: number, elapsedMs: number): boolean {
  return progress >= 1 && elapsedMs >= MIN_VISIBLE_MS;
}
