# BotFolio web UI system (v4, "night desk")

Source of truth for the visual layer of `apps/web`. Product rules still live in `SPEC.md` and the repo `CLAUDE.md`; this file only covers look, type and motion.
Inputs: the owner's Together-style design brief (dark/white band rhythm, hairline cards, 4 px radius, one black CTA, mono labels, one gradient object, giant wordmark footer) plus five reference sites (content.software, superlocaldesign.com, dijobenelen.netlify.app, arcmarumo.com, a24.raviklaassens.com). We borrow structure and craft, never their brand, colours or copy.

## Direction

- **Product.** Raise a play-money AI trader from one sentence, coach it every season, and check each trade against QIE's official mainnet oracle.
- **Character.** Exact, calm, a little playful. An instrument panel with a pet in it.
- **World.** A trading desk at night: oracle feeds, ledgers, hairline rules, a lit screen. Navy bands against paper-white bands.
- **Moments (the only rich things on a screen).**
  1. The **oracle ribbon**: five strands (BTC, ETH, SOL, XRP, Gold) braided into one ribbon, rendered with three.js in the hero. This is the single 3D object and the single gradient.
  2. The **live bot** (`DnaBot`): morphs as the visitor types their sentence.
  3. The **arena board**: a dark pet playground lifted out of the white band (`components/site/Playground.tsx`). One climbing frame is the chart: one shared −15% to +15% scale for every bot, each bot's ledge clamped to its own pole at its current season return (beyond the scale it waits at the edge and says so), and the lit rail is the $100,000 start, with the sandbox below it for down. Pets live, play and climb or slide on their ledges; a ranked list beside or below the stage carries every fact for screen readers. No history is drawn in either mode. Example mode adds a fading dashed ghost ledge at the previous level after a simulated call; live mode shows only the real current return.
- **Signature.** The feed tick: a live dot plus a mono round id and age (`round 50887 · 11m old`, component `PriceAge`) wherever a price appears. Nothing else repeats.

Chrome stays quiet. No glows, no glossy blobs, no emoji, no decorative gradients anywhere except the ribbon.

## Colour tokens (CSS vars in `styles/tokens.css`, mapped to Tailwind in `app/globals.css`)

Keep the existing token names so Tailwind classes (`bg-paper`, `text-ink`, `border-line`, `rounded-r2`, ...) keep working. Change values:

| Token | Light | Dark theme |
|---|---|---|
| `--paper` page + light band | `#FFFFFF` | `#0B0D1A` |
| `--surface` card | `#FFFFFF` | `#11142A` |
| `--surface-2` hairline fill (table headers, rails) | `#F4F4F8` | `#171A33` |
| `--ink` | `#0A0B14` | `#EEF0F8` |
| `--muted` secondary text | `#5B6070` | `#A4A9BE` |
| `--line` hairline | `#E6E6EE` | `#23263C` |
| `--line-2` stronger rule | `#CDCEDA` | `#34384F` |
| `--accent` links, focus ring | `#2B50FF` | `#8FA2FF` |
| `--night` dark band | `#080A1C` | `#05060F` |
| `--night-2` card on dark band | `#0F1228` | `#0B0D1F` |
| `--line-night` hairline on dark | `#23263C` | `#23263C` |
| `--on-night` | `#F4F5FA` | `#F4F5FA` |
| `--muted-night` | `#A4A9BE` | `#A4A9BE` |
| `--up` / `--down` | `#0B7A53` / `#C23B25` | `#3DDC97` / `#FF8A73` |

Gradient, used **only** in the ribbon (and its static fallback), stops fixed, never reordered or extended: `--g1:#FFC93C` (sun) to `--g2:#FF5C7A` (coral) to `--g3:#4C5BFF` (blue).
`--sun` stays for rare highlights on dark bands only. The old arcade yellow shell is gone.
Deviation from the brief: its body grey `#999` fails 4.5:1 on white, so secondary text is `#5B6070`.

Bands alternate dark (`--night`) and light (`--paper`), no mid greys between them. Separation comes from the band change and 1 px hairlines. No box shadows on light cards. Floating menus/dialogs may use `0 8px 24px rgba(8,10,28,.12)`.

## Shape and spacing

