/**
 * Bot DNA, "Chibi mascot" direction: the head is the body. A soft satin toy shape with big glossy eyes drawn straight
 * on it, a small low mouth, blush, stub feet, tiny hands and a ground shadow, lit from the top left. Rendered like a
 * vinyl designer toy: layered body shading (core shadow lower right, back-light rim, specular streak), a panel seam,
 * irises with catchlights, metal antenna collars, thumbed hands and soled feet. Detail stays subordinate to the face.
 * Same seed → same traits and same markup; version ≥ 2 adds an evolution badge. Name/persona keywords pin a few
 * traits (Gold Guru wears gold, AlphaWolf has ears). Trait derivation is frozen: a seed keeps its body, palette
 * index, eyes, antenna, accessory and pattern across redesigns (only colours and drawing may change).
 * Plain string building, no DOM, no imports, so it also runs in route handlers and next/og. Output is our own markup only:
 * user text never goes into the SVG (seed/hint only feed a hash; mood, version and uid are whitelisted or sanitised).
 * SVG subset only: no filters, no foreignObject, no CSS keyframes. The default pose is complete without a stylesheet
 * (share-card PNG, <img> data URLs); styles/pets.css animates it in the page via data-part / data-mood / class hooks.
 * Layers: shadow and feet stay on the ground; `.rig` (breathing) wraps `.pose` (mood motion), which holds ears, antenna,
 * body, the arms (in front of the body edge so a raised hand shows), face and accessories. Only the face, dots, zzz and data-mood depend on the mood (see dna.test.ts).
 */
export type DnaMood = "smile" | "sad" | "o" | "think" | "dizzy" | "sleep" | "proud";
export interface DnaInput { seed: string; hint?: string; version?: number; mood?: DnaMood; uid?: string }
export interface DnaTraits { pal: [string, string]; body: string; eyes: string; ant: string; acc: string; pat: string; version: number }

