# BotFolio web UI system (v5, "paper field")

Source of truth for the visual layer of `apps/web`. Product rules still live in `SPEC.md` and the repo `CLAUDE.md`; this file only covers look, type and motion.
Inputs: the owner's choice of hero direction **H1 "Clay toys on a light stage"** (prototype `scratchpad/hero/H1`, "go all in"), the art-direction audit of v4 (`scratchpad/audit/AUDIT.md`: "re-art-direct from night desk to a light field with one living scene"), and the five reference sites (content.software, superlocaldesign.com, dijobenelen.netlify.app, arcmarumo.com, a24.raviklaassens.com). We borrow structure and craft, never their brand, colours or copy.

v4 ("night desk": navy bands, a three-colour 3D ribbon, 4 px rectangles, mono-caps everywhere) is retired. Four rounds of owner feedback rejected it; do not patch it back in.

## Direction

- **Product.** Raise a play-money AI trader from one sentence, coach it every season, and check each trade against QIE's official mainnet oracle.
- **Character.** Calm, warm, a little playful. A product shot on a light table: one living object, huge type, a lot of air.
- **World.** A warm paper field. Soft vinyl/clay toy pets play on a pale stage; everything else is ink on paper with hairline rules.
- **Moments (the only rich things on a screen).**
  1. The **pet playground** in the home hero: one three.js stage, five clay pets with pastel-neutral props, your pet front and centre, morphing as you type. **This is the single 3D moment of the site** (WebGL only on `/`). The oracle ribbon is retired: it is gone from `/` and `/proof`.
  2. The **arena**: the same pet world, calmer, with a hairline ranked list as the accessible source of truth. (Until it is rebuilt, the old board sits on the ink band, retinted.)
  3. The **plate deck** in "How it works".
- **One pet system.** The hero's clay pets are the pets. Elsewhere a bot whose look is known at build time shows a clay sprite rendered from the same 3D code (`scripts/pets/render.mjs` writes `public/pets/clay/*.webp` and `lib/site/clay-sprites.json`; `claySprite(seed, name)` looks it up). Today that is the Bot of the Week spotlight's EXAMPLE bot; every other bot still falls back to the SVG `DnaBot` until sprites are rendered for it (UNVERIFIED for live bots: needs a render at bot birth).
- **Signature.** The feed tick: a live dot plus a mono round id and age (`round 50887 · 11m old`, component `PriceAge`) wherever a price appears.

Chrome stays quiet. No glows, no neon, no navy, no lavender, no decorative gradients. One accent, used rarely.

## Colour tokens (CSS vars in `styles/tokens.css`, mapped to Tailwind in `app/globals.css`)

Token names are kept from v4 so Tailwind classes (`bg-paper`, `text-ink`, `border-line`, `rounded-r2`, ...) and legacy CSS keep working; values changed.

| Token | Light | Dark theme | Use |
|---|---|---|---|
| `--paper` | `#EEEBE5` | `#121318` | page, every band |
| `--paper-hi` (= `--surface`) | `#F7F5F1` | `#1B1C22` | cards, inputs, composer fill |
| `--surface-2` | `#E6E3DC` | `#23242B` | quiet fills: skeletons, notes, chat bubbles |
| `--ink` | `#111216` | `#F1F0EC` | text, primary button, nav pill |
| `--muted` | `#5B5D66` | `#A3A4AD` | secondary text (5.6:1 on paper) |
| `--line` | `rgba(17,18,22,.12)` | `rgba(241,240,236,.12)` | hairlines |
| `--line-2` | `rgba(17,18,22,.22)` | `rgba(241,240,236,.24)` | control outlines, table header rule |
| `--line-input` | `#7A7873` | `#74757C` | text-input outline only (3:1+ on paper, paper-hi, surface-2: WCAG 1.4.11) |
| `--line-solid` / `--line-2-solid` | `#D3D1CC` / `#BDBBB7` | `#2D2E31` / `#47484B` | where a plain colour is needed (SVG, rules over pictures, footer wordmark) |
| `--accent` (= `--accent-ink`) | `#2B50FF` | `#8FA2FF` | links, focus ring, rare highlights |
| `--glass` | `rgba(250,249,246,.72)` | `rgba(27,28,34,.72)` | nav chips, floating glass |
| `--up` / `--down` | `#0A7149` / `#B3341F` | `#4CC38A` / `#F08A70` | figures only, always with a sign or arrow |
| `--example-dot` | `#D99A1E` | `#E8B04A` | the dot in EXAMPLE badges |

**Ink band** (the few dark moments: closing CTA, code blocks, share cards, judges intro, the interim arena board), the same in both themes: `--night #0C0D12`, `--night-2 #15161C`, `--line-night rgba(243,242,238,.12)`, `--on-night #F3F2EE`, `--muted-night #A2A3AC`, `--up-night #4CC38A`, `--down-night #F08A70`. Warm near-black, never navy.

