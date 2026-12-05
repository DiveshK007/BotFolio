/**
 * Playground props and pit decoration as plain SVG strings (our own drawing: no user text, no gradients, no glows).
 * Units are px at a 112 px pet (k = 1); CSS scales each <svg> by var(--k). A prop's origin (0, 0) is the plank's top
 * edge at PROP_DX from the plank centre. Inputs are palette hex values from dnaTraits only, never names.
 */
import type { PropKind } from "./playground-logic";

/** x on the plank, relative to its centre, where each prop stands (the pet stands at about +4). */
export const PROP_DX: Record<PropKind, number> = { ball: -36, lantern: -48, rocker: 4, beanbag: -6, pennant: -50, pinwheel: -46 };
/** viewBox [x, y, w, h] per prop, in the same units: the CSS sizes and places the <svg> from these. */
export const PROP_VB: Record<PropKind, [number, number, number, number]> = {
  ball: [-10, -19, 20, 20],
  lantern: [-10, -45, 34, 46],
  rocker: [-32, -54, 62, 62],
  beanbag: [-41, -29, 56, 31],
  pennant: [-3, -50, 27, 51],
  pinwheel: [-11, -57, 22, 58],
};
const HEX = /^#[0-9a-fA-F]{6}$/;
const hex = (v: string | undefined, fb: string) => (v && HEX.test(v) ? v : fb);
const wrap = (kind: PropKind, body: string) => {
  const [x, y, w, h] = PROP_VB[kind];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" aria-hidden="true" focusable="false">${body}</svg>`;
};

/** The shared ball (its own element so it can fly between columns). Bottom of the ball at y 0. */
export const BALL_SVG = wrap("ball",
  `<g data-p="ball"><circle cx="0" cy="-9" r="9" fill="#F3F2EE"/>`
  + `<path d="M-9 -9Q0 -3 9 -9M0 -18Q-5 -9 0 0" fill="none" stroke="#E8B04A" stroke-width="1.6"/>`
  + `<circle cx="0" cy="-9" r="8.6" fill="none" stroke="#D6D5D0" stroke-width=".8"/>`
  + `<ellipse cx="-3.5" cy="-13.5" rx="3" ry="1.6" fill="#fff" transform="rotate(-30 -3.5 -13.5)"/></g>`);

/** Every prop except the ball (the ball is BALL_SVG). pal = the bot's dnaTraits palette. */
export function propSvg(kind: PropKind, pal: readonly string[]): string {
  const p0 = hex(pal[0], "#E8B04A"), p1 = hex(pal[1], "#F08A70");
  switch (kind) {
    case "ball": return BALL_SVG;
    case "lantern": return wrap(kind,
      `<circle data-p="glow" cx="7" cy="-28" r="16" fill="#FFC93C" opacity=".1"/>`
      + `<line x1="0" y1="0" x2="0" y2="-38" stroke="#515257" stroke-width="2"/><path d="M0 -38h7" stroke="#515257" stroke-width="2"/>`
      + `<rect x="3" y="-35" width="8" height="11" rx="2" fill="#FFC93C"/><rect x="2" y="-36.5" width="10" height="2.5" rx="1" fill="#515257"/>`
      + `<rect x="4.5" y="-33" width="2" height="6" rx="1" fill="#fff" opacity=".7"/>`);
    case "rocker": return wrap(kind,
      `<g data-p="rocker"><path d="M-30 -2Q0 6 28 -3" fill="none" stroke="#515257" stroke-width="2.4" stroke-linecap="round"/>`
      + `<path d="M-18 1L-16 -16M14 1L13 -16" stroke="#515257" stroke-width="2" stroke-linecap="round"/>`
      + `<path d="M-22 -17H18" stroke="#636469" stroke-width="3.4" stroke-linecap="round"/>`
      + `<path d="M-22 -17L-28 -52" stroke="#636469" stroke-width="3" stroke-linecap="round"/>`
      + `<path d="M-27 -30L-24 -48" stroke="#515257" stroke-width="1.4"/></g>`);
    case "beanbag": return wrap(kind,
      `<path d="M-34 2Q-40 -22 -14 -24Q4 -26 10 -10Q14 2 4 2Z" fill="#35363B"/>`
      + `<path d="M-30 -12Q-28 -22 -14 -21" fill="none" stroke="#56575C" stroke-width="2" stroke-linecap="round"/>`
      + `<path d="M-20 -4Q-10 -8 0 -4" fill="none" stroke="#2B2C31" stroke-width="1.2"/>`);
    case "pennant": return wrap(kind,
      `<line x1="0" y1="0" x2="0" y2="-46" stroke="#515257" stroke-width="1.8"/><circle cx="0" cy="-47" r="2" fill="#636469"/>`
      + `<g data-p="flag"><path d="M0 -45L22 -39L0 -32Z" fill="${p0}"/><path d="M0 -45L22 -39" stroke="#fff" stroke-opacity=".35" stroke-width="1"/></g>`);
    case "pinwheel": {
      // Four quarter-teardrop blades about the hub at (0, -46), alternating the bot's two palette tones.
      const blade = (deg: number, fill: string) =>
        `<path d="M0 0Q9 -1 9 -9Q4 -5 0 0Z" fill="${fill}" stroke="#fff" stroke-opacity=".35" stroke-width="1" transform="rotate(${deg})"/>`;
      return wrap(kind,
        `<line x1="0" y1="0" x2="0" y2="-46" stroke="#515257" stroke-width="1.8"/>`
        + `<g transform="translate(0 -46)"><g data-p="spin"><g data-p="burst">${blade(0, p0)}${blade(90, p1)}${blade(180, p0)}${blade(270, p1)}</g></g>`
        + `<circle r="2" fill="#636469"/></g>`);
    }
  }
}

