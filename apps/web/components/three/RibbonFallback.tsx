import type { RibbonFocus } from "./focus";

// Static stand-in for the WebGL ribbon: same five braided strands, same stops, drawn once in SVG.
// Pure arithmetic on fixed inputs, so server and client markup match.

// Constants mirror RibbonScene.tsx so the static frame has the same braid. Keep them in step.
const W = 1200;
const H = 400;
const FEEDS = 5;
const SAMPLES = 120;
const TURNS = 2.2;
const SPAN = 12;
const WAVE = 1.0;
const BRAID_R = 0.95;
const TUBE_R = 0.085;

type Strand = { d: string; depth: number; feed: number };

// Same feed order as RibbonScene.tsx FEED_INDEX.
const FEED_INDEX: Record<RibbonFocus, number> = { BTC: 0, ETH: 1, SOL: 2, XRP: 3, GOLD: 4 };

function buildStrands(): Strand[] {
  const strands: Strand[] = [];
  for (let i = 0; i < FEEDS; i++) {
    let d = "";
    let depth = 0;
    for (let s = 0; s <= SAMPLES; s++) {
      const u = s / SAMPLES;
      const a = (Math.PI * 2 * i) / FEEDS + u * TURNS * Math.PI * 2;
      const x = (u - 0.5) * SPAN;
      const y = WAVE * (Math.sin(u * Math.PI * 1.2) - Math.sin(Math.PI * 0.6)) + BRAID_R * Math.cos(a);
      const px = ((x / SPAN) + 0.5) * W;
      const py = H / 2 - y * (H / 4);
      d += `${s === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`;
      depth += Math.sin(a);
    }
    strands.push({ d, depth, feed: i });
  }
  // Back strands first so the front ones overlap them, as in the 3D version.
  return strands.sort((a, b) => a.depth - b.depth);
}

const STRANDS = buildStrands();

export function RibbonFallback({ className, focus }: { className?: string; focus?: RibbonFocus | null }) {
  const fi = focus ? FEED_INDEX[focus] : -1;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className={className}
    >
      <defs>
        <linearGradient id="bf-ribbon-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2="0">
          <stop offset="0" stopColor="#FFC93C" />
          <stop offset="0.5" stopColor="#FF5C7A" />
          <stop offset="1" stopColor="#4C5BFF" />
        </linearGradient>
      </defs>
      {STRANDS.map((s, i) => (
        <path
          key={i}
          d={s.d}
          fill="none"
          stroke="url(#bf-ribbon-grad)"
          strokeWidth={2 * TUBE_R * (H / 4)}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={fi < 0 ? (s.depth < 0 ? 0.55 : 1) : s.feed === fi ? 1 : 0.3}
        />
      ))}
    </svg>
  );
}
