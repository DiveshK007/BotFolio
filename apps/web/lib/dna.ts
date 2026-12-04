/**
 * Bot DNA, "Faceplate" direction: satin shell, inset dark glass faceplate, light-emitting eyes.
 * Same seed → same traits and same markup; version ≥ 2 adds an evolution badge. Name/persona keywords pin a few
 * traits (Gold Guru wears gold, AlphaWolf has ears). Trait derivation is frozen: a seed keeps its body, palette
 * index, eyes, antenna, accessory and pattern across redesigns (only the palette colours may be retuned).
 * Plain string building, no DOM, no imports, so it also runs in route handlers and next/og. Output is our own markup only:
 * user text never goes into the SVG (seed/hint only feed a hash; mood, version and uid are whitelisted or sanitised).
 * SVG subset only: no filters, no foreignObject, no CSS keyframes. The default pose is complete without a stylesheet
 * (share-card PNG, <img> data URLs); styles/pets.css animates it in the page via data-part / data-mood hooks.
 */
export type DnaMood = "smile" | "sad" | "o" | "think" | "dizzy" | "sleep" | "proud";
export interface DnaInput { seed: string; hint?: string; version?: number; mood?: DnaMood; uid?: string }
export interface DnaTraits { pal: [string, string]; body: string; eyes: string; ant: string; acc: string; pat: string; version: number }

let uid = 0;
export const dnaHash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const fnv = dnaHash;
const rng = (seed: number) => (): number => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Palette: [body colour, deeper base]. Desaturated and a little richer than v1 so they sit on navy.
// PAL[1] keeps #FFC93C as its top colour: the gold pin is part of the test contract.
const PAL: [string, string][] = [
  ['#4A66E8', '#2C3FA8'], ['#FFC93C', '#C78E12'], ['#F26A9A', '#B83D6E'], ['#38C79A', '#16896A'],
  ['#F07A45', '#B8501F'], ['#9078D6', '#5A3FA0'], ['#2DB8CC', '#11788A'], ['#A3AABB', '#6A7284']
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
  if (/wolf/.test(h)) { t.pal = ['#7A8296', '#4D5568']; t.acc = 'ears'; t.eyes = 'round'; }
  if (/moon|rocket|yolo|maxi|momentum/.test(h)) { t.pal = PAL[4]; t.ant = 'bolt'; }
  if (/dip|doctor/.test(h)) { t.pal = PAL[3]; t.acc = 'band'; }
  if (/steady|sam/.test(h)) { t.pal = PAL[7]; t.body = 'tv'; t.acc = 'none'; }
  if (/botfolio|mascot/.test(h)) { t.pal = PAL[0]; t.body = 'square'; t.eyes = 'round'; t.ant = 'ball'; t.acc = 'none'; t.pat = 'blush'; }
  return t;
}

// Shell silhouettes (same shapes as v1 so antenna and accessory anchors still line up).
const BODY: Record<string, string> = {
  square: '<rect x="16" y="30" width="88" height="78" rx="26"/>',
  round: '<ellipse cx="60" cy="70" rx="45" ry="40"/>',
  capsule: '<rect x="26" y="24" width="68" height="86" rx="34"/>',
  tv: '<rect x="10" y="36" width="100" height="66" rx="18"/><rect x="30" y="100" width="10" height="10" rx="3"/><rect x="80" y="100" width="10" height="10" rx="3"/>',
  egg: '<path d="M60 26c26 0 42 30 42 52s-18 32-42 32-42-10-42-32 16-52 42-52z"/>'
};
const TOP: Record<string, number> = { square: 30, round: 30, capsule: 24, tv: 36, egg: 26 };
// Faceplate inset per body: x, y, w, h, corner radius.
const FACE: Record<string, [number, number, number, number, number]> = {
  square: [24, 46, 72, 48, 18], round: [22, 50, 76, 44, 20], capsule: [32, 40, 56, 50, 22], tv: [20, 44, 80, 46, 12], egg: [26, 46, 68, 50, 24]
};
// Specular arc (top-left) and cool rim light (right side) per body.
const SHEEN: Record<string, string> = { square: 'M28 44Q31 36 42 35', round: 'M29 52Q35 38 52 33', capsule: 'M36 37Q40 28 50 26', tv: 'M24 46Q28 40 38 39', egg: 'M34 50Q38 36 52 32' };
const RIM: Record<string, string> = { square: 'M102 44Q106 62 103 88', round: 'M104 56Q106 70 100 84', capsule: 'M92 40Q96 60 92 86', tv: 'M106 44Q110 60 108 80', egg: 'M98 56Q104 74 92 96' };

