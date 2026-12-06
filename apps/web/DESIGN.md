# BotFolio web UI system (v5, "paper field")

Source of truth for the visual layer of `apps/web`. Product rules still live in `SPEC.md` and the repo `CLAUDE.md`; this file only covers look, type and motion.
The owner's latest favorites were H3, “Pixel park on paper,” and H4, the headline playground. The home hero pairs H3's pixel playground and paper typography with H4's headline seesaw. Other inputs include the v4 art-direction audit and five reference sites (content.software, superlocaldesign.com, dijobenelen.netlify.app, arcmarumo.com, a24.raviklaassens.com). The redesign takes cues from their structure and craft.

v4 ("night desk": navy bands, a three-colour 3D ribbon, 4 px rectangles, mono-caps everywhere) is retired. Four rounds of owner feedback rejected it; do not patch it back in.

## Direction

- **Product.** Raise a play-money AI trader from one sentence, coach it every season, and check each trade against QIE's official mainnet oracle.
- **Character.** Calm, warm and a little playful. Large type leaves room for small clay toys.
- **World.** Rounded clay robots share a warm paper field with ink type and hairline rules. Use the blue mascot and mint Dip Doctor as the shape and finish references. The existing `ears` accessory renders as round side sensors.
- **Moments (the only rich things on a screen).**
  1. Two clay house pets ride a citron seesaw over “AI.” Your pet stands after the pixel phrase on desktop and below it on phones, and changes with your sentence. The original H3 pixel sprites, ball, blocks and slide sit on a dotted ground line below the composer. The pixel scene shows a still without JavaScript or with reduced motion. The oracle ribbon was retired from `/` and `/proof`.
  2. The **arena** uses the same clay pets on pedestals aligned to a shared season-return scale and a $100,000 baseline. The paper board sits beside or above a ranked list with exact returns. The example call animates each bot's decision and return. Live mode shows current returns from the worker.
  3. The **plate deck** in "How it works".
- **One pet system.** The hero, arena and portraits share the P1 clay rig (`components/three/stage/pets3d.ts`). `scripts/pets/render.mjs` writes known sprites to `public/pets/clay/*.webp` and the manifest to `lib/site/clay-sprites.json`. `ClayPet` uses those sprites or creates a still locally with a shared renderer. The SVG `DnaBot` supplies the initial portrait, the fallback on devices without usable WebGL, and expressive motions such as thinking and assembly.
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

**Ink band** (closing CTA, code blocks, share cards, judges intro), the same in both themes: `--night #0C0D12`, `--night-2 #15161C`, `--line-night rgba(243,242,238,.12)`, `--on-night #F3F2EE`, `--muted-night #A2A3AC`, `--up-night #4CC38A`, `--down-night #F08A70`. Warm near-black, never navy.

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

Fonts via `next/font/google` in `app/layout.tsx`: **Geist** (400, 500) for narrative copy and **Geist Mono** (400, 500) for labels, figures, meta rows and buttons. The locally hosted **Geist Pixel Square** (`--f-pixel`) appears in the hero phrase and the pet speech bubbles. Headlines use sentence case.

| Role | Size | Line | Tracking | Where |
|---|---|---|---|---|
| h1 / display-xxl | `clamp(56px, 8.2vw, 132px)` (`--fs-h1`); phones `clamp(42px, 12.2vw, 56px)` | 0.94 | -0.045em | `.bf h1`, `.t-h1`, `PAGE_TITLE` |
| hero h1 (home only) | `clamp(58px, 8.35vw, 128px)`, at 760 px and below `clamp(48px, 12.9vw, 78px)` | 0.98 / 1.03 on phones | -0.06em / -0.05em on phones | `components/landing/Hero.module.css` |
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
- **Nav** (matches the prototype): floating pieces, no bar. Left: glass chip with `BotHead` and the wordmark. Centre: solid ink pill (dark theme: `--surface-2`), links 14 px at 68% with the active/hovered one on a 14% `layoutId` highlight, letters roll up on hover, a keycap with the command glyph only (shortcut announced via `aria-keyshortcuts`). Right: "My bot", the "Play money" pill, theme toggle. Scrolling gives the chips solid local fills and leaves the band visible between them. Mobile: full-overlay drawer. There is no night-hero tone any more (`tone` is accepted and ignored).
- **Ticker.** One 32 px hairline strip on paper, mono 12 px figures, the feed tick on each item, label aligned to the page gutter, edges fade.
- **Input / composer.** Pill, `--paper-hi` fill, 1 px `--line-input`, 16 px text; focus takes an ink border plus the 2 px accent ring. Textareas use 20 px. The hero composer (`SentenceForm`) is a 60 px opaque `--paper-hi` pill with the 48 px primary inside (56/44 px on phones); a long sentence ends in an ellipsis at rest, and the placeholder steps down to 14/13 px on phones so it is never cut. Example chips are 36 px for a mouse and real 44 px pills on touch; on phones (<= 720 px) they show short labels ("Loves gold", "YOLO Bitcoin", "Buys the dips") so all three sit on one line, never scroll sideways; a tap still fills the full SPEC sentence, and only the label on screen is rendered, so it is the button's accessible name. A tapped example puts the caret before the first letter, so a narrow field shows the start of the sentence, never "areful like…". The "Now make it yours" hint covers the two mono notes in the same grid cell, so showing it moves nothing. `/create` shows the same composer on paper. Its visitor portrait uses `ClayPet` with the hero's `petFor` seed and timing rules, with the same ink and pixel-type speech bubble. No dashed placeholder box; "Bot creation isn't live yet" is a quiet mono note, not a card.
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