/**
 * Pit decoration (back layer, hairline tones with one lit flag): a bucket and spade, a half-buried crawl tunnel, a sand
 * castle, a rake. They sit on the dunes in the below-start zone so it reads as the sandbox, not empty chart. Bottom at y 0.
 */
export const BUCKET_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-13 -36 46 38" aria-hidden="true" focusable="false">`
  + `<path d="M-11 -20L11 -20L8 0L-8 0Z" fill="#3C3D42"/><path d="M-11 -20L11 -20" stroke="#68696E" stroke-width="1.4"/>`
  + `<path d="M-10 -19Q0 -34 10 -19" fill="none" stroke="#535459" stroke-width="1.4"/>`
  + `<path d="M18 2L26 -30" stroke="#535459" stroke-width="2" stroke-linecap="round"/><path d="M23 -30q3-9 7 0l-1 5h-5z" fill="#3C3D42"/></svg>`;
export const TUNNEL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-34 -30 68 31" aria-hidden="true" focusable="false">`
  + `<path d="M-32 0A32 28 0 0 1 32 0Z" fill="#292A2F"/><path d="M-18 0A18 16 0 0 1 18 0Z" fill="#0E0F14"/>`
  + `<path d="M-25 0A25 22 0 0 1 25 0" fill="none" stroke="#35363B" stroke-width="1.2"/>`
  + `<path d="M-27 -13A31 27 0 0 1 6 -27.5" fill="none" stroke="#535459" stroke-width="1" stroke-linecap="round"/></svg>`;
export const CASTLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-28 -56 56 57" aria-hidden="true" focusable="false"><g fill="#292A2F">`
  + `<path d="M-26 0V-18h8v-6h4v6h6v-14h4v-6h4v6h4v14h6v-6h4v6h8V0Z"/></g>`
  + `<path d="M-26 -18h8M-8 -32h6M2 -32h6M18 -18h8" stroke="#434449" stroke-width="1"/>`
  + `<path d="M-2 0v-8a2 2 0 0 1 4 0V0Z" fill="#15161C"/><path d="M2 -44v-10l8 3-8 3" fill="#F3F2EE" fill-opacity=".75"/></svg>`;
export const RAKE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -34 30 36" aria-hidden="true" focusable="false">`
  + `<path d="M2 0L22 -30" stroke="#434449" stroke-width="2" stroke-linecap="round"/>`
  + `<path d="M15 -33L27 -25M17 -30l-3 4M21 -27.5l-3 4M25 -25l-3 4" stroke="#434449" stroke-width="1.6" stroke-linecap="round"/></svg>`;
