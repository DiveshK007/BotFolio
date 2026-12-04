// Motion tokens from DESIGN.md. Framer takes seconds and bezier arrays; anime.js takes ms (see SplitReveal).
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

export const EASE_OUT_CSS = "cubic-bezier(.16,1,.3,1)";
export const EASE_IN_OUT_CSS = "cubic-bezier(.65,0,.35,1)";

// Seconds.
export const DUR = { fast: 0.16, base: 0.28, slow: 0.6, hero: 0.9 } as const;