/** Mix two #RRGGBB colours; t=0 gives a, t=1 gives b. Keeps gradient stops derived from the palette. */
const mix = (a: string, b: string, t: number): string => {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map(i => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
};

type Face = [number, number, number, number, number];

function eyes(kind: string, mood: string, face: Face, tint: string): string {
  const [fx, fy, fw, fh] = face, cx = fx + fw / 2, ey = fy + fh * 0.42, sp = fw * 0.2, L = cx - sp, R = cx + sp;
  if (mood === 'dizzy') {
    const ring = (x: number) => `<circle cx="${x}" cy="${ey}" r="5" fill="none" stroke="${tint}" stroke-width="2.2" stroke-dasharray="22 7" stroke-linecap="round" class="swirl"/>`;
    return `<g data-part="eyes">${ring(L)}${ring(R)}</g>`;
  }
  if (mood === 'sleep') {
    const arc = (x: number) => `<path d="M${x - 5.5} ${ey}q5.5 4.5 11 0" fill="none" stroke="${tint}" stroke-width="2.4" stroke-linecap="round"/>`;
    return `<g data-part="eyes">${arc(L)}${arc(R)}</g>`;
  }
  // Light-emitting shape with a glint. data-eye on both parts so the wrapper's pupil tracking moves them.
  const big = mood === 'o' ? 3 : 0;
  const pill = (x: number, w: number, h: number) => `<rect x="${x - w / 2}" y="${ey - h / 2}" width="${w}" height="${h}" rx="${Math.min(w, h) / 2}" fill="${tint}" data-eye="1"/><circle cx="${x - w * 0.2}" cy="${ey - h * 0.27}" r="${Math.max(1.2, w * 0.15)}" fill="#FFFFFF" data-eye="1"/>`;
  if (kind === 'visor') {
    const w = fw * 0.66;
    return `<g data-part="eyes" class="blinker"><rect x="${cx - w / 2}" y="${ey - 6.5}" width="${w}" height="13" rx="6.5" fill="${tint}" data-eye="1"/><rect x="${cx - w / 2 + 5}" y="${ey - 3}" width="${w * 0.3}" height="2" rx="1" fill="#FFFFFF" opacity=".85" data-eye="1"/></g>`;
  }
  if (kind === 'cyclops') return `<g data-part="eyes" class="blinker">${pill(cx, 22, 19 + big)}</g>`;
  if (kind === 'sleepy') {
    const lid = (x: number) => `<rect data-part="lid" class="lid" x="${x - 6}" y="${ey - 8}" width="12" height="8" fill="#10132A"/>`;
    return `<g data-part="eyes" class="blinker">${pill(L, 11, 15 + big)}${pill(R, 11, 15 + big)}${lid(L)}${lid(R)}</g>`;
  }
  return `<g data-part="eyes" class="blinker">${pill(L, 11, 15 + big)}${pill(R, 11, 15 + big)}</g>`;
}
function brows(mood: string, face: Face, tint: string): string {
  if (mood !== 'sad' && mood !== 'think') return '';
  const [fx, fy, fw, fh] = face, cx = fx + fw / 2, ey = fy + fh * 0.42, sp = fw * 0.2, L = cx - sp, R = cx + sp;
  const d = mood === 'sad'
    ? `M${L - 5} ${ey - 8.5}L${L + 4} ${ey - 13}M${R + 5} ${ey - 8.5}L${R - 4} ${ey - 13}`
    : `M${L - 5} ${ey - 10}L${L + 4} ${ey - 11.5}M${R - 5} ${ey - 13}L${R + 4} ${ey - 14.5}`;
  return `<path data-part="brow" d="${d}" fill="none" stroke="${tint}" stroke-width="2" stroke-linecap="round"/>`;
}
function mouth(mood: string, face: Face, tint: string): string {
  const [fx, fy, fw, fh] = face, cx = fx + fw / 2, my = fy + fh * 0.76, hw = fw * 0.13;
  if (mood === 'o') return `<ellipse data-part="mouth" cx="${cx}" cy="${my + 1}" rx="3.4" ry="4" fill="none" stroke="${tint}" stroke-width="2.2"/>`;
  if (mood === 'proud') return `<path data-part="mouth" d="M${cx - hw} ${my - 1}H${cx + hw}Q${cx + hw} ${my + hw * 1.1} ${cx} ${my + hw * 1.1}Q${cx - hw} ${my + hw * 1.1} ${cx - hw} ${my - 1}Z" fill="${tint}"/>`;
  const d: Record<string, string> = {
    smile: `M${cx - hw} ${my - 1}Q${cx} ${my + hw * 0.9} ${cx + hw} ${my - 1}`,
    sad: `M${cx - hw} ${my + 2}Q${cx} ${my - hw * 0.8} ${cx + hw} ${my + 2}`,
    think: `M${cx - hw * 0.7} ${my}H${cx + hw * 0.7}`,
    dizzy: `M${cx - hw} ${my}q${hw / 2} -3 ${hw} 0q${hw / 2} 3 ${hw} 0`,
    sleep: `M${cx - hw * 0.6} ${my}q${hw * 0.6} 2.5 ${hw * 1.2} 0`
  };
  return `<path data-part="mouth" d="${d[mood] || d.smile}" fill="none" stroke="${tint}" stroke-width="2.4" stroke-linecap="round"/>`;
}
function antenna(kind: string, top: number, c: string, c2: string, b: string): string {
  const ball = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${b}-k)"/>`;
  const s = ({
    ball: `<path d="M60 ${top}V${top - 13}" stroke="${c2}" stroke-width="2.4" stroke-linecap="round"/>${ball(60, top - 17, 5.6)}`,
    bolt: `<path d="M64 ${top - 22}L54 ${top - 9}H62L56 ${top + 2}L70 ${top - 13}H62L68 ${top - 22}Z" fill="#FFC93C" stroke="#C78E12" stroke-width="1" stroke-linejoin="round"/>`,
    sprout: `<path d="M60 ${top}V${top - 11}" stroke="${c2}" stroke-width="2.6" stroke-linecap="round"/><path d="M60 ${top - 9}C50 ${top - 9} 45 ${top - 17} 45 ${top - 21}C54 ${top - 21} 60 ${top - 17} 60 ${top - 9}Z" fill="#5FD9AE"/><path d="M60 ${top - 12}C66 ${top - 12} 72 ${top - 18} 72 ${top - 23}C65 ${top - 23} 60 ${top - 19} 60 ${top - 12}Z" fill="#38C79A"/>`,
    coil: `<path d="M60 ${top}c-6-3 6-5 0-8s6-5 0-8 6-5 0-8" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>${ball(60, top - 26, 4.4)}`,
    twin: `<path d="M48 ${top + 2}L40 ${top - 12}M72 ${top + 2}L80 ${top - 12}" stroke="${c2}" stroke-width="3.2" stroke-linecap="round"/>${ball(40, top - 14, 4.6)}${ball(80, top - 14, 4.6)}`,
    none: ''
  } as Record<string, string>)[kind];
  return `<g data-part="antenna">${s}</g>`;
}
function accessory(kind: string, top: number, c: string, c2: string, face: Face): string {
  const [fx, fy, fw, fh] = face, cx = fx + fw / 2, ey = fy + fh * 0.42, sp = fw * 0.2, L = cx - sp, R = cx + sp;
  const ring = Math.min(11.5, sp * 0.78);
  const a = ({
    chain: `<path d="M36 100Q60 116 84 100" fill="none" stroke="#E9B94A" stroke-width="2.4" stroke-dasharray="4 2.5" stroke-linecap="round"/><circle cx="60" cy="112" r="5.2" fill="#FFC93C" stroke="#A8770C" stroke-width="1"/><circle cx="58.6" cy="110.4" r="1.6" fill="#FFF6D6"/>`,
    ears: `<path d="M24 ${top + 16}L28 ${top - 14}Q29 ${top - 18} 33 ${top - 15}L52 ${top + 6}Z" fill="${c2}" stroke="${c2}" stroke-width="3" stroke-linejoin="round"/><path d="M96 ${top + 16}L92 ${top - 14}Q91 ${top - 18} 87 ${top - 15}L68 ${top + 6}Z" fill="${c2}" stroke="${c2}" stroke-width="3" stroke-linejoin="round"/>`,
    headphones: `<path d="M18 66A42 42 0 0 1 102 66" fill="none" stroke="#1B1F38" stroke-width="4.5" stroke-linecap="round"/><rect x="8" y="58" width="15" height="25" rx="7.5" fill="#1B1F38"/><rect x="97" y="58" width="15" height="25" rx="7.5" fill="#1B1F38"/><path d="M12.5 64v5M107.5 64v5" stroke="#9AA6CC" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>`,
    glasses: `<g fill="rgba(255,255,255,.06)" stroke="#C9D3EE" stroke-width="2"><circle cx="${L}" cy="${ey}" r="${ring}"/><circle cx="${R}" cy="${ey}" r="${ring}"/></g><path d="M${L + ring} ${ey}H${R - ring}" stroke="#C9D3EE" stroke-width="2"/>`,
    bow: `<path d="M60 ${top + 2}L44 ${top - 7}V${top + 11}Z" fill="#F472A0"/><path d="M60 ${top + 2}L76 ${top - 7}V${top + 11}Z" fill="#F472A0"/><circle cx="60" cy="${top + 2}" r="4" fill="#B83D6E"/>`,
    cap: `<path d="M30 ${top + 12}Q60 ${top - 14} 90 ${top + 12}Z" fill="${c2}"/><path d="M40 ${top + 4}Q50 ${top - 6} 62 ${top - 6}" fill="none" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="2.2" stroke-linecap="round"/><path d="M84 ${top + 10}H106" stroke="${mix(c2, '#000000', 0.2)}" stroke-width="5" stroke-linecap="round"/>`,
    scarf: `<path d="M24 96Q60 107 96 96V103Q60 114 24 103Z" fill="#F26A9A"/><path d="M78 101L84 117L92 114L86 99Z" fill="#D9557F"/><path d="M30 99Q60 108 90 99" fill="none" stroke="#FFFFFF" stroke-opacity=".3" stroke-width="1.6"/>`,
    band: `<rect x="22" y="${top + 6}" width="76" height="9" rx="4.5" fill="#EEF1F8"/><path d="M60 ${top + 7.5}v6M57 ${top + 10.5}h6" stroke="#E0504A" stroke-width="2.6" stroke-linecap="round"/>`,
    none: ''
  } as Record<string, string>)[kind];
  return `<g data-part="acc">${a}</g>`;
}
/** Pattern drawn inside the body clip (stripes, spots). Blush is drawn on the faceplate instead. */
function bodyPattern(kind: string): string {
  return ({
    stripes: '<g data-part="pat" stroke="rgba(255,255,255,.12)" stroke-width="5"><path d="M10 104l20-20M30 112l24-24M70 112l24-24M92 108l18-18"/></g>',
    spots: '<g data-part="pat" fill="rgba(255,255,255,.14)"><circle cx="26" cy="90" r="5"/><circle cx="96" cy="48" r="4"/><circle cx="90" cy="96" r="6"/></g>',
    blush: '', none: ''
  } as Record<string, string>)[kind];
}