- Base unit 4 px. Section padding `clamp(64px, 8vw, 96px)` block. Container max 1280 px, gutters 32 px desktop, 16 px mobile.
- Radius: `--r1: 3px`, `--r2: 4px` (cards, buttons, inputs, badges, tables), `--r3: 8px` (tab pills, dialogs). Full pill only for status dots and the avatar masks that already exist. Buttons are rectangles with 4 px radius, never pills.
- Cards: 1 px `--line` border, flat, `--surface` fill. On dark: 1 px `--line-night`, `--night-2` fill.
- Touch targets stay at least 44 px high on mobile.

## Type

Fonts via `next/font/google` in `app/layout.tsx`: **Geist** (400, 500; variable `--font-geist`) for everything narrative, **Geist Mono** (400, 500; `--font-geist-mono`) for labels and figures. `--f-display` and `--f-body` both resolve to Geist; `--f-mono` to Geist Mono. Drop Archivo, Inter, JetBrains Mono and Silkscreen. `--font-pixel` aliases to the mono so old `.pixel` classes still render.
No weight above 500 (600 only for rare emphasis). Headlines sentence case.

| Role | Size | Weight | Line | Tracking |
|---|---|---|---|---|
| display-xxl (hero h1) | `clamp(44px, 7.4vw, 92px)` | 500 | 0.98 | -0.045em |
| display-xl (section h2) | `clamp(32px, 4.6vw, 56px)` | 500 | 1.04 | -0.035em |
| display-lg | 28 px | 500 | 1.15 | -0.02em |
| display-md (card title) | 22 px | 500 | 1.2 | -0.012em |
| body-lg (lede) | 18 px | 400 | 1.5 | -0.005em |
| body | 16 px | 400 | 1.55 | 0 |
| caption | 14 px | 400 | 1.45 | 0 |
| mono-label | 12 px | 500 | 1.2 | +0.06em, uppercase |
| mono-figure | 13-14 px | 400 | 1.4 | 0, `tabular-nums` |

Mono uppercase is for table headers, status chips, feed ids and button labels only. Never for headings or paragraphs. No eyebrow above a heading unless it carries information (a live round, a feed, a count). Numbers always `tabular-nums`, one format per screen. Paragraphs max 64ch.

## Motion

Libraries and their jobs (one job each, no overlap):

- **three.js** (via `components/three/*`): the ribbon only. Lazy `next/dynamic` import with `ssr:false`, never in the initial bundle of other routes.
- **framer-motion** (`import { motion, AnimatePresence, useScroll, useTransform, useReducedMotion } from "framer-motion"`): state-driven UI. Layout reorders (leaderboards, arena rows), shared-element indicators (`layoutId` nav pill, tabs), enter/exit (dialogs, mobile menu, create-flow steps, toasts), scroll-linked values (how-it-works progress, ribbon scroll bridge).
- **anime.js** (`import { animate, stagger, createTimeline, svg } from "animejs"`; check `node_modules/animejs` types, it is v5): choreography and drawing. Hero headline line reveal, SVG path drawing for charts and sparklines, number count-ups, stagger on bars/rows when they first appear, text scramble on hover for mono labels.

Tokens (CSS vars + `components/motion/tokens.ts`): ease-out `cubic-bezier(.16,1,.3,1)` for all large movement; ease-in-out `cubic-bezier(.65,0,.35,1)` for panels; durations fast 160 ms, base 280 ms, slow 600 ms, hero 900 ms. No overshoot springs except tiny pops. Animate only `transform`, `opacity`, `clip-path`, `stroke-dashoffset`, `filter` (briefly). Never width/height/top/left.

Rules:
- One orchestrated entrance per page (hero line reveal then fade-in of the rest). Everything else is answer-to-action (hover, press, expand, reorder) or scroll-linked progress. No fade-up on every section, no hover-lift on every card.
- Honour `prefers-reduced-motion` AND the existing `data-motion="reduce"` toggle on `<html>` (the "Pause all motion" switch, see `lib/site/scripts.ts` and `components/site/fx.tsx`). Use the shared `useMotionOK()` hook. When off: render final states instantly, render one static ribbon frame, no scramble, no count-up.
- Pause WebGL when offscreen (IntersectionObserver) or tab hidden; cap `devicePixelRatio` at 1.5; show the static fallback if WebGL is unavailable or the device is low power (`navigator.hardwareConcurrency <= 2` or `deviceMemory <= 2`).
- Everything animated has a readable no-JS / pre-hydration state (server-rendered text is visible; JS only animates it).
- Smooth scroll is Lenis, mounted once by `components/site/SmoothScroll.tsx` (it stands down for dialogs and reduced motion). No second scroll library.
- Pointer: the hand cursor from the owner's portfolio, worn on every element (I-beam in text fields), copied verbatim into `app/globals.css` (`--cur-hand`, hotspot 7 2) so the system draws it and it never lags. `components/site/Cursor.tsx` only adds the `data-cursor="Label"` pill that trails it.