- **three.js**: the headline playground, arena and plate deck load their scenes on the client. The headline anchors follow the DOM after the fonts load and on resize. The arena loads when it enters the viewport. Portraits use a lazily loaded renderer for occasional still frames. The paper layer uses Canvas2D.
- **framer-motion**: state-driven UI. Layout reorders, shared-element indicators (`layoutId` nav pill, tabs), enter/exit (dialogs, mobile menu, create-flow steps, toasts), scroll-linked values.
- **anime.js** (v5): choreography and drawing. Headline reveal, SVG path drawing, count-ups, first-appearance staggers, mono-label scramble.

Tokens (CSS vars + `components/motion/tokens.ts`): ease-out `cubic-bezier(.16,1,.3,1)` for all large movement; ease-in-out `cubic-bezier(.65,0,.35,1)` for panels; durations fast 160 ms, base 280 ms, slow 600 ms, hero 900 ms. Small squash/pop on pets is allowed (the prototype's ease-out-back landing). Animate only `transform`, `opacity`, `clip-path`, `stroke-dashoffset`, `filter` (briefly).

Rules:
- One orchestrated entrance per page. Everything else answers an action or follows scroll progress. No fade-up on every section, no hover-lift on every card.
- Honour `prefers-reduced-motion` AND the `data-motion="reduce"` toggle ("Pause all motion"). Use `useMotionOK()`. When off: final states instantly, one calm static frame of the stage, no scramble, no count-up.
- Pause scene animation offscreen or when the tab is hidden. Cap `devicePixelRatio` at 1.5, with a 1.2 cap for the hero on phones. The hero shows rendered clay sprites and a CSS seesaw when WebGL is missing or the device is low power (2 or fewer cores, 2 GB or less memory, or Save-Data). The arena has CSS pedestals and pet portraits as its fallback. Phones can run the live stages. Never test cores `<= 4`: Safari reports 4 on every iPhone.
- Everything animated has a readable no-JS / pre-hydration state.
- Smooth scroll is Lenis, mounted once by `components/site/SmoothScroll.tsx`.
- Pointer: the hand cursor from the owner's portfolio, worn on every element (I-beam in text fields), copied verbatim into `app/globals.css` (`--cur-hand`, hotspot 7 2). `components/site/Cursor.tsx` only adds the `data-cursor="Label"` pill that trails it. Do not change it.

## Owner feedback and implementation decisions

- The owner first chose H1, “Clay toys on a light stage,” and said “go all in” on the hero, arena and site restyle. They later said they liked H3 and H4. The current blend is the implementation team's decision.
- The redesign retires the 3D oracle ribbon from the home hero and `/proof`.
- Pills are now the control shape (v4 said "rectangles, never pills").
- The owner's follow-up asked for cleaner, more clay-like pets. The bake-off selected matte, sculpted P1 pets.
- Warm paper replaces navy and white; a warm near-black ink band replaces the navy night band.
- The desktop headline playground fills the opening screen. On small screens the visitor portrait drops below the line, the bubble moves beside it and the hero ends after the composer.
- The top human-raised bot has a small dot in the arena's ranked list and the accessible label “Top human-raised bot.”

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
| dijobenelen (owner's portfolio) | the hand pointer, floating glass chips and an ink nav pill, `data-theme` set before paint, pixel display type | telemetry/FPS chrome |
| arcmarumo | hairline metadata rows, tabular timecode clock | CRT overlay, all-caps body |
| a24.raviklaassens | one physical 3D object on a light field, restrained loader, hairline key/value rows | wheel-only carousel, grain overlay |