Contrast: `--up`/`--down` pass 4.5:1 on paper, paper-hi and surface-2; the `-night` twins pass on the ink band. Text never sits on a fill below 4.5:1.

`--g1`..`--g3` (the ribbon gradient) stay defined for stale references only. Nothing paints with them.

Bands: paper, with at most two band changes per page. Sections separate by whitespace and, at most, one hairline (`.band.alt` is a top hairline now, not a grey band). No box shadows on paper. Floating chrome (nav pill, menus, dialogs, the watch-party pill) may use `--shadow-lg`.

## Shape and spacing

- Base unit 4 px. Section padding `clamp(72px, 9vw, 136px)` block. **One gutter and one page width everywhere:** `--pad: clamp(16px, 4.4vw, 64px)` (the prototype's) and `--page-max: 1504px` (1376 px of content plus two gutters), both in `styles/tokens.css`. The hero, every `.wrap` section, the nav, the ticker label, the footer and every app page's `<main>` (`max-w-(--page-max) px-(--pad)`) use them, so left edges line up at every width.
- Every `<main>` is at least `calc(100svh - 160px)` tall (`app/globals.css`), so loading skeletons, empty states and finished pages put the footer in the same place.
- **Geometry (owner-approved, v5):** every interactive control is a **full pill** (`--r-pill: 999px`): buttons, chips, inputs and the composer, tabs, the nav, badges. Surfaces (cards, panels, tables, code, dialogs) are **20 px** (`--r-card`) with a 1 px hairline and no shadow. `--r-inner: 12px` for small nested pieces (tool-call blocks, tooltips).
- Legacy radius names map onto this: `--r1` = pill, `--r2` = `--r3` = 20 px. Tailwind: `rounded-r1`, `rounded-full`, `rounded-pill` for controls; `rounded-r2`, `rounded-card` for surfaces.
- **Fewer boxes.** Prefer whitespace and hairline rules over bordered boxes: list rows are hairline index rows, trait lists are rules, notes are a quiet fill with no border, table headers have no fill.
- Touch targets stay at least 44 px high on touch. 360 px minimum width, no horizontal scroll.

## Type

Fonts via `next/font/google` in `app/layout.tsx`: **Geist** (400, 500) for everything narrative, **Geist Mono** (400, 500) for labels, figures, meta rows and button labels. Weights 400/500 only. Headlines sentence case.

| Role | Size | Line | Tracking | Where |
|---|---|---|---|---|
| h1 / display-xxl | `clamp(56px, 8.2vw, 132px)` (`--fs-h1`); phones `clamp(42px, 12.2vw, 56px)` | 0.94 | -0.045em | `.bf h1`, `.t-h1`, `PAGE_TITLE` |
| hero h1 (home only) | `clamp(46px, 7.1vw, 112px)` (the prototype's); tablets in portrait `clamp(56px, 9.4vw, 88px)`; phones `clamp(42px, 12.2vw, 56px)` | 0.94 | -0.045em | `components/landing/Hero.module.css` |
| h2 (section) | `clamp(40px, 5.6vw, 88px)` (`--fs-h2`); phones `clamp(34px, 9.6vw, 44px)` | 0.98 | -0.04em | `.bf h2`, `.t-h2` |
| card title | 24-32 px | 1.1 | -0.025em | `.bf h3`, h2 inside `.card` / dialogs |
| body-lg (lede) | 18 px | 1.5 | -0.005em | `.lede` |
| body | 16 px | 1.5 | 0 | |
| caption | 14 px | 1.45 | 0 | |
| mono-label / meta | 11-12 px | 1.2 | +0.06em caps for badges and table heads | |
| mono-figure | 13-15 px | 1.4 | 0, `tabular-nums` | |

The `.bf` heading sizes live in Tailwind's `base` layer, so a heading that sets its own size with a utility keeps it. Page titles outside `.bf` use `.t-h1` (unlayered). Checked: "Leaderboards" and "Developers" fit at 360, 390, 768, 1024 and 1440 px.

Mono caps are for button labels, badges, table headers and meta rows only. Never for headings or paragraphs. Numbers always `tabular-nums`. Paragraphs max 64ch.

## Components (restyle, do not rename or remove)

- **Button.** Primary: ink pill, paper text, Geist Mono 500 13 px caps (+0.06em), 48 px high. Secondary (`.btn.ghost`): 1 px `--line-2` pill, transparent. On the ink band the primary flips to `--on-night` fill / `--night` text. One primary per viewport. Hover lifts 1 px, press scales to .97; no shadow.
- **Chip.** Transparent pill, 1 px `--line-2`, 14 px Geist; hover takes an ink border; pressed is ink filled.
- **Badge.** Quiet hairline pill, Geist Mono 500 11 px caps, muted text. **EXAMPLE** badges (`.bf .badge.example`, or `.example-pill` outside `.bf`) carry a 6 px amber dot. They are mandatory (SPEC labelling rule) and must stay visible and read out; they are no longer amber warning boxes.
- **Nav** (matches the prototype): floating pieces, no bar. Left: glass chip with `BotHead` and the wordmark. Centre: solid ink pill (dark theme: `--surface-2`), links 14 px at 68% with the active/hovered one on a 14% `layoutId` highlight, letters roll up on hover, a keycap with the command glyph only (shortcut announced via `aria-keyshortcuts`). Right: "My bot", the "Play money" pill, theme toggle. Past the top a paper fade keeps scrolled text out from behind the pieces. Mobile: full-overlay drawer. There is no night-hero tone any more (`tone` is accepted and ignored).
- **Ticker.** One 32 px hairline strip on paper, mono 12 px figures, the feed tick on each item, label aligned to the page gutter, edges fade.
- **Input / composer.** Pill, `--paper-hi` fill, 1 px `--line-input`, 16 px text; focus takes an ink border plus the 2 px accent ring. Textareas use 20 px. The hero composer (`SentenceForm`) is a 60 px opaque `--paper-hi` pill (no backdrop blur: the live stage repaints under it every frame) with the 48 px primary inside (56/44 px on phones); a long sentence ends in an ellipsis at rest, and the placeholder steps down to 14/13 px on phones so it is never cut. Example chips are 36 px for a mouse and real 44 px pills on touch; on phones (<= 720 px) they show short labels ("Loves gold", "YOLO Bitcoin", "Buys the dips") so all three sit on one line, never scroll sideways; a tap still fills the full SPEC sentence, and only the label on screen is rendered, so it is the button's accessible name. A tapped example puts the caret before the first letter, so a narrow field shows the start of the sentence, never "areful like…". The "Now make it yours" hint covers the two mono notes in the same grid cell, so showing it moves nothing. `/create` shows the same composer straight on paper (no ink card), with the steps as one mono progress line under the h1 and the visitor's pet beside it (`DnaBot` from `petFor`, the hero's seed rule, on a soft contact shadow under the hero's white speech bubble), morphing 420 ms after the last key. No dashed placeholder box; "Bot creation isn't live yet" is a quiet mono note, not a card.
- **Table.** Hairline rows, no header fill, mono 11 px caps header over a `--line-2` rule, right-aligned tabular numbers, inside a 20 px hairline surface.
- **Footer.** Legal line first and large ("Play money. Not investment advice. No prizes."), the oracle line in mono, then the link columns beside it (no boxes), the motion and sound toggles on a hairline row, then the giant `BotFolio` wordmark in `--line-solid`, cropped at the bottom edge, `aria-hidden`.
- **Watch party.** A compact hairline glass pill bottom-right during the 5 minutes before a call (countdown + "Watch it live"); never ink, so the page keeps one primary per viewport, and never a full-width bar. It steps aside while a page `h1`, the home hero, any form (the composer) or the footer is on screen, and adds 84 px under `#main` while the window is open so the last row can scroll clear of it. Phones hide the "Live call in" words visually.
- **Preloader.** A paper screen with the ink wordmark and a hairline rail (first visit to `/` only). It leaves with a 900 ms cross-fade, not a wipe: it is the same paper as the hero, so an edge would read as a glitch.
- **Paper layer.** The pointer's pixel trail difference-blends at alpha 0.34: soft grey cells on paper, light on the ink band. Never a fill. Canvas2D (`components/site/paper-gl.ts`: the portfolio's two WebGL passes redone on a small CPU grid, stepped only where the trail is live), so it holds no WebGL context on any route.
- **How it works plates.** Rendered by `scripts/plates/render.mjs` on the v5 ground (`#F7F5F1`), ink threads only (no gradient), pill controls, EXAMPLE as the hairline pill with the amber dot. The deck draws each sheet with 20 px corners and a `--line-2-solid` hairline.
- **Coach demo.** A `--paper-hi` surface with a hairline, conversation bubbles on paper, notes as quiet `--surface-2` fills, "Bad call" the one ink primary. No ink card on the paper field.
- **Empty and 404 states.** `EmptyState heading="h1"` uses the page pattern: display h1, lede, actions, no box.

## Motion

Libraries and their jobs (one job each, no overlap):

- **three.js** (via `components/three/*`): the hero pet stage on `/` and the plate deck (also on `/`, below the fold). Lazy `next/dynamic` import with `ssr:false`, never in the initial bundle of other routes. These are the only WebGL contexts on the site (plus the released one-off capability probe); both pause off screen. No WebGL on any other route: the paper layer is Canvas2D.
- **framer-motion**: state-driven UI. Layout reorders, shared-element indicators (`layoutId` nav pill, tabs), enter/exit (dialogs, mobile menu, create-flow steps, toasts), scroll-linked values.
- **anime.js** (v5): choreography and drawing. Headline reveal, SVG path drawing, count-ups, first-appearance staggers, mono-label scramble.

Tokens (CSS vars + `components/motion/tokens.ts`): ease-out `cubic-bezier(.16,1,.3,1)` for all large movement; ease-in-out `cubic-bezier(.65,0,.35,1)` for panels; durations fast 160 ms, base 280 ms, slow 600 ms, hero 900 ms. Small squash/pop on pets is allowed (the prototype's ease-out-back landing). Animate only `transform`, `opacity`, `clip-path`, `stroke-dashoffset`, `filter` (briefly).

Rules:
- One orchestrated entrance per page. Everything else answers an action or follows scroll progress. No fade-up on every section, no hover-lift on every card.
- Honour `prefers-reduced-motion` AND the `data-motion="reduce"` toggle ("Pause all motion"). Use `useMotionOK()`. When off: final states instantly, one calm static frame of the stage, no scramble, no count-up.
- Pause WebGL offscreen or when the tab is hidden; cap `devicePixelRatio` at 1.5 (1.25 on phones, with a 1024 px shadow map); static fallback when WebGL is missing or the device is low power (2 or fewer cores, 2 GB or less memory, or Save-Data). Phones are not low power by default: they run the live stage. Never test cores `<= 4`: Safari reports 4 on every iPhone.
- Everything animated has a readable no-JS / pre-hydration state.
- Smooth scroll is Lenis, mounted once by `components/site/SmoothScroll.tsx`.
- Pointer: the hand cursor from the owner's portfolio, worn on every element (I-beam in text fields), copied verbatim into `app/globals.css` (`--cur-hand`, hotspot 7 2). `components/site/Cursor.tsx` only adds the `data-cursor="Label"` pill that trails it. Do not change it.

## Owner-approved decisions (v5, logged)

- Hero direction H1 "Clay toys on a light stage" chosen by the owner, "go all in": new hero, calmer arena in the same pet world, the rest of the site restyled to match.
- The 3D oracle ribbon is retired everywhere (home hero and `/proof`). The pet playground is the one 3D moment; hero WebGL only on `/`.
- Pills are now the control shape (v4 said "rectangles, never pills").
- Glossy vinyl/clay toy pets are allowed in the hero stage (v4 said "no glossy blobs").
- Warm paper replaces navy and white; a warm near-black ink band replaces the navy night band.
- Hero h1 uses the prototype's size, `clamp(46px, 7.1vw, 112px)`, one step under `--fs-h1`: at 8.2vw the headline pushed the composer under the fold on 800-900 px tall laptops and left ~35 px under the nav. The copy is top-aligned under the nav (`--drop`, about 90-110 px of clear space at 1024-1440) so nothing above the composer moves while you type. Phones keep `clamp(42px, 12.2vw, 56px)` (the prototype's: three lines at 360 px), below the 56 px desktop floor on purpose.
- The hero fills the first screen (`100svh - 32px` ticker); the fold lands on its hairline meta row, never on half a headline. On phones the meta row sits just under the fold (the prototype drops it), the stage slot is shifted 28 px down (at least 240 px tall), and the bubble is clamped 16 px inside the slot, so it never covers the lede. Phones frame the cast, not the plinth (`fitBox(true)`: 3.25 wide, target moved -0.15), so no pet is cut at the screen edge; the poster follows the same framing.
- Tablets in portrait (721-960 px) use the phone's stacked hero (type, full-width stage, composer); two columns start at 961 px.
- The top human-raised bot is marked with a small dot (list and stage), not a crown: no trophy imagery.
- In the dark theme the stage's groove ring stays cream (the prototype's light rim), so the dark plinth reads against the page.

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
| content.software | huge tight display type, one easing token site-wide, reveal-from-blur on first frame | pink fluid palette, highlighter marks, agent cursors |
| superlocal | pill nav with active section tracking, one hero object, staged expo-out easing | dot-matrix headline, coin/mint UI |
| dijobenelen (owner's portfolio) | the hand pointer, floating glass chips and an ink nav pill, `data-theme` set before paint | telemetry/FPS chrome, pixel display font |
| arcmarumo | hairline metadata rows, tabular timecode clock | CRT overlay, all-caps body |
| a24.raviklaassens | one physical 3D object on a light field, restrained loader, hairline key/value rows | wheel-only carousel, grain overlay |