## Components (restyle, do not rename or remove)

- **Button**: primary = `--ink` fill, `--paper` text, 4 px radius, mono-caps 13 px label, 44 px min height. On dark bands primary flips to `#FFFFFF` fill / ink text. Secondary = 1 px `--line-2` outline. One primary per viewport.
- **Nav** (matches the owner's portfolio): floating pieces, no bar. Left: glass chip with the wordmark and `BotHead`. Centre: a solid ink pill (solid navy over the dark hero) with the links at 68% and the active/hovered one on a 16% `layoutId` highlight; letters roll up a line on hover; a keycap with the command glyph only, no "Ctrl K" text (the shortcut stays, announced via `aria-keyshortcuts`). Right: "My bot", the "Play money" chip, theme toggle. Past the hero a paper fade (no border, no blur bar) keeps scrolled text out from behind the pieces. Mobile: full-overlay drawer (AnimatePresence).
- **Badge/chip**: 4 px radius, 1 px hairline, mono 12 px. `EXAMPLE` badges stay (required by SPEC) and stay visibly distinct.
- **Table**: hairline rows, `--surface-2` mono-caps header, right-aligned tabular numbers.
- **Input/textarea**: 1 px `--line-2`, 4 px radius, 16 px text, focus ring 2 px `--accent` plus 2 px offset.
- **Footer**: legal block first (see below), link columns, then a giant `BotFolio` wordmark across the full width in `--surface-2` tint (a faint stencil), edge to edge, fluid size (`clamp` / `vw`), `aria-hidden`.
- **Ticker**: one thin hairline strip, mono figures, the feed-tick signature on each item.

## Hard rules carried over (do not break)

- Every page shows "Play money. Not investment advice. No prizes." (`PLAY_MONEY_LINE` in `components/ui/PlayMoneyFooter.tsx`, rendered once by the root layout). Do not reword the first footer line.
- Wording: "settled against QIE's official mainnet oracle". Never "trustless" or "decentralised".
- No real money, tokens, NFTs, stakes, entry fees, prizes, cash-out, or "buy" links. No coin, mint, trophy or pack visuals or copy.
- Mock data stays labelled `EXAMPLE`. Anything unchecked against a live source stays marked `UNVERIFIED`.
- Count users by `_msgSender`; never present relayer txs as user activity (data logic is not part of this work).
- No secrets, nothing sensitive in `NEXT_PUBLIC_*`.
- Frozen interfaces (`packages/shared/*`, `packages/contracts/abi/*`, `packages/db/schema.sql`) are not touched. This work is UI only inside `apps/web`.
- Behaviour, props of exported components, analytics `track()` calls, ARIA labels and live regions, and existing tests keep working. Accessibility floor: 4.5:1 text contrast, visible keyboard focus, 44 px touch targets, no horizontal scroll at 360 px.

## What we borrowed

| Reference | Taken | Deliberately not taken |
|---|---|---|
| content.software | huge tight display type, one fixed ambient layer, reveal-from-blur on first frame, one easing token site-wide | pink fluid palette, highlighter marks, agent cursors |
| superlocal | pill nav with active section tracking, shader-masked single hero object, staged expo-out easing set | dot-matrix headline, coin/mint UI |
| dijobenelen | index list plus big numeral driven by scroll progress, scramble-on-hover labels, once-per-session intro, `data-theme` set before paint | telemetry/FPS chrome, pixel display font |
| arcmarumo | hairline metadata rows, tabular timecode clock, stepped-noise idea (not used), expo-out 900 ms for big moves | CRT overlay, all-caps body |
| a24.raviklaassens | one physical 3D object on a light field, restrained loader as brand moment, hairline key/value rows | wheel-only carousel, grain overlay |