/** Deterministic bot SVG. Pass `uid` (React useId) so server and client markup match. */
export function dnaSvg({ seed = 'botfolio', hint = '', version = 1, mood: moodIn = 'smile', uid: fixedUid }: DnaInput): string {
  // Whitelist what gets interpolated: a route handler may pass raw query values here.
  const mood: DnaMood = MOODS.includes(moodIn) ? moodIn : 'smile';
  const ver = Math.min(99, Math.max(1, Math.trunc(Number(version)) || 1));
  const t = dnaTraits(seed, hint, version), [c, c2] = t.pal, top = TOP[t.body], evo = ver >= 2;
  const face = FACE[t.body], [fx, fy, fw, fh, fr] = face, cx = fx + fw / 2, my = fy + fh * 0.76, sp = fw * 0.2;
  const tint = mix(c, '#FFFFFF', 0.82), lite = mix(c, '#FFFFFF', 0.3), bc = evo ? '#FFC93C' : c;
  // Ids are unique per instance: the uid has no '-' (sanitised), the gradient suffix starts with '-'.
  const b = 'dna' + (fnv(`${seed}${hint}`) % 1e7) + '_' + (String(fixedUid ?? ++uid).replace(/\W/g, '') || ++uid);
  const ears = t.acc === 'ears';
  const blush = t.pat === 'blush'
    ? `<g data-part="pat" fill="url(#${b}-r)"><ellipse cx="${cx - sp * 1.7}" cy="${my - 4}" rx="6" ry="3.6"/><ellipse cx="${cx + sp * 1.7}" cy="${my - 4}" rx="6" ry="3.6"/></g>`
    : '';
  const spark = mood === 'proud' ? `<path data-part="spark" d="M${fx + fw - 9} ${fy + 5.5}Q${fx + fw - 9} ${fy + 9} ${fx + fw - 5.5} ${fy + 9}Q${fx + fw - 9} ${fy + 9} ${fx + fw - 9} ${fy + 12.5}Q${fx + fw - 9} ${fy + 9} ${fx + fw - 12.5} ${fy + 9}Q${fx + fw - 9} ${fy + 9} ${fx + fw - 9} ${fy + 5.5}Z" fill="#FFFFFF"/>` : '';
  // Thought dots and zzz float outside the shell, so they use a mid slate that reads on navy and on white.
  const dots = mood === 'think' ? `<g data-part="dots" fill="#7F89B0"><circle class="dot d1" cx="84" cy="${top - 12}" r="2.2"/><circle class="dot d2" cx="91" cy="${top - 12}" r="2.2"/><circle class="dot d3" cx="98" cy="${top - 12}" r="2.2"/></g>` : '';
  const zzz = mood === 'sleep' ? `<g data-part="zzz" fill="none" stroke="#7F89B0" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path class="z" d="M92 ${top - 6}h6l-6 6h6"/><path class="z z2" d="M100 ${top - 16}h4.5l-4.5 4.5h4.5"/></g>` : '';
  const bodyPat = bodyPattern(t.pat);
  const ear = ears ? accessory('ears', top, c, c2, face) : '';
  const front = ears ? '' : accessory(t.acc, top, c, c2, face);
  const evoBadge = evo ? `<g data-part="evo"><circle cx="104" cy="${top + 4}" r="11" fill="#FFC93C"/><text x="104" y="${top + 8.5}" text-anchor="middle" font-size="11" font-weight="500" font-family="Geist, Inter, Arial, sans-serif" fill="#0A0B14">v${ver}</text></g>` : '';
  return `<svg viewBox="0 0 120 124" aria-hidden="true" focusable="false" data-mood="${mood}" style="color:${c}">
    <defs>
      <clipPath id="${b}">${BODY[t.body]}</clipPath>
      <linearGradient id="${b}-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lite}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
      <linearGradient id="${b}-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14172E"/><stop offset="1" stop-color="#0B0D1F"/></linearGradient>
      <radialGradient id="${b}-k" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".3" stop-color="${bc}"/><stop offset="1" stop-color="${mix(bc, '#000000', 0.4)}"/></radialGradient>
      <radialGradient id="${b}-r"><stop offset="0" stop-color="#FF8FB8" stop-opacity=".6"/><stop offset="1" stop-color="#FF8FB8" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse data-part="shadow" cx="60" cy="116" rx="36" ry="4.5" fill="#000000" opacity=".4"/>
    ${antenna(t.ant, top, c, c2, b)}
    ${ear}
    <g data-part="body">
      <g fill="url(#${b}-b)" stroke="${c2}" stroke-opacity=".3" stroke-width="1">${BODY[t.body]}</g>
      <g clip-path="url(#${b})">${bodyPat}</g>
      <path d="${SHEEN[t.body]}" fill="none" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="2.6" stroke-linecap="round"/>
      <path d="${RIM[t.body]}" fill="none" stroke="#B9D4FF" stroke-opacity=".38" stroke-width="2" stroke-linecap="round"/>
    </g>
    <g data-part="face">
      <rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" rx="${fr}" fill="url(#${b}-f)"/>
      <rect x="${fx + .5}" y="${fy + .5}" width="${fw - 1}" height="${fh - 1}" rx="${fr}" fill="none" stroke="#FFFFFF" stroke-opacity=".08"/>
      <path d="M${fx + fr} ${fy + 1.2}H${fx + fw - fr}" stroke="#FFFFFF" stroke-opacity=".22" stroke-width="1.2" stroke-linecap="round"/>
      ${blush}${eyes(t.eyes, mood, face, tint)}${brows(mood, face, tint)}${mouth(mood, face, tint)}${spark}
    </g>
    ${front}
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