let uid = 0;
export const dnaHash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const fnv = dnaHash;
const rng = (seed: number) => (): number => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Palette: [body colour, deeper base]. Order and top colours are part of the trait contract (dna.test.ts checks the
// index by top colour, and PAL[1] must stay #FFC93C for the gold pin); the bases are retuned warmer for the toy look.
// The greys (PAL[7], the wolf) are a cooler, lighter steel so they do not go flat on the navy band.
const PAL: [string, string][] = [
  ['#4A66E8', '#3346B8'], ['#FFC93C', '#E39A2B'], ['#F26A9A', '#C8507F'], ['#38C79A', '#22977C'],
  ['#F07A45', '#CB5A33'], ['#9078D6', '#6B55B4'], ['#2DB8CC', '#1F8DA8'], ['#B2BBD1', '#7B86A3']
];
const MOODS: readonly DnaMood[] = ['smile', 'sad', 'o', 'think', 'dizzy', 'sleep', 'proud'];
const BODIES = ['square', 'round', 'capsule', 'tv', 'egg'];
const EYES = ['round', 'round', 'visor', 'cyclops', 'sleepy', 'round'];
const ANT = ['ball', 'bolt', 'sprout', 'coil', 'twin', 'none'];
const ACC = ['none', 'none', 'headphones', 'glasses', 'bow', 'cap', 'scarf'];
const PAT = ['none', 'blush', 'stripes', 'spots', 'blush'];

export const DNA_SEED = /^[a-zA-Z0-9_-]{1,64}$/;

export function dnaTraits(seed: string, hint = '', version = 1): DnaTraits {
  const r = rng(fnv(String(seed)));
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const t: DnaTraits = { pal: pick(PAL), body: pick(BODIES), eyes: pick(EYES), ant: pick(ANT), acc: pick(ACC), pat: pick(PAT), version };
  const h = `${hint} ${seed}`.toLowerCase();
  if (/gold|granny/.test(h)) { t.pal = PAL[1]; t.acc = /granny/.test(h) ? 'glasses' : 'chain'; }
  if (/wolf/.test(h)) { t.pal = ['#8A93AB', '#596282']; t.acc = 'ears'; t.eyes = 'round'; }
  if (/moon|rocket|yolo|maxi|momentum/.test(h)) { t.pal = PAL[4]; t.ant = 'bolt'; }
  if (/dip|doctor/.test(h)) { t.pal = PAL[3]; t.acc = 'band'; }
  if (/steady|sam/.test(h)) { t.pal = PAL[7]; t.body = 'tv'; t.acc = 'none'; }
  if (/botfolio|mascot/.test(h)) { t.pal = PAL[0]; t.body = 'square'; t.eyes = 'round'; t.ant = 'ball'; t.acc = 'none'; t.pat = 'blush'; }
  return t;
}

/** Per-body layout in the 120×124 viewBox. Every top is ≥ 23 so the tallest antenna (22 units) stays inside it. shape: silhouette (also the clip). top: antenna base. ey/sp/rx/ry: eye
 *  centre y, half spacing, eye radii. my: mouth y. ck/cy: cheek offset and y. ew: body half-width at eye level (ears).
 *  arm: left shoulder pivot (mirrored for the right). ft: foot offset. tr: upper-right shoulder point (bow, badge, dots).
 *  hw: half-width near the top (cap). */
interface Geo { shape: string; top: number; ey: number; sp: number; rx: number; ry: number; my: number; ck: number; cy: number; ew: number; arm: [number, number]; ft: number; tr: [number, number]; hw: number }
const GEO: Record<string, Geo> = {
  square: { shape: '<rect x="13" y="28" width="94" height="78" rx="32"/>', top: 28, ey: 66, sp: 20, rx: 10, ry: 11.5, my: 85, ck: 32, cy: 80, ew: 47, arm: [19, 86], ft: 19, tr: [94, 38], hw: 36 },
  round: { shape: '<path d="M60 25C91 25 108 44 108 68C108 93 89 106 60 106C31 106 12 93 12 68C12 44 29 25 60 25Z"/>', top: 25, ey: 66, sp: 20, rx: 10, ry: 11.5, my: 85, ck: 32, cy: 80, ew: 48, arm: [18, 86], ft: 19, tr: [91, 35], hw: 32 },
  capsule: { shape: '<rect x="21" y="23" width="78" height="83" rx="38"/>', top: 23, ey: 65, sp: 17, rx: 9.2, ry: 10.8, my: 83, ck: 27, cy: 77, ew: 39, arm: [27, 88], ft: 15, tr: [88, 33], hw: 28 },
  tv: { shape: '<rect x="6" y="31" width="108" height="73" rx="27"/>', top: 31, ey: 64, sp: 21, rx: 9.6, ry: 11, my: 83, ck: 33, cy: 79, ew: 54, arm: [10, 84], ft: 22, tr: [100, 38], hw: 40 },
  egg: { shape: '<path d="M60 23C87 23 103 53 103 76C103 96 85 106 60 106C35 106 17 96 17 76C17 53 33 23 60 23Z"/>', top: 23, ey: 69, sp: 17.5, rx: 9.2, ry: 10.8, my: 87, ck: 28, cy: 82, ew: 42, arm: [22, 89], ft: 15, tr: [86, 35], hw: 23 }
};
// The tv's pale screen: the face sits on it, so its eyes and lids use the screen colour instead of the shell.
const SCREEN = '<rect x="16" y="40" width="88" height="55" rx="19"/>';

/** Mix two #RRGGBB colours; t=0 gives a, t=1 gives b. Keeps every stop derived from the palette. */
export const mix = (a: string, b: string, t: number): string => {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map(i => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
};
/** Short numbers in the markup. */
const n = (v: number): number => Math.round(v * 100) / 100;

interface Ink { b: string; ink: string; rim: string; tint: string; lid: string }

/** Upper eyelid: the eye ellipse above a lash line. hl/hr = lash height at the left/right end, as a fraction of ry
 *  above centre; sag bows the lash line down (a soft, content lid instead of a flat, bored one). */
function lid(x: number, y: number, rx: number, ry: number, hl: number, hr: number, P: Ink, sag = 0): string {
  const lx = x - rx * Math.sqrt(1 - hl * hl), ly = y - ry * hl, rx2 = x + rx * Math.sqrt(1 - hr * hr), ry2 = y - ry * hr;
  const q = `Q${n((lx + rx2) / 2)} ${n((ly + ry2) / 2 + ry * sag)}`;
  return `<path data-part="lid" class="lid" d="M${n(lx - .6)} ${n(ly)}A${n(rx + .6)} ${n(ry + .6)} 0 0 1 ${n(rx2 + .6)} ${n(ry2)}${q} ${n(lx - .6)} ${n(ly)}Z" fill="${P.lid}"/>` +
    `<path d="M${n(rx2 + .4)} ${n(ry2)}${q} ${n(lx - .4)} ${n(ly)}" fill="none" stroke="${P.ink}" stroke-width="1.8" stroke-linecap="round"/>`;
}
/** One glossy eye: dark eyeball, a coloured iris ring round the pupil, the lash line's shadow over its top, a soft
 *  lower bounce light, a big and a small catchlight. data-eye moves it with the pointer. */
function eye(x: number, y: number, rx: number, ry: number, P: Ink, lidMarkup = ''): string {
  return `<g data-eye="1"><ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="url(#${P.b}-e)"/>` +
    `<ellipse cx="${n(x)}" cy="${n(y + ry * .14)}" rx="${n(rx * .78)}" ry="${n(ry * .76)}" fill="url(#${P.b}-i)"/>` +
    `<path d="M${n(x - rx * .98)} ${n(y - ry * .12)}A${n(rx)} ${n(ry)} 0 0 1 ${n(x + rx * .98)} ${n(y - ry * .12)}Q${n(x)} ${n(y - ry * .6)} ${n(x - rx * .98)} ${n(y - ry * .12)}Z" fill="#05060F" opacity=".5"/>` +
    `<path d="M${n(x - rx * .66)} ${n(y + ry * .4)}Q${n(x)} ${n(y + ry * 1.04)} ${n(x + rx * .66)} ${n(y + ry * .4)}Q${n(x)} ${n(y + ry * .74)} ${n(x - rx * .66)} ${n(y + ry * .4)}Z" fill="${P.rim}" opacity=".75"/>` +
    `<ellipse cx="${n(x - rx * .28)}" cy="${n(y - ry * .32)}" rx="${n(rx * .38)}" ry="${n(ry * .34)}" fill="#FFFFFF"/>` +
    `<circle cx="${n(x + rx * .36)}" cy="${n(y + ry * .2)}" r="${n(rx * .16)}" fill="#FFFFFF" opacity=".9"/>${lidMarkup}</g>`;
}
/** Visor eye: a light oval on the dark visor band. */
function visorEye(x: number, y: number, rx: number, ry: number, P: Ink): string {
  return `<g data-eye="1"><ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${P.tint}"/><ellipse cx="${n(x - rx * .3)}" cy="${n(y - ry * .3)}" rx="${n(rx * .3)}" ry="${n(ry * .26)}" fill="#FFFFFF"/></g>`;
}
/** Swirl for dizzy: half circles of growing radius, alternately above and below the centre line. */
function swirl(x: number, y: number, k: number, c: string): string {
  const a = (r: number, ex: number) => `A${n(r)} ${n(r)} 0 0 1 ${n(ex)} ${n(y)}`;
  return `<g class="swirl"><path d="M${n(x)} ${n(y)}${a(k / 2, x + k)}${a(k, x - k)}${a(k * 1.5, x + 2 * k)}${a(k * 2, x - 2 * k)}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/></g>`;
}

function eyes(kind: string, mood: DnaMood, g: Geo, P: Ink): string {
  const cyc = kind === 'cyclops', vis = kind === 'visor';
  const xs = cyc ? [60] : [60 - g.sp, 60 + g.sp];
  let rx = cyc ? g.rx * 1.5 : g.rx, ry = cyc ? g.ry * 1.42 : g.ry;
  const ey = g.ey, col = vis ? P.tint : P.ink;
  // The visor: a soft dark glass band behind both eyes (the only dark facial area, and only for this trait).
  const band = vis ? `<rect x="${n(60 - g.sp - g.rx - 6)}" y="${n(ey - g.ry - 3)}" width="${n(2 * (g.sp + g.rx + 6))}" height="${n(2 * g.ry + 6)}" rx="${n(g.ry + 3)}" fill="url(#${P.b}-v)"/><path d="M${n(60 - g.sp)} ${n(ey - g.ry - 1)}H${n(60 + g.sp)}" stroke="#FFFFFF" stroke-opacity=".22" stroke-width="1.4" stroke-linecap="round"/>` : '';
  const wrap = (s: string, blink: boolean) => `<g data-part="eyes" class="look">${band}${blink ? `<g class="blinker">${s}</g>` : s}</g>`;
  const sw = vis ? .78 : 1;
  if (mood === 'dizzy') return wrap(xs.map(x => swirl(x, ey, (cyc ? 4.4 : 3.2) * sw, col)).join(''), false);
  if (mood === 'sleep') return wrap(xs.map(x => `<path d="M${n(x - rx * .78)} ${n(ey)}Q${n(x)} ${n(ey + ry * .6)} ${n(x + rx * .78)} ${n(ey)}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/>`).join(''), false);
  if (mood === 'proud') return wrap(xs.map(x => `<path d="M${n(x - rx * .78)} ${n(ey + 2)}Q${n(x)} ${n(ey - ry * .95)} ${n(x + rx * .78)} ${n(ey + 2)}" fill="none" stroke="${col}" stroke-width="2.8" stroke-linecap="round"/>`).join(''), false);
  if (mood === 'o') { rx += 1; ry += 1.6; }
  // think: the eyes glance up and to the side; sad: worried lids that droop to the outside.
  const dx = mood === 'think' ? 1.6 : 0, dy = mood === 'think' ? -1.8 : mood === 'sad' ? .8 : 0;
  if (vis) return wrap(xs.map(x => visorEye(x + dx, ey + dy, rx * .8, ry * .86, P)).join(''), true);
  const lidFor = (x: number, i: number): string => {
    const outerLeft = cyc || i === 0;
    // One eye has no inner corners to droop, so the cyclops gets a low, heavy lid instead (and a tear, see brows).
    if (mood === 'sad') return cyc ? lid(x, ey + dy, rx, ry, .4, .4, P, .2) : outerLeft ? lid(x, ey + dy, rx, ry, .2, .82, P, .06) : lid(x, ey + dy, rx, ry, .82, .2, P, .06);
    // Drowsy, not bored: the lid edge follows the eye's own curve (bowed up) and dips a little to the outside.
    if (kind === 'sleepy' && mood !== 'o') return cyc ? lid(x + dx, ey + dy, rx, ry, .3, .3, P, -.16) : outerLeft ? lid(x + dx, ey + dy, rx, ry, .18, .36, P, -.16) : lid(x + dx, ey + dy, rx, ry, .36, .18, P, -.16);
    return '';
  };
  return wrap(xs.map((x, i) => eye(x + dx, ey + dy, rx, ry, P, lidFor(x, i))).join(''), true);
}
function brows(mood: DnaMood, kind: string, g: Geo, P: Ink): string {
  if (mood !== 'sad' && mood !== 'think') return '';
  const cyc = kind === 'cyclops', top = g.ey - (cyc ? g.ry * 1.42 : g.ry) - 4.5, L = cyc ? 60 : 60 - g.sp, R = cyc ? 60 : 60 + g.sp, w = cyc ? 9 : 5.5;
  // A single arched brow over one eye reads as worried, so a sad cyclops gets a tear instead of a brow.
  if (cyc && mood === 'sad') { const x = n(60 + g.rx * 1.5 + 1), y = n(g.ey + g.ry * .9); return `<path data-part="tear" d="M${x} ${y - 4.2}C${x + 1} ${y - 2.2} ${x + 3} ${y - .4} ${x + 3} ${y + 1.4}A3 3 0 0 1 ${x - 3} ${y + 1.4}C${x - 3} ${y - .4} ${x - 1} ${y - 2.2} ${x} ${y - 4.2}Z" fill="#9BD9FF" stroke="#FFFFFF" stroke-opacity=".6" stroke-width=".8"/>`; }
  const d = cyc
    ? `M${L - w} ${top}L${L + w} ${top - 3}`
    : mood === 'sad'
      ? `M${L - w} ${top + 2.5}L${L + w} ${top - 1.5}M${R + w} ${top + 2.5}L${R - w} ${top - 1.5}`
      : `M${L - w} ${top}L${L + w} ${top + .5}M${R - w} ${top - 3}L${R + w} ${top - 4.5}`;
  return `<path data-part="brow" d="${d}" fill="none" stroke="${P.ink}" stroke-width="2.3" stroke-linecap="round"/>`;
}
function mouth(mood: DnaMood, g: Geo, P: Ink): string {
  const cx = 60, my = g.my, tongue = '#FF8C9E';
  const m: Record<DnaMood, string> = {
    smile: `<path d="M${cx - 5} ${my - 1}Q${cx} ${my + 5} ${cx + 5} ${my - 1}" fill="none" stroke="${P.ink}" stroke-width="2.4" stroke-linecap="round"/>`,
    proud: `<path d="M${cx - 6.5} ${my - 2}Q${cx} ${my - 1} ${cx + 6.5} ${my - 2}Q${cx + 6} ${my + 6.5} ${cx} ${my + 6.5}Q${cx - 6} ${my + 6.5} ${cx - 6.5} ${my - 2}Z" fill="${P.ink}"/><path d="M${cx - 3.6} ${my + 4.6}Q${cx} ${my + 1.4} ${cx + 3.6} ${my + 4.6}Q${cx} ${my + 6.6} ${cx - 3.6} ${my + 4.6}Z" fill="${tongue}"/>`,
    sad: `<path d="M${cx - 4.5} ${my + 2}Q${cx} ${my - 2.5} ${cx + 4.5} ${my + 2}" fill="none" stroke="${P.ink}" stroke-width="2.4" stroke-linecap="round"/>`,
    o: `<ellipse cx="${cx}" cy="${my + 1}" rx="3.4" ry="4.2" fill="${P.ink}"/><ellipse cx="${cx}" cy="${my + 3.2}" rx="2" ry="1.2" fill="${tongue}" opacity=".85"/>`,
    think: `<path d="M${cx - 1} ${my + 1}Q${cx + 2.5} ${my - 1.2} ${cx + 6} ${my + .4}" fill="none" stroke="${P.ink}" stroke-width="2.4" stroke-linecap="round"/>`,
    dizzy: `<path d="M${cx - 6} ${my}q1.5 -2.4 3 0t3 0 3 0 3 0" fill="none" stroke="${P.ink}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    sleep: `<ellipse cx="${cx}" cy="${my + 1}" rx="2.2" ry="2.6" fill="${P.ink}"/>`
  };
  return `<g data-part="mouth">${m[mood]}</g>`;
}
function antenna(kind: string, top: number, c2: string, lite: string, b: string): string {
  // Glossy bulb: inner glow from the gradient and a crisp catchlight.
  const ball = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${b}-k)"/><ellipse cx="${n(x - r * .34)}" cy="${n(y - r * .42)}" rx="${n(r * .36)}" ry="${n(r * .22)}" transform="rotate(-30 ${n(x - r * .34)} ${n(y - r * .42)})" fill="#FFFFFF" opacity=".9"/>`;
  // A rod with a lit edge, seated in a metal collar (the body hides the collar's lower half).
  const stalk = (d: string) => `<path d="${d}" fill="none" stroke="${c2}" stroke-width="2.6" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${lite}" stroke-opacity=".55" stroke-width=".9" stroke-linecap="round" transform="translate(-.6 0)"/>`;
  const collar = (x: number, y: number) => `<rect x="${x - 4.6}" y="${y - 2.8}" width="9.2" height="5.6" rx="2.6" fill="url(#${b}-m)"/><path d="M${x - 2.8} ${y - 1.5}H${x + 1}" stroke="#FFFFFF" stroke-opacity=".6" stroke-width=".9" stroke-linecap="round"/>`;
  const vein = (d: string) => `<path d="${d}" fill="none" stroke="#E6FFF4" stroke-opacity=".6" stroke-width=".9" stroke-linecap="round"/>`;
  const s = ({
    ball: `${stalk(`M60 ${top + 2}V${top - 11}`)}${ball(60, top - 16, 6)}${collar(60, top)}`,
    bolt: `<path d="M63.5 ${top - 21}L54.5 ${top - 8.5}H61L56.5 ${top + 3}L69 ${top - 11.5}H62.5L67.5 ${top - 21}Z" fill="#FFC93C" stroke="#FFC93C" stroke-width="2.4" stroke-linejoin="round"/><path d="M61 ${top - 8.5}L56.5 ${top + 3}L69 ${top - 11.5}H62.5Z" fill="#E39A2B" opacity=".55"/><path d="M62.5 ${top - 18}L59.5 ${top - 12}" stroke="#FFF1C2" stroke-width="1.4" stroke-linecap="round"/>`,
    sprout: `${stalk(`M60 ${top + 2}V${top - 9}`)}<path d="M60 ${top - 8}C51 ${top - 7} 45.5 ${top - 13} 45 ${top - 19.5}C53 ${top - 20} 59.5 ${top - 16} 60 ${top - 8}Z" fill="#6FDDB3"/><path d="M60 ${top - 10}C67 ${top - 10} 73.5 ${top - 15} 74 ${top - 22}C66 ${top - 22.5} 60.5 ${top - 18} 60 ${top - 10}Z" fill="#3CC497"/>${vein(`M58.5 ${top - 9.5}Q52 ${top - 12} 47.5 ${top - 17.5}M61.5 ${top - 11.5}Q67 ${top - 14} 71.5 ${top - 19.5}`)}${collar(60, top)}`,
    coil: `<path d="M60 ${top + 2}c-5.5 -2.4 5.5 -4.6 0 -7s5.5 -4.6 0 -7 5 -2.4 0 -5" fill="none" stroke="${c2}" stroke-width="2.6" stroke-linecap="round"/><path d="M59.4 ${top + 1.4}c-5.5 -2.4 5.5 -4.6 0 -7s5.5 -4.6 0 -7" fill="none" stroke="${lite}" stroke-opacity=".5" stroke-width=".9" stroke-linecap="round"/>${ball(60, top - 16.5, 4.8)}${collar(60, top)}`,
    twin: `${stalk(`M49 ${top + 4}Q44 ${top - 4} 41 ${top - 10}M71 ${top + 4}Q76 ${top - 4} 79 ${top - 10}`)}${ball(40, top - 13, 4.6)}${ball(80, top - 13, 4.6)}`,
    none: ''
  } as Record<string, string>)[kind];
  return `<g data-part="antenna">${s}</g>`;
}
/** Accessories in front of the body (ears go behind it, see dnaSvg). Clip-based ones wrap the silhouette exactly. */
function accessory(kind: string, g: Geo, eyeKind: string, c: string, c2: string, deep: string, b: string): string {
  const top = g.top, [tx, ty] = g.tr, cyc = eyeKind === 'cyclops';
  const ring = (x: number, r: number) => `<circle cx="${n(x)}" cy="${g.ey}" r="${n(r)}"/>`;
  const gr = cyc ? g.ry * 1.42 + 3.6 : g.ry + 3.4;
  const gl = (x: number) => `M${n(x + gr * .2)} ${n(g.ey + gr * .62)}L${n(x + gr * .62)} ${n(g.ey + gr * .2)}`;
  const earL = (s: 1 | -1) => { const x = (d: number) => 60 + s * (g.hw - d); return `<path d="M${x(-4)} ${top + 22}L${x(-2)} ${top - 8}Q${x(-1)} ${top - 12} ${x(3)} ${top - 9}L${x(22)} ${top + 10}Z" fill="${c2}" stroke="${c2}" stroke-width="4" stroke-linejoin="round"/><path d="M${x(1)} ${top + 12}L${x(1)} ${top - 3}L${x(13)} ${top + 9}Z" fill="#F2A7BE" opacity=".7" stroke="#F2A7BE" stroke-opacity=".7" stroke-width="2" stroke-linejoin="round"/><path d="M${x(0)} ${top + 9}L${x(0)} ${top}L${x(7)} ${top + 7}Z" fill="#C8507F" opacity=".35"/><path d="M${x(-3)} ${top + 6}L${x(-1.6)} ${top - 7}" stroke="${mix(c, '#FFFFFF', .5)}" stroke-opacity=".6" stroke-width="1.2" stroke-linecap="round"/>`; };
  // A point on the headband's cubic, nudged up so the highlight rides its top edge.
  const bz = (t: number) => { const u = 1 - t, x0 = 60 - g.ew + 1, x1 = 60 + g.ew - 1, y0 = g.ey - 4, y1 = top - 14; return `${n(u * u * u * x0 + 3 * u * t * (u * x0 + t * x1) + t * t * t * x1)} ${n((u * u * u + t * t * t) * y0 + 3 * u * t * y1 - 1.1)}`; };
  const cup = (x: number) => `<rect x="${x - 6.5}" y="${g.ey - 13}" width="13" height="24" rx="6.5" fill="#2C3156"/><rect x="${x - 3.8}" y="${g.ey - 8}" width="7.6" height="14" rx="3.8" fill="${c}" opacity=".85"/><path d="M${x - 2} ${g.ey - 6}v6" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="1.2" stroke-linecap="round"/>`;
  const a = ({
    chain: `<path d="M${60 - g.hw * .9} 91Q60 103 ${60 + g.hw * .9} 91" fill="none" stroke="#B9800F" stroke-width="2.4" stroke-dasharray=".1 3.6" stroke-linecap="round"/><path d="M${60 - g.hw * .9} 90.4Q60 102.4 ${60 + g.hw * .9} 90.4" fill="none" stroke="#FFE7A0" stroke-width="1" stroke-dasharray=".1 3.6" stroke-linecap="round"/><path d="M60 95L64.5 100L60 105L55.5 100Z" fill="#FFC93C" stroke="#E0A22A" stroke-width="1.2" stroke-linejoin="round"/><path d="M60 100L64.5 100L60 105Z" fill="#E39A2B" opacity=".6"/><path d="M58.6 99.2L60 97.6" stroke="#FFF4D0" stroke-width="1.2" stroke-linecap="round"/>`,
    ears: earL(-1) + earL(1),
    headphones: `<path d="M${60 - g.ew + 1} ${g.ey - 4}C${60 - g.ew + 1} ${top - 14} ${60 + g.ew - 1} ${top - 14} ${60 + g.ew - 1} ${g.ey - 4}" fill="none" stroke="#2C3156" stroke-width="4.4" stroke-linecap="round"/><path d="M${[.14, .24, .34, .44].map(bz).join('L')}" fill="none" stroke="#6E77A8" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>${cup(60 - g.ew + .5)}${cup(60 + g.ew - .5)}`,
    glasses: `<g fill="#FFFFFF" fill-opacity=".12" stroke="#262A48" stroke-width="2.2">${cyc ? ring(60, gr) : ring(60 - g.sp, gr) + ring(60 + g.sp, gr)}</g>${cyc ? '' : `<path d="M${n(60 - g.sp + gr)} ${g.ey - 1}Q60 ${g.ey - 4} ${n(60 + g.sp - gr)} ${g.ey - 1}" fill="none" stroke="#262A48" stroke-width="2.2"/>`}<path d="${cyc ? gl(60) : gl(60 - g.sp) + gl(60 + g.sp)}" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>`,
    bow: `<g transform="rotate(18 ${tx} ${ty})"><path d="M${tx - 1} ${ty + 1}L${tx - 5} ${ty + 9}L${tx - 1.5} ${ty + 8}L${tx + .5} ${ty + 10}L${tx + 1.5} ${ty + 1}Z" fill="#D9557F"/><path d="M${tx} ${ty}C${tx - 6} ${ty - 9} ${tx - 15} ${ty - 7} ${tx - 13} ${ty + 1}C${tx - 12} ${ty + 7} ${tx - 5} ${ty + 4} ${tx} ${ty}Z" fill="#F57FA8"/><path d="M${tx} ${ty}C${tx + 6} ${ty - 9} ${tx + 15} ${ty - 7} ${tx + 13} ${ty + 1}C${tx + 12} ${ty + 7} ${tx + 5} ${ty + 4} ${tx} ${ty}Z" fill="#F57FA8"/><path d="M${tx - 3} ${ty}Q${tx - 7} ${ty - 1} ${tx - 9} ${ty + 2}M${tx + 3} ${ty}Q${tx + 7} ${ty - 1} ${tx + 9} ${ty + 2}" fill="none" stroke="#C8507F" stroke-opacity=".6" stroke-width="1" stroke-linecap="round"/><circle cx="${tx}" cy="${ty}" r="3.6" fill="#D9557F"/><circle cx="${tx - 1}" cy="${ty - 1.2}" r="1.1" fill="#FFFFFF" opacity=".5"/><path d="M${tx - 10} ${ty - 3}Q${tx - 7} ${ty - 5.5} ${tx - 4} ${ty - 3.5}" fill="none" stroke="#FFFFFF" stroke-opacity=".5" stroke-width="1.3" stroke-linecap="round"/></g>`,
    cap: `<path d="M${60 - g.hw} ${top + 15}C${60 - g.hw} ${top - 8} ${60 + g.hw} ${top - 8} ${60 + g.hw} ${top + 15}Q60 ${top + 9} ${60 - g.hw} ${top + 15}Z" fill="${c2}"/><path d="M60 ${top - 2}Q${60 - g.hw * .45} ${top + 2} ${60 - g.hw * .5} ${top + 12.2}M60 ${top - 2}Q${60 + g.hw * .45} ${top + 2} ${60 + g.hw * .5} ${top + 12.2}" fill="none" stroke="${deep}" stroke-opacity=".45" stroke-width="1"/><path d="M${60 - g.hw} ${top + 15}Q60 ${top + 9} ${60 + g.hw} ${top + 15}" fill="none" stroke="${deep}" stroke-opacity=".5" stroke-width="1.6"/><path d="M${60 + g.hw * .3} ${top + 12}Q${60 + g.hw + 10} ${top + 9} ${60 + g.hw + 16} ${top + 15}Q${60 + g.hw + 4} ${top + 17} ${60 + g.hw * .3} ${top + 15}Z" fill="${mix(c2, '#000000', .18)}"/><path d="M${60 + g.hw * .5} ${top + 12.4}Q${60 + g.hw + 8} ${top + 10} ${60 + g.hw + 13} ${top + 13.4}" fill="none" stroke="#FFFFFF" stroke-opacity=".3" stroke-width="1" stroke-linecap="round"/><path d="M${60 - g.hw * .6} ${top + 4}Q${60 - g.hw * .3} ${top - 2} ${60} ${top - 2.4}" fill="none" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/><circle cx="60" cy="${top - 2.6}" r="2.6" fill="${mix(c2, '#000000', .18)}"/><circle cx="59.2" cy="${top - 3.4}" r=".9" fill="#FFFFFF" opacity=".45"/>`,
    scarf: `<g clip-path="url(#${b})"><rect x="0" y="102" width="120" height="3" fill="${deep}" opacity=".3"/><rect x="0" y="93" width="120" height="9" fill="#F26A9A"/><path d="M0 95.5H120" stroke="#FFFFFF" stroke-opacity=".3" stroke-width="1.4"/><path d="M0 100.6H120" stroke="#C8507F" stroke-width="1.6"/><path d="M0 97.6H120" stroke="#C8507F" stroke-opacity=".5" stroke-width="5" stroke-dasharray=".8 2.6"/></g><path d="M${60 + g.hw * .55} 97L${60 + g.hw * .55 + 4} 112Q${60 + g.hw * .55 + 8} 113 ${60 + g.hw * .55 + 11} 110L${60 + g.hw * .55 + 8} 96Z" fill="#D9557F"/><path d="M${60 + g.hw * .55 + 4.2} 112.4l-.6 2.4M${60 + g.hw * .55 + 7.4} 112.6v2.4M${60 + g.hw * .55 + 10.4} 110.8l.8 2.2" fill="none" stroke="#D9557F" stroke-width="1.2" stroke-linecap="round"/><path d="M${60 + g.hw * .55 + 2.4} 99.4L${60 + g.hw * .55 + 5.6} 110" stroke="#FF9FC0" stroke-width="1" stroke-linecap="round"/>`,
    band: `<g clip-path="url(#${b})"><rect x="0" y="${top + 17}" width="120" height="2.4" fill="${deep}" opacity=".25"/><rect x="0" y="${top + 9}" width="120" height="8" fill="#EEF1F8"/><path d="M0 ${top + 10.4}H120" stroke="#FFFFFF" stroke-width="1.2"/><path d="M0 ${top + 16.2}H120" stroke="#C9CFDF" stroke-width="1.4"/></g><rect x="54" y="${top + 6}" width="12" height="14" rx="3.5" fill="#FFFFFF" stroke="#D5DAE8" stroke-width=".8"/><path d="M60 ${top + 17}C56.2 ${top + 14.4} 55.4 ${top + 11.2} 57.8 ${top + 10.3}C58.9 ${top + 9.9} 59.7 ${top + 10.6} 60 ${top + 11.4}C60.3 ${top + 10.6} 61.1 ${top + 9.9} 62.2 ${top + 10.3}C64.6 ${top + 11.2} 63.8 ${top + 14.4} 60 ${top + 17}Z" fill="#E0504A"/><circle cx="58.2" cy="${top + 11.6}" r=".8" fill="#FFB0AA"/>`,
    none: ''
  } as Record<string, string>)[kind];
  return `<g data-part="acc">${a}</g>`;
}
/** Pattern drawn inside the body clip (stripes, spots). Blush is drawn on the face as cheeks instead. */
function bodyPattern(kind: string, lite: string): string {
  return ({
    stripes: `<g data-part="pat" fill="${lite}" opacity=".22"><rect x="0" y="94" width="120" height="4"/><rect x="0" y="101" width="120" height="4"/><rect x="0" y="32" width="120" height="3.4" opacity=".7"/></g>`,
    spots: `<g data-part="pat" fill="${lite}" opacity=".32"><circle cx="24" cy="92" r="4.5"/><circle cx="33" cy="99" r="2.6"/><circle cx="95" cy="46" r="3.6"/><circle cx="100" cy="88" r="5"/></g>`,
    blush: '', none: ''
  } as Record<string, string>)[kind];
}

/** Deterministic bot SVG. Pass `uid` (React useId) so server and client markup match. */
export function dnaSvg({ seed = 'botfolio', hint = '', version = 1, mood: moodIn = 'smile', uid: fixedUid }: DnaInput): string {
  // Whitelist what gets interpolated: a route handler may pass raw query values here.
  const mood: DnaMood = MOODS.includes(moodIn) ? moodIn : 'smile';
  const ver = Math.min(99, Math.max(1, Math.trunc(Number(version)) || 1));
  const t = dnaTraits(seed, hint, version), g = GEO[t.body], evo = ver >= 2, tv = t.body === 'tv';
  // Slightly warmer and softer than the raw palette, so the toys sit calmly on navy and on white.
  const c = mix(t.pal[0], '#FFF1E4', .1), c2 = mix(t.pal[1], t.pal[0], .12);
  const lite = mix(c, '#FFFFFF', .45), deep = mix(c2, '#1B1433', .14), bc = evo ? '#FFC93C' : c;
  const scr = mix(c, '#FFFFFF', .8), scr2 = mix(c, '#FFFFFF', .64);
  // Ids are unique per instance: the uid has no '-' (sanitised), the gradient suffix starts with '-'.
  const b = 'dna' + (fnv(`${seed}${hint}`) % 1e7) + '_' + (String(fixedUid ?? ++uid).replace(/\W/g, '') || ++uid);
  const P: Ink = { b, ink: mix('#15172C', c2, .22), rim: tv ? mix(c, '#FFFFFF', .2) : mix(c, '#FFFFFF', .55), tint: mix(c, '#FFFFFF', .85), lid: tv ? `url(#${b}-t)` : `url(#${b}-b)` };
  const blushy = t.pat === 'blush';
  // 'o' flushes the cheeks pink on bots without blush, so the puff in pets.css has something to show.
  // Pink cheeks get a soft glint (the plain lite glow on unblushed bots stays without one).
  const ck = (x: number) => `<ellipse cx="${x}" cy="${g.cy}" rx="7" ry="4.4"/>${blushy || mood === 'o' ? `<ellipse cx="${x - 2}" cy="${g.cy - 1.5}" rx="2.2" ry="1" fill="#FFFFFF" opacity=".45"/>` : ''}`;
  const cheeks = `<g data-part="${blushy ? 'pat' : 'cheek'}" class="cheek" fill="url(#${b}-${!blushy && mood === 'o' ? 'f' : 'r'})">${ck(60 - g.ck)}${ck(60 + g.ck)}</g>`;
  const sx = 120 - g.tr[0] - 2, sy = g.tr[1] - 8;
  const spark = mood === 'proud' ? `<path data-part="spark" d="M${sx} ${sy - 5}Q${sx} ${sy} ${sx + 5} ${sy}Q${sx} ${sy} ${sx} ${sy + 5}Q${sx} ${sy} ${sx - 5} ${sy}Q${sx} ${sy} ${sx} ${sy - 5}Z" fill="#FFC93C"/>` : '';
  // Thought dots and zzz float outside the body, so they use a mid slate that reads on navy and on white.
  const [dx, dy] = [Math.min(g.tr[0] - 2, 96), g.tr[1] - 16];
  const dots = mood === 'think' ? `<g data-part="dots" fill="#8790B4"><circle class="dot d1" cx="${dx}" cy="${dy + 4}" r="2.2"/><circle class="dot d2" cx="${dx + 7}" cy="${dy}" r="2.6"/><circle class="dot d3" cx="${dx + 15}" cy="${dy - 5}" r="3"/></g>` : '';
  const zzz = mood === 'sleep' ? `<g data-part="zzz" fill="none" stroke="#8790B4" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path class="z" d="M${dx} ${dy + 4}h6l-6 6h6"/><path class="z z2" d="M${dx + 9} ${dy - 6}h4.5l-4.5 4.5h4.5"/></g>` : '';
  const ears = t.acc === 'ears', phones = t.acc === 'headphones';
  // Side knobs: a lit cylinder with a highlight; one <g> each so the born intro pops them round their own centre.
  const nub = (x: number) => `<g><rect x="${x}" y="${g.ey - 7}" width="9" height="14" rx="4.5" fill="url(#${b}-n)"/><path d="M${x + 2.6} ${g.ey - 3.4}v5" stroke="${lite}" stroke-opacity=".7" stroke-width="1.3" stroke-linecap="round"/></g>`;
  const earNubs = phones ? '' : `<g data-part="ear">${nub(60 - g.ew - 4)}${nub(60 + g.ew - 5)}</g>`;
  // Arm in its own frame (rotated 30deg round its centre): mitten, a thumb bump toward the body, a lit edge.
  const arm = (side: 'l' | 'r') => `<g transform="translate(${side === 'l' ? g.arm[0] : 120 - g.arm[0]} ${g.arm[1]})${side === 'r' ? ' scale(-1 1)' : ''}"><g data-part="arm" class="arm a${side}"><g transform="rotate(30 -4.6 6.4)"><ellipse cx="-.2" cy="10" rx="2.3" ry="2.6" fill="url(#${b}-a)" stroke="${deep}" stroke-opacity=".3" stroke-width=".6"/><ellipse cx="-4.6" cy="6.4" rx="5.4" ry="7" fill="url(#${b}-a)"/><path d="M-8.8 6Q-9 1.6 -5.6 .2" fill="none" stroke="${lite}" stroke-opacity=".7" stroke-width="1.3" stroke-linecap="round"/></g></g></g>`;
  // Foot: contact shadow, the toe, a darker sole, a top highlight.
  const foot = (x: number) => `<ellipse cx="${x}" cy="111.6" rx="11" ry="2.2" fill="url(#${b}-s)"/><ellipse cx="${x}" cy="106.5" rx="10" ry="6.2" fill="url(#${b}-a)"/><path d="M${x - 9.6} 108.2Q${x} 116.8 ${x + 9.6} 108.2Q${x} 112 ${x - 9.6} 108.2Z" fill="${deep}" opacity=".6"/><ellipse cx="${x - 2}" cy="103.6" rx="5" ry="1.8" fill="${lite}" opacity=".45"/>`;
  // Moulded-object details: a panel seam (the chain hides it; the tv gets a speaker grille and a screen bevel instead).
  const sy0 = g.my + 9, hw = g.hw;
  const seam = t.acc === 'chain' ? '' : tv ? `<path d="M34 41.4H86" stroke="${deep}" stroke-opacity=".3" stroke-width="1.6" stroke-linecap="round"/><g fill="${deep}" opacity=".45"><circle cx="86" cy="99.6" r="1.1"/><circle cx="90" cy="99.6" r="1.1"/><circle cx="94" cy="99.6" r="1.1"/></g>`
    : `<path d="M0 ${sy0}Q60 ${sy0 + 7} 120 ${sy0}" fill="none" stroke="${deep}" stroke-opacity=".32" stroke-width="1"/><path d="M0 ${sy0 + 1}Q60 ${sy0 + 8} 120 ${sy0 + 1}" fill="none" stroke="${lite}" stroke-opacity=".4" stroke-width=".8"/>`;
  const evoBadge = evo ? `<g data-part="evo"><circle cx="${Math.min(g.tr[0] + 11, 106)}" cy="${g.tr[1] - 7}" r="10.5" fill="#FFC93C"/><text x="${Math.min(g.tr[0] + 11, 106)}" y="${g.tr[1] - 2.8}" text-anchor="middle" font-size="11" font-weight="500" font-family="Geist, Inter, Arial, sans-serif" fill="#0A0B14">v${ver}</text></g>` : '';
  const screen = tv ? `<g fill="url(#${b}-t)" stroke="${c2}" stroke-opacity=".28" stroke-width="1">${SCREEN}</g><path d="M26 47Q30 43 38 43" fill="none" stroke="#FFFFFF" stroke-opacity=".8" stroke-width="2" stroke-linecap="round"/>` : '';
  return `<svg viewBox="0 0 120 124" aria-hidden="true" focusable="false" data-mood="${mood}" style="color:${c}">
    <defs>
      <clipPath id="${b}">${g.shape}</clipPath>
      <radialGradient id="${b}-b" gradientUnits="userSpaceOnUse" cx="46" cy="40" fx="40" fy="32" r="84"><stop offset="0" stop-color="${lite}"/><stop offset=".42" stop-color="${c}"/><stop offset="1" stop-color="${c2}"/></radialGradient>
      <linearGradient id="${b}-t" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="95"><stop offset="0" stop-color="${scr2}"/><stop offset=".5" stop-color="${scr}"/></linearGradient>
      <linearGradient id="${b}-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c, c2, .45)}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
      <linearGradient id="${b}-e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101226"/><stop offset=".55" stop-color="${mix('#101226', c2, .25)}"/><stop offset="1" stop-color="${mix('#101226', c, .6)}"/></linearGradient>
      <linearGradient id="${b}-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c2, '#14162E', .55)}"/><stop offset="1" stop-color="${mix(c2, '#14162E', .78)}"/></linearGradient>
      <radialGradient id="${b}-k" cx=".5" cy=".56" r=".6" fx=".44" fy=".52"><stop offset="0" stop-color="${mix(bc, '#FFFFFF', .6)}"/><stop offset=".45" stop-color="${bc}"/><stop offset="1" stop-color="${mix(bc, '#000000', .36)}"/></radialGradient>
      <radialGradient id="${b}-i"><stop offset=".4" stop-color="#05060F"/><stop offset=".53" stop-color="${mix(c, '#FFFFFF', .15)}"/><stop offset=".8" stop-color="${mix(c2, '#101226', .35)}"/><stop offset="1" stop-color="${mix(c2, '#101226', .35)}" stop-opacity="0"/></radialGradient>
      <linearGradient id="${b}-l" x1=".2" y1=".15" x2=".9" y2="1"><stop offset=".5" stop-color="${mix(c, '#FFFFFF', .5)}" stop-opacity="0"/><stop offset="1" stop-color="${mix(c, '#FFFFFF', .5)}" stop-opacity=".75"/></linearGradient>
      <linearGradient id="${b}-m"><stop offset="0" stop-color="${mix(c2, '#2A2F4A', .3)}"/><stop offset=".32" stop-color="${mix(c, '#FFFFFF', .75)}"/><stop offset=".6" stop-color="${mix(c, '#C9CEDF', .45)}"/><stop offset="1" stop-color="${mix(c2, '#2A2F4A', .4)}"/></linearGradient>
      <linearGradient id="${b}-n"><stop offset="0" stop-color="${mix(c, c2, .2)}"/><stop offset=".55" stop-color="${c2}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
      <radialGradient id="${b}-r"><stop offset="0" stop-color="${blushy ? mix(c, '#FF4F86', .62) : lite}" stop-opacity="${blushy ? .75 : .35}"/><stop offset="1" stop-color="${blushy ? mix(c, '#FF4F86', .62) : lite}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${b}-f"><stop offset="0" stop-color="${mix(c, '#FF4F86', .62)}" stop-opacity=".7"/><stop offset="1" stop-color="${mix(c, '#FF4F86', .62)}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${b}-d"><stop offset=".3" stop-color="${deep}" stop-opacity=".32"/><stop offset="1" stop-color="${deep}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${b}-h"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".7"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
      <radialGradient id="${b}-s"><stop offset="0" stop-color="#05060F" stop-opacity=".42"/><stop offset="1" stop-color="#05060F" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse data-part="shadow" cx="60" cy="112" rx="38" ry="5.5" fill="url(#${b}-s)"/>
    <g data-part="foot">${foot(60 - g.ft)}${foot(60 + g.ft)}</g>
    <g class="rig"><g class="pose">
    ${earNubs}
    ${antenna(t.ant, g.top, c2, lite, b)}
    ${ears ? accessory('ears', g, t.eyes, c, c2, deep, b) : ''}
    <g data-part="body">
      <g fill="url(#${b}-b)" stroke="${c2}" stroke-opacity=".35" stroke-width="1">${g.shape}</g>
      <g clip-path="url(#${b})">${bodyPattern(t.pat, lite)}<ellipse cx="60" cy="110" rx="56" ry="22" fill="url(#${b}-d)"/><ellipse cx="108" cy="84" rx="26" ry="46" fill="url(#${b}-d)"/>${seam}<g fill="none" stroke="url(#${b}-l)" stroke-width="6">${g.shape}</g></g>
      ${screen}
      <ellipse cx="${n(60 - hw * .72)}" cy="${g.top + 13}" rx="13" ry="7" transform="rotate(-32 ${n(60 - hw * .72)} ${g.top + 13})" fill="url(#${b}-h)"/>
      <path d="M${n(60 - hw * .98)} ${g.top + 15}Q${n(60 - hw * .9)} ${g.top + 5.4} ${n(60 - hw * .36)} ${g.top + 3.6}" fill="none" stroke="#FFFFFF" stroke-opacity=".8" stroke-width="2" stroke-linecap="round"/>
    </g>
    ${arm('l')}${arm('r')}
    <g data-part="face">
      ${cheeks}${eyes(t.eyes, mood, g, P)}${brows(mood, t.eyes, g, P)}${mouth(mood, g, P)}${spark}
    </g>
    ${ears ? '' : accessory(t.acc, g, t.eyes, c, c2, deep, b)}
    </g></g>
    ${dots}${zzz}
    ${evoBadge}
  </svg>`;
}

/** Seed for a real bot: its id (stable for life); the version adds visible evolution. */
export const botSeed = (id: string | number) => `bot-${id}`;
/** Seed for an unborn preview from the sentence the visitor typed. */
export function sentenceSeed(s: string): string {
  const norm = s.trim().toLowerCase();
  const tags: string[] = [];
  if (/granny/.test(norm)) tags.push("granny");
  else if (/gold/.test(norm)) tags.push("gold");
  if (/wolf/.test(norm)) tags.push("wolf");
  if (/moon|rocket|yolo|maxi|momentum/.test(norm)) tags.push("rocket");
  if (/dip|doctor/.test(norm)) tags.push("dip");
  if (/steady|sam/.test(norm)) tags.push("steady");
  return `pet-${dnaHash(norm)}${tags.length ? "-" + tags.join("-") : ""}`;
}
